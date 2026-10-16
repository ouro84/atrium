// lib/image-gen.test.ts
// Cascade de providers d'images (issue #25) : bascule immédiate sur
// quota/404/503 (y compris quota détecté dans le corps sans HTTP 429 formel,
// cas Cloudflare), 1 retry/2s sur erreur transitoire, résolution IMAGE_PROVIDER,
// coupe-circuit IMAGE_GEN_DISABLE. Mock du `fetch` global.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import sharp from 'sharp';
import {
  generateCardImage,
  CARD_ART_WIDTH,
  CARD_ART_HEIGHT,
  buildStyleSuffix,
  STYLE_SUFFIX_MAX_CHARS,
  type StyleContext,
} from './image-gen';
import { CREATURE_FAMILIES, CREATURE_REGISTERS } from '@/lib/creature-design';
import type { CardType } from '@/types';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function binaryResponse(bytes: Uint8Array, status = 200, contentType = 'image/jpeg'): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': contentType }),
    arrayBuffer: async () => bytes.buffer,
    text: async () => '',
  } as unknown as Response;
}

const CF_OK = jsonResponse({ success: true, result: { image: Buffer.from('cf-image').toString('base64') } });
const CF_QUOTA_429 = jsonResponse({ success: false, errors: [{ code: 5000, message: 'quota exceeded' }] }, 429);
const CF_QUOTA_IN_BODY = jsonResponse(
  { success: false, errors: [{ code: 4006, message: 'daily free neuron limit exceeded' }] },
  200
);
const POLLINATIONS_OK = binaryResponse(new Uint8Array([9, 9, 9]), 200, 'image/jpeg');
const POLLINATIONS_FAIL = binaryResponse(new Uint8Array([]), 500);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  process.env.CLOUDFLARE_ACCOUNT_ID = 'acc';
  process.env.CLOUDFLARE_API_TOKEN = 'cf-token';
  process.env.POLLINATION_API_KEY = 'sk_test';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  fetchMock.mockReset();
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.POLLINATION_API_KEY;
  delete process.env.IMAGE_PROVIDER;
  delete process.env.IMAGE_GEN_DISABLE;
});

describe('generateCardImage — succès direct', () => {
  it('Cloudflare répond → buffer retourné, Pollinations jamais appelé', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.buffer.toString()).toBe('cf-image');
      expect(result.contentType).toBe('image/jpeg');
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('api.cloudflare.com');
    expect(fetchMock.mock.calls[0][0]).toContain('flux-2-klein-4b');
  });

  it('Cloudflare reçoit width/height en multipart/form-data (contrat de l\'API, pas de JSON)', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('width')).toBe(String(CARD_ART_WIDTH));
    expect(body.get('height')).toBe(String(CARD_ART_HEIGHT));
  });

  it('le prompt envoyé inclut une consigne de marge/headroom (évite les têtes coupées au crop)', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get('prompt')).toContain('headroom');
  });
});

describe('generateCardImage — bascule immédiate (quota/404/503)', () => {
  it('Cloudflare HTTP 429 → bascule immédiate vers Pollinations klein (pas de retry sur Cloudflare)', async () => {
    fetchMock.mockResolvedValueOnce(CF_QUOTA_429).mockResolvedValueOnce(POLLINATIONS_OK);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('model=klein');
  });

  it('Cloudflare quota détecté dans le corps (HTTP 200, errors[]) → bascule quand même', async () => {
    fetchMock.mockResolvedValueOnce(CF_QUOTA_IN_BODY).mockResolvedValueOnce(POLLINATIONS_OK);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tous les providers épuisés → { ok: false }', async () => {
    fetchMock
      .mockResolvedValueOnce(CF_QUOTA_429)
      .mockResolvedValueOnce(POLLINATIONS_FAIL)
      .mockResolvedValueOnce(POLLINATIONS_FAIL)
      .mockResolvedValueOnce(CF_QUOTA_429);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(false);
  });
});

