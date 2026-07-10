// app/api/generate/route.test.ts
// Intégration du Route Handler LLM : matrice de statut + compensation
// (tout-ou-rien) + ordre auth-avant-LLM. Mock Supabase + generateCard.

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import type { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
// Mock partiel : on remplace uniquement generateCard, on garde les validateurs
// réels (isValidRarity / isValidDurationHours / COMMENT_MAX_LENGTH) utilisés par la route.
vi.mock('@/lib/gemini', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/gemini')>();
  return { ...actual, generateCard: vi.fn() };
});
vi.mock('@/lib/image-storage', () => ({ generateAndStoreCardImages: vi.fn() }));
// after() ne fait rien seul (pas de request scope en test, cf. issue #94) : on
// capture juste la tâche différée pour l'exécuter/l'attendre explicitement quand
// un test a besoin de vérifier son contenu.
vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>();
  return { ...actual, after: vi.fn() };
});

import { POST } from './route';
import { createClient } from '@/lib/supabase/server';
import { generateCard, SMOKE_TEST_MODEL } from '@/lib/gemini';
import { generateAndStoreCardImages } from '@/lib/image-storage';
import { after } from 'next/server';

/** Exécute et attend la tâche passée au dernier appel de `after()` (mocké). */
async function runDeferredAfterTask(): Promise<void> {
  const task = (after as unknown as Mock).mock.calls.at(-1)?.[0] as (() => Promise<void>) | undefined;
  await task?.();
}

const USER = { id: 'user-1' };

const GENERATED = {
  card: {
    rarity: 'SSR',
    hp: 40,
    name_base: 'Titan',
    lore_base: 'Lore',
    name_nv1: null,
    lore_nv1: null,
    name_nv2: null,
    lore_nv2: null,
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    attack_2_name: null,
    attack_2_dmg: null,
    image_prompt_base: 'img',
  },
  quests: [{ sequence_order: 1, title: 'Q', instruction_details: 'D' }],
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

function req(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return {
    json: async () => body,
    headers: new Headers(headers),
  } as unknown as NextRequest;
}

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateCard as unknown as Mock).mockResolvedValue(GENERATED);
  // Défaut : aucune image générée → pas d'update supplémentaire sur `cards`,
  // les files de réponses des tests existants (avant l'issue #25) restent valides.
  (generateAndStoreCardImages as unknown as Mock).mockResolvedValue({});
});