describe('generateCardImage — retry transitoire', () => {
  it('erreur réseau sur Cloudflare → 1 retry/2s même provider, puis bascule si échec', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce(POLLINATIONS_OK);

    const p = generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });
    await vi.runAllTimersAsync();
    const result = await p;

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3); // CF x2 (retry) puis Pollinations klein
    expect(fetchMock.mock.calls[0][0]).toContain('api.cloudflare.com');
    expect(fetchMock.mock.calls[1][0]).toContain('api.cloudflare.com');
    expect(fetchMock.mock.calls[2][0]).toContain('model=klein');
  });
});

describe('generateCardImage — issue #<image-format> : format normalisé au ratio de artZone', () => {
  it('Cloudflare renvoie un carré natif (pas de contrôle width/height) → recadré au ratio carte, sans bande', async () => {
    const squarePng = await sharp({
      create: { width: 1024, height: 1024, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: true, result: { image: squarePng.toString('base64') } })
    );

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.buffer).metadata();
    expect(meta.width).toBe(CARD_ART_WIDTH);
    expect(meta.height).toBe(CARD_ART_HEIGHT);
  });

  it('image déjà au bon ratio (Pollinations) → dimensions inchangées, pas de recadrage inutile', async () => {
    process.env.IMAGE_PROVIDER = 'pollinations-klein';
    const alreadyRightRatio = await sharp({
      create: { width: CARD_ART_WIDTH, height: CARD_ART_HEIGHT, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    fetchMock.mockResolvedValueOnce(binaryResponse(new Uint8Array(alreadyRightRatio), 200, 'image/jpeg'));

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.buffer).metadata();
    expect(meta.width).toBe(CARD_ART_WIDTH);
    expect(meta.height).toBe(CARD_ART_HEIGHT);
  });

  it('buffer non-image (fixture de test) → normalisation échoue silencieusement, buffer brut renvoyé tel quel', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.buffer.toString()).toBe('cf-image');
  });

  it('sujet contrasté hors du centre géométrique (haut de l\'image) → crop attention le conserve, pas de perte comme avec un crop centré', async () => {
    // Carré natif (cas Cloudflare) : fond blanc uni + bande sombre limitée aux
    // 150 premiers pixels de hauteur — un crop `position: 'centre'` retire
    // 152px en haut (1024 → 720) et perdrait donc ENTIÈREMENT cette bande.
    const size = 1024;
    const subjectHeight = 150;
    const squareWithTopSubject = await sharp({
      create: { width: size, height: size, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: size, height: subjectHeight, channels: 3, background: { r: 10, g: 10, b: 10 } },
          })
            .png()
            .toBuffer(),
          top: 0,
          left: 0,
        },
      ])
      .png()
      .toBuffer();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: true, result: { image: squareWithTopSubject.toString('base64') } })
    );

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const topStrip = await sharp(result.buffer)
      .extract({ left: 0, top: 0, width: CARD_ART_WIDTH, height: 40 })
      .raw()
      .toBuffer();
    const avgBrightness = topStrip.reduce((sum, byte) => sum + byte, 0) / topStrip.length;

    // Blanc (255) si la bande sombre a été coupée par un crop centré ;
    // nettement plus sombre si le crop attention a conservé le sujet.
    expect(avgBrightness).toBeLessThan(200);
  });
});

describe('generateCardImage — config', () => {
  it('IMAGE_PROVIDER force un seul fournisseur', async () => {
    process.env.IMAGE_PROVIDER = 'pollinations-klein';
    fetchMock.mockResolvedValueOnce(POLLINATIONS_OK);

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('gen.pollinations.ai');
  });

  it('IMAGE_GEN_DISABLE=true → court-circuit immédiat, aucun fetch', async () => {
    process.env.IMAGE_GEN_DISABLE = 'true';

    const result = await generateCardImage('a red birdhouse', { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });

    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const urlOf = (i: number) => String(fetchMock.mock.calls[i]?.[0]);
const CTX: StyleContext = { stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' };
const never = () => new Promise<never>(() => {});

describe('generateCardImage — cascade #150', () => {
  it('ordre : CF klein → Pollinations klein → Pollinations flux → CF schnell', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: false, errors: [{ code: 1, message: 'quota exceeded' }] }, 429));
    await generateCardImage('fox', CTX);
    expect(fetchMock.mock.calls.map((_, i) => urlOf(i))).toEqual([
      expect.stringContaining('@cf/black-forest-labs/flux-2-klein-4b'),
      expect.stringContaining('model=klein'),
      expect.stringContaining('model=flux'),
      expect.stringContaining('@cf/black-forest-labs/flux-1-schnell'),
    ]);
  });

  it('CF schnell : body JSON avec steps 4 (le modèle ignore width/height)', async () => {
    process.env.IMAGE_PROVIDER = 'cloudflare-schnell';
    fetchMock.mockResolvedValue(jsonResponse({ success: true, result: { image: Buffer.from('x').toString('base64') } }));
    await generateCardImage('fox', CTX);
    const init = fetchMock.mock.calls[0][1];
    expect(JSON.parse(init.body)).toMatchObject({ steps: 4 });
  });

  it('POLLINATION_API_KEY absente → aucun fetch Pollinations, bascule', async () => {
    delete process.env.POLLINATION_API_KEY;
    fetchMock.mockResolvedValue(jsonResponse({ success: false, errors: [{ code: 1, message: 'quota' }] }, 429));
    const res = await generateCardImage('fox', CTX);
    expect(fetchMock.mock.calls.some((_, i) => urlOf(i).includes('pollinations'))).toBe(false);
    expect(res).toMatchObject({ ok: false });
  });

  it('Pollinations envoie toujours le header Authorization Bearer', async () => {
    process.env.IMAGE_PROVIDER = 'pollinations-flux';
    fetchMock.mockResolvedValueOnce(POLLINATIONS_OK);
    await generateCardImage('fox', CTX);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer sk_test' } });
  });

  it('timeout de 45 s par appel → fournisseur suivant', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(never).mockResolvedValueOnce(binaryResponse(new Uint8Array([1, 2, 3])));
    const p = generateCardImage('fox', CTX);
    await vi.advanceTimersByTimeAsync(45_000);
    await expect(p).resolves.toMatchObject({ ok: true });
    expect(urlOf(1)).toContain('model=klein');
    vi.useRealTimers();
  });

  it('échéance de 290 s depuis startedAt : aucun appel si moins de 5 s restantes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(300_000);
    // Échéance à 14 000 + 290 000 = 304 000 : il reste 4 s, sous le seuil de 5 s.
    const res = await generateCardImage('fox', CTX, { startedAt: 14_000 });
    expect(res).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('IMAGE_PROVIDER inconnu (ex. ancien « huggingface ») → cascade par défaut', async () => {
    process.env.IMAGE_PROVIDER = 'huggingface';
    fetchMock.mockResolvedValue(jsonResponse({ success: true, result: { image: Buffer.from('x').toString('base64') } }));
    await generateCardImage('fox', CTX);
    expect(urlOf(0)).toContain('flux-2-klein-4b');
  });
});

const STAGES = ['base', 'nv1', 'nv2'] as const;

describe('buildStyleSuffix', () => {
  it('U-142-14 : contient le socle invariant quels que soient le stade et le registre', () => {
    for (const stage of STAGES) {
      for (const register of CREATURE_REGISTERS) {
        const suffix = buildStyleSuffix({ stage, register, family: 'animal-reel', type: 'FIRE' });
        expect(suffix).toContain('single creature, full body, three-quarter view');
        expect(suffix).toContain('two dominant colors plus one saturated accent');
        expect(suffix).toContain('generous headroom above the head');
        expect(suffix).toContain('subject never touching the frame edges');
      }
    }
  });

  it('U-142-15 : le registre mignon décrit une tête surdimensionnée en base, plus petite en nv2', () => {
    const base = buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });
    const nv2 = buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'animal-reel', type: 'FIRE' });
    expect(base).toContain('oversized head larger than the torso');
    expect(nv2).toContain('head much smaller than the body');
    expect(nv2).not.toContain('oversized head larger than the torso');
  });

  it('U-142-16 : le registre brut n’est mignon à aucun stade', () => {
    for (const stage of STAGES) {
      const suffix = buildStyleSuffix({ stage, register: 'brut', family: 'mineral-elemental', type: 'FIRE' });
      expect(suffix).not.toContain('oversized head');
      expect(suffix).not.toContain('smiling');
    }
    expect(buildStyleSuffix({ stage: 'base', register: 'brut', family: 'mineral-elemental', type: 'FIRE' })).toContain(
      'small narrowed eyes under a heavy brow'
    );
  });

  it('U-142-17 : le registre noble remplace le visage par une géométrie symétrique', () => {
    const suffix = buildStyleSuffix({ stage: 'base', register: 'noble', family: 'objet-mecanique', type: 'FIRE' });
    expect(suffix).toContain('no facial expression');
    expect(suffix).toContain('strict bilateral symmetry');
  });

  it('U-142-18 : la clause d’escalade dépend de la famille et n’existe pas en base', () => {
    expect(buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'objet-mecanique', type: 'FIRE' })).not.toContain(
      'additional identical modules'
    );
    expect(buildStyleSuffix({ stage: 'nv1', register: 'mignon', family: 'objet-mecanique', type: 'FIRE' })).toContain(
      'additional identical modules fused to the body'
    );
    expect(buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'animal-reel', type: 'FIRE' })).toContain(
      'its wings, tail, horns or claws grow larger and more pronounced, breaking the outline'
    );
    expect(buildStyleSuffix({ stage: 'nv2', register: 'mignon', family: 'mineral-elemental', type: 'FIRE' })).toContain(
      'hardened geometry, layered plates and spikes'
    );
  });

  it('U-142-19 : les 36 combinaisons × 6 types respectent le plafond de longueur', () => {
    const types: CardType[] = ['METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING'];
    for (const stage of STAGES) {
      for (const register of CREATURE_REGISTERS) {
        for (const family of CREATURE_FAMILIES) {
          for (const type of types) {
            const ctx: StyleContext = { stage, register, family, type };
            expect(buildStyleSuffix(ctx).length).toBeLessThanOrEqual(STYLE_SUFFIX_MAX_CHARS);
          }
        }
      }
    }
  });

  it('#188 : fond chroma vert uni, ni sol ni ombre, à la place de l’ancien fond plat', () => {
    const suffix = buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });
    expect(suffix).toContain('chroma green (#00FF00)');
    expect(suffix).toContain('no cast shadow');
    expect(suffix).not.toContain('plain flat background');
    expect(suffix).not.toContain('magenta');
  });

  it('#188 : fond magenta pour PLANT (une créature verte serait trouée par une clé verte)', () => {
    const suffix = buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'animal-reel', type: 'PLANT' });
    expect(suffix).toContain('magenta (#FF00FF)');
    expect(suffix).not.toContain('chroma green');
  });

  it('#188 : la clause de fond garde sa 6e position (avant « trading card creature art »)', () => {
    const suffix = buildStyleSuffix({ stage: 'base', register: 'mignon', family: 'animal-reel', type: 'FIRE' });
    expect(suffix.indexOf('thick uniform dark outline')).toBeLessThan(suffix.indexOf('chroma green'));
    expect(suffix.indexOf('chroma green')).toBeLessThan(suffix.indexOf('trading card creature art'));
  });
});