describe('POST /api/generate', () => {
  it('I-40a : title manquant → 400', async () => {
    const res = await POST(req({ category: 'Tech' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-40b : category vide/espaces → 400', async () => {
    const res = await POST(req({ title: 'Etagère', category: '   ' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-41 : sans session → 401 ET generateCard PAS appelé (auth avant LLM)', async () => {
    useSupabase(makeSupabase({ user: null }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Non authentifié' });
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-42 : generateCard échoue → 503', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (generateCard as unknown as Mock).mockRejectedValue(new Error('LLM down'));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(503);
  });

  it('I-43 : insert carte échoue → 500 (carte)', async () => {
    useSupabase(
      makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
          { data: null, error: { message: 'x' } }, // insert card
        ],
      })
    );

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('carte');
  });

  it('I-44 : insert quêtes échoue → carte supprimée + 500 (quêtes)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null }, // insert card .select().single()
        { error: { message: 'quests fail' } }, // insert quests .select()
        { error: null }, // delete card (compensation)
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('quêtes');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-45 : insert matériaux échoue → carte supprimée + 500 (matériaux)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null }, // insert card
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests .select()
        { error: { message: 'mat fail' } }, // insert materials
        { error: null }, // delete card
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('matériaux');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-47 : succès, Exposition non pleine → 201 { cardId, status: HAND }, user_id + type (référentiel) attachés (issue #104)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1', status: 'HAND' });
    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'HAND', user_id: 'user-1', type: 'FIRE' })
    );
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {});
  });

  it('I-64 : Exposition pleine (5 cartes HAND) → carte insérée en DECK, réponse { status: DECK } (issue #104)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 5, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1', status: 'DECK' });
    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DECK', user_id: 'user-1', type: 'FIRE' })
    );
  });

  it('I-51 : carte avec sous-étapes → insert quest_steps mappé par sequence_order', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [
            { sequence_order: 1, label: 'Sous-étape 1' },
            { sequence_order: 2, label: 'Sous-étape 2' },
          ],
        },
      ],
    });
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null }, // insert card
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests .select()
        { error: null }, // insert quest_steps
        { error: null }, // insert materials
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(client._builder.insert).toHaveBeenCalledWith([
      { sequence_order: 1, label: 'Sous-étape 1', quest_id: 'quest-1' },
      { sequence_order: 2, label: 'Sous-étape 2', quest_id: 'quest-1' },
    ]);
  });

  it('I-52 : insert quest_steps échoue → carte supprimée + 500 (sous-étapes)', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [{ sequence_order: 1, label: 'Sous-étape 1' }],
        },
      ],
    });
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: { message: 'steps fail' } }, // insert quest_steps
        { error: null }, // delete card (compensation)
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('sous-étapes');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  // --- Champs avancés (issue #20) ---

  it('I-48a : rareté invalide → 400, generateCard PAS appelé', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', rarity: 'XR' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-48b : durée ≤ 0 → 400, generateCard PAS appelé', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: 0 }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-48c : durée non numérique → 400', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: 'abc' }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-48d : commentaire trop long (> 500) → 400', async () => {
    useSupabase(makeSupabase({ user: USER }));
    const res = await POST(req({ title: 'Etagère', category: 'Bricolage', comment: 'x'.repeat(501) }));
    expect(res.status).toBe(400);
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-49 : champs avancés valides → transmis à generateCard en opts', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(
      req({ title: 'Etagère', category: 'Bricolage', rarity: 'UR', durationHours: 5, comment: '  contexte  ' })
    );

    expect(res.status).toBe(201);
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {
      rarity: 'UR',
      durationHours: 5,
      comment: 'contexte',
    });
  });

  it('I-50 : durée en string numérique ("5") → coercée en number', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: '5' }));

    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', { durationHours: 5 });
  });

  // --- Résolution catégorie → élément (issue #35, RG-04c) ---

  it('I-58 : catégorie inconnue → 400, generateCard pas appelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Astrologie' }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Catégorie invalide');
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-59 : catégorie désactivée (filtrée par is_active=true côté requête) → 400', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Menuiserie' }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Catégorie invalide');
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-60 : erreur DB lors du lookup catégorie → 500, generateCard pas appelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'db down' } }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('catégorie');
    expect(generateCard).not.toHaveBeenCalled();
  });

  // --- Isolation smoke test prod (issue #58) ---

  describe('header x-smoke-test-token', () => {
    const successClient = () =>
      makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null },
          { data: { id: 'card-1' }, error: null },
          { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
          { error: null },
        ],
      });

    afterEach(() => {
      delete process.env.SMOKE_TEST_TOKEN;
    });

    it('I-61 : token correct → generateCard forcé sur SMOKE_TEST_MODEL', async () => {
      process.env.SMOKE_TEST_TOKEN = 'secret';
      useSupabase(successClient());

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': 'secret' }));

      expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {}, [SMOKE_TEST_MODEL]);
    });

    it('I-62 : token incorrect → cascade normale (pas d’override)', async () => {
      process.env.SMOKE_TEST_TOKEN = 'secret';
      useSupabase(successClient());

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': 'wrong' }));

      expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {});
    });

    it('I-63 : SMOKE_TEST_TOKEN non configuré côté serveur → header ignoré (fail-closed)', async () => {
      delete process.env.SMOKE_TEST_TOKEN;
      useSupabase(successClient());

      await POST(req({ title: 'Etagère', category: 'Bricolage' }, { 'x-smoke-test-token': '' }));

      expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {});
    });
  });

  // --- Génération d'images best-effort (issue #25) ---

  describe('génération d’images best-effort', () => {
    const successClient = () =>
      makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
          { data: { id: 'card-1' }, error: null }, // insert card
          { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests
          { error: null }, // insert materials
          { error: null }, // update cards (image_url_*)
        ],
      });

    it('images générées avec succès → update appelé, carte créée normalement', async () => {
      (generateAndStoreCardImages as unknown as Mock).mockResolvedValue({ image_url_base: 'https://cdn/x.png' });
      const client = successClient();
      useSupabase(client);

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));
      await runDeferredAfterTask();

      expect(res.status).toBe(201);
      expect(generateAndStoreCardImages).toHaveBeenCalledWith(client, 'card-1', {
        base: 'img',
        nv1: null,
        nv2: null,
      });
      expect(client._builder.update).toHaveBeenCalledWith({ image_url_base: 'https://cdn/x.png' });
    });

    it('génération d’images throw → carte quand même créée, PAS de rollback (delete)', async () => {
      (generateAndStoreCardImages as unknown as Mock).mockRejectedValue(new Error('tous providers down'));
      const client = makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
          { data: { id: 'card-1' }, error: null }, // insert card
          { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests
          { error: null }, // insert materials
        ],
      });
      useSupabase(client);

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));
      await runDeferredAfterTask();

      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ cardId: 'card-1', status: 'HAND' });
      expect(client._builder.delete).not.toHaveBeenCalled();
    });

    it('aucune image obtenue (résultat vide) → pas d’update appelé', async () => {
      (generateAndStoreCardImages as unknown as Mock).mockResolvedValue({});
      const client = makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
          { data: { id: 'card-1' }, error: null }, // insert card
          { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests
          { error: null }, // insert materials
        ],
      });
      useSupabase(client);

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));
      await runDeferredAfterTask();

      expect(res.status).toBe(201);
      expect(client._builder.update).not.toHaveBeenCalled();
    });
  });

  // --- issue #94 : génération d'images différée après la réponse (évite le 504 Vercel) ---

  describe('génération d’images différée via after() (issue #94)', () => {
    it('la réponse 201 est renvoyée SANS attendre generateAndStoreCardImages', async () => {
      const client = makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
        { count: 0, error: null }, // HAND count (RG-01/RG-02, issue #104)
          { data: { id: 'card-1' }, error: null }, // insert card
          { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests
          { error: null }, // insert materials
        ],
      });
      useSupabase(client);

      const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

      expect(res.status).toBe(201);
      expect(generateAndStoreCardImages).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledTimes(1);
    });
  });
});
