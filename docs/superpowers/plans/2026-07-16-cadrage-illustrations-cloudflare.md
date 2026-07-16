# Cadrage des illustrations (Cloudflare flux-2-klein-4b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Éliminer la cause principale des têtes coupées sur les illustrations générées en remplaçant le modèle Cloudflare `flux-1-schnell` (aucun contrôle de dimensions, carré natif forcé, ~25% de hauteur retirée au crop) par `flux-2-klein-4b` (width/height natifs), et ajouter une consigne de marge/headroom au prompt de style en filet de sécurité pour les 3 fournisseurs.

**Architecture:** Deux changements indépendants dans `lib/image-gen.ts`, sans changement de structure : (1) l'URL et le corps de requête de `callCloudflare` changent de modèle et gagnent `width`/`height` (mêmes constantes `CARD_ART_WIDTH`/`CARD_ART_HEIGHT` déjà utilisées par HF/Pollinations) ; (2) `STYLE_SUFFIX` gagne une clause de composition supplémentaire. Le crop serveur `normalizeToCardArt` (sharp, `fit: 'cover'`, `position: sharp.strategy.attention`) reste inchangé — il devient un filet de sécurité plutôt que le seul rempart contre le crop de tête.

**Tech Stack:** TypeScript, Vitest, `sharp` (déjà en dépendance de production).

## Global Constraints

- TypeScript strict — aucun `any` introduit.
- Toute modification de `lib/image-gen.ts` documentée dans `app/api/generate/CLAUDE.md` dans le **même commit** (règle du `CLAUDE.md` racine).
- Aucun changement de structure de réponse ({success, result: {image}}) — seule l'URL/le corps de la requête sortante changent.
- Ne pas toucher à HF/Pollinations, à `normalizeToCardArt`, ni à la logique de bascule/retry (switchNow, 1 retry/2s) — hors périmètre.

---

### Task 1: Remplacer le modèle Cloudflare `flux-1-schnell` par `flux-2-klein-4b` (width/height natifs)

**Files:**
- Modify: `lib/image-gen.ts:26-38` (bloc de commentaire), `lib/image-gen.ts:64-93` (`callCloudflare`)
- Modify: `lib/image-gen.test.ts:62-76` (describe `generateCardImage — succès direct`)
- Modify: `app/api/generate/CLAUDE.md:15,17` (entrées documentant le modèle Cloudflare et l'absence de width/height)

**Interfaces:**
- Consomme : `CARD_ART_WIDTH`, `CARD_ART_HEIGHT` (déjà exportés, `lib/image-gen.ts:39-40`), aliasés `WIDTH`/`HEIGHT` (`lib/image-gen.ts:41-42`) — déjà utilisés par `callHuggingFace`/`callPollinations`, aucun changement de ces constantes.
- Produit : `callCloudflare` garde exactement la même signature (`(prompt: string) => Promise<ProviderOutcome>`) et le même parsing de réponse — aucun consommateur en aval (`generateCardImage`) ne change.

- [ ] **Step 1: Modifier le test existant pour attendre le nouveau modèle et width/height (doit échouer avant l'implémentation)**

Remplacer dans `lib/image-gen.test.ts` (lignes 62-76) :

```ts
describe('generateCardImage — succès direct', () => {
  it('Cloudflare répond → buffer retourné, HF/Pollinations jamais appelés', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    const result = await generateCardImage('a red birdhouse');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.buffer.toString()).toBe('cf-image');
      expect(result.contentType).toBe('image/png');
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('api.cloudflare.com');
    expect(fetchMock.mock.calls[0][0]).toContain('flux-2-klein-4b');
  });

  it('Cloudflare reçoit width/height (issue têtes coupées : plus de carré natif forcé)', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    await generateCardImage('a red birdhouse');

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.width).toBe(CARD_ART_WIDTH);
    expect(body.height).toBe(CARD_ART_HEIGHT);
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec attendu**

Run: `npx vitest run lib/image-gen.test.ts`
Expected: FAIL — `expect(...).toContain('flux-2-klein-4b')` échoue (l'URL contient encore `flux-1-schnell`), et `body.width`/`body.height` sont `undefined` (le corps actuel n'envoie que `prompt`/`steps`).

- [ ] **Step 3: Implémenter — changer l'URL et le corps de requête de `callCloudflare`**

Remplacer dans `lib/image-gen.ts` (lignes 64-93), seules les 2 lignes de la requête `fetch` changent (reste identique) :

```ts
async function callCloudflare(prompt: string): Promise<ProviderOutcome> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    return { ok: false, switchNow: true, message: 'Cloudflare non configuré (clés absentes)' };
  }
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.slice(0, 2048), width: WIDTH, height: HEIGHT }),
      }
    );
    const body = (await res.json().catch(() => null)) as CloudflareResponse | null;
    if (!res.ok || !body?.success || !body.result?.image) {
      const errMsg = body?.errors?.map(e => `${e.code}:${e.message}`).join('; ') ?? `HTTP ${res.status}`;
      const switchNow =
        res.status === 429 ||
        res.status === 404 ||
        res.status === 503 ||
        /quota|limit|exceeded|not.?found|unavailable/i.test(errMsg);
      return { ok: false, switchNow, message: `Cloudflare: ${errMsg}` };
    }
    return { ok: true, buffer: Buffer.from(body.result.image, 'base64'), contentType: 'image/png' };
  } catch (err) {
    return { ok: false, switchNow: false, message: `Cloudflare: ${(err as Error).message}` };
  }
}
```

(`steps` est retiré du corps : la doc Cloudflare pour `flux-2-klein-4b` précise que le nombre de steps est fixe à 4 et non ajustable — l'envoyer serait un paramètre mort.)

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run lib/image-gen.test.ts`
Expected: PASS (tous les tests du fichier, y compris les 2 nouveaux et les tests de bascule/retry qui référencent encore `api.cloudflare.com` sans préciser le modèle).

- [ ] **Step 5: Mettre à jour le bloc de commentaire `lib/image-gen.ts:26-38`**

Remplacer :

```ts
// Ratio exact de .artZone (CardBase.module.css) : carte en aspect-ratio 5/7,
// artZone = flex 0 0 50% de la hauteur → 5 / (7 × 0.5) = 10/7 ≈ 1.4286
// (paysage). Demander ce ratio en sortie évite le bug des bandes verticales
// (issue #<image-format>) : Cloudflare (flux-1-schnell) n'expose AUCUN
// paramètre width/height (juste prompt/steps, cf. doc Cloudflare Workers AI)
// et renvoie un carré natif ; HF/Pollinations honorent WIDTH/HEIGHT mais pas
// forcément exactement. Avec l'ancien portrait 768×1024 (3:4), object-fit:
// cover sur artZone (paysage) ne recadrait JAMAIS horizontalement (scaleX >
// scaleY dans ce sens de désaccord) — toute marge de fond laissée par le
// modèle sur les côtés de son sujet centré restait donc visible telle quelle.
// `normalizeToCardArt` (plus bas) recadre TOUJOURS le résultat final à ce
// ratio via sharp, quel que soit le provider — source de vérité unique,
// plus robuste qu'un simple ajustement de WIDTH/HEIGHT par provider.
```

par :

```ts
// Ratio exact de .artZone (CardBase.module.css) : carte en aspect-ratio 5/7,
// artZone = flex 0 0 50% de la hauteur → 5 / (7 × 0.5) = 10/7 ≈ 1.4286
// (paysage). Demander ce ratio en sortie évite le bug des bandes verticales :
// avec l'ancien portrait 768×1024 (3:4) demandé à HF/Pollinations, object-fit:
// cover sur artZone (paysage) ne recadrait JAMAIS horizontalement (désaccord
// d'orientation) — toute marge de fond laissée par le modèle sur les côtés
// de son sujet centré restait donc visible telle quelle.
// Cloudflare utilisait `flux-1-schnell` (aucun paramètre width/height, carré
// natif forcé, ~25% de hauteur retirée par normalizeToCardArt — cause
// principale des têtes coupées, cf. docs/superpowers/specs/2026-07-16-cadrage-illustrations-design.md)
// jusqu'à son remplacement par `flux-2-klein-4b` (GA janvier 2026), qui
// honore width/height nativement comme HF/Pollinations.
// `normalizeToCardArt` (plus bas) recadre TOUJOURS le résultat final à ce
// ratio via sharp, quel que soit le provider — source de vérité unique,
// filet de sécurité si un provider n'honore pas exactement les dimensions
// demandées (jamais le seul rempart depuis ce fix).
```

- [ ] **Step 6: Mettre à jour `app/api/generate/CLAUDE.md`**

Dans l'entrée `**Illustrations de carte = cascade images gratuite...**` (ligne 15), remplacer :

```
**Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell`, 10k neurons/jour, réponse JSON `{result:{image:"<base64>"}}`)
```

par :

```
**Cloudflare Workers AI** (`@cf/black-forest-labs/flux-2-klein-4b`, 10k neurons/jour, réponse JSON `{result:{image:"<base64>"}}`, width/height natifs)
```

Dans l'entrée `**Format d'image = toujours recadré côté serveur...**` (ligne 17), remplacer le paragraphe :

```
**Cloudflare Workers AI ne fournit AUCUN paramètre width/height** pour `@cf/black-forest-labs/flux-1-schnell` (uniquement `prompt`/`steps`, confirmé sur la doc officielle) et renvoie donc un carré natif quel que soit le prompt ; avant ce fix, `WIDTH`/`HEIGHT` (utilisés seulement par HF/Pollinations) étaient en portrait `768×1024` (3:4), l'exact opposé d'orientation par rapport à `artZone`.
```

par :

```
**Cloudflare utilisait `flux-1-schnell`, qui ne fournit AUCUN paramètre width/height** (uniquement `prompt`/`steps`) et renvoyait donc un carré natif quel que soit le prompt — remplacé depuis par `flux-2-klein-4b` (GA janvier 2026), qui honore `width`/`height` nativement comme HF/Pollinations (voir entrée dédiée ci-dessous sur le crop `attention`, qui documente la cause exacte des têtes coupées et son historique). Avant un fix antérieur, `WIDTH`/`HEIGHT` (utilisés seulement par HF/Pollinations) étaient en portrait `768×1024` (3:4), l'exact opposé d'orientation par rapport à `artZone`.
```

- [ ] **Step 7: Commit**

```bash
git add lib/image-gen.ts lib/image-gen.test.ts app/api/generate/CLAUDE.md
git commit -m "$(cat <<'EOF'
fix: remplace flux-1-schnell par flux-2-klein-4b (width/height natifs, têtes coupées)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Ajouter une consigne de marge/headroom à `STYLE_SUFFIX` (filet de sécurité tous providers)

**Files:**
- Modify: `lib/image-gen.ts:19-24` (`STYLE_SUFFIX`)
- Modify: `lib/image-gen.test.ts` (nouveau test dans `describe('generateCardImage — succès direct')`)
- Modify: `app/api/generate/CLAUDE.md:19` (entrée sur le crop `attention`)

**Interfaces:**
- Consomme : rien de nouveau — `STYLE_SUFFIX` est une constante privée du module, concaténée dans `generateCardImage` (`lib/image-gen.ts:187`, inchangé).
- Produit : rien de nouveau en aval — seul le contenu du prompt envoyé change.

- [ ] **Step 1: Écrire le test (doit échouer avant l'implémentation)**

Ajouter dans `lib/image-gen.test.ts`, à l'intérieur de `describe('generateCardImage — succès direct', ...)`, après le test existant :

```ts
  it('le prompt envoyé inclut une consigne de marge/headroom (évite les têtes coupées au crop)', async () => {
    fetchMock.mockResolvedValueOnce(CF_OK);

    await generateCardImage('a red birdhouse');

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.prompt).toContain('headroom');
  });
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npx vitest run lib/image-gen.test.ts`
Expected: FAIL — `body.prompt` ne contient pas `"headroom"` (STYLE_SUFFIX actuel ne le mentionne pas).

- [ ] **Step 3: Implémenter — ajouter la clause à `STYLE_SUFFIX`**

Remplacer dans `lib/image-gen.ts` (lignes 19-24) :

```ts
// RG-13 : suffixe de style fixe, appliqué ici (pas dans buildPrompt de
// lib/gemini.ts, qui ne gère que le prompt "métier", pas le rendu visuel final).
const STYLE_SUFFIX =
  ', creature monster design, single fantastical beast, clear body silhouette with limbs and head, ' +
  'Pokemon-style monster illustration, dynamic pose, vibrant digital painting, trading card art, ' +
  'dramatic lighting, detailed textures, centered composition, plain simple background';
```

par :

```ts
// RG-13 : suffixe de style fixe, appliqué ici (pas dans buildPrompt de
// lib/gemini.ts, qui ne gère que le prompt "métier", pas le rendu visuel final).
// "generous headroom"/"never touching the frame edges" : filet de sécurité
// contre les têtes coupées au crop serveur (normalizeToCardArt) — ajouté en
// complément du fix de modèle Cloudflare, cf.
// docs/superpowers/specs/2026-07-16-cadrage-illustrations-design.md.
const STYLE_SUFFIX =
  ', creature monster design, single fantastical beast, clear body silhouette with limbs and head, ' +
  'Pokemon-style monster illustration, dynamic pose, vibrant digital painting, trading card art, ' +
  'dramatic lighting, detailed textures, centered composition, full-body shot with generous headroom ' +
  'above the head, subject never touching the frame edges, plain simple background';
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run lib/image-gen.test.ts`
Expected: PASS (tous les tests du fichier).

- [ ] **Step 5: Mettre à jour `app/api/generate/CLAUDE.md`**

Dans l'entrée `**Crop \`sharp.strategy.attention\`...**` (ligne 19), après la phrase se terminant par `« mise en page réellement générée par le modèle. »`, ajouter :

```
Depuis le remplacement de Cloudflare par `flux-2-klein-4b` (voir entrée ci-dessus), ce crop agressif (~25% de hauteur) ne concerne plus qu'un cas résiduel (provider ne respectant pas exactement `width`/`height`) plutôt que le cas systématique qu'il était avec `flux-1-schnell`. `STYLE_SUFFIX` inclut désormais une clause explicite de marge (« generous headroom above the head, subject never touching the frame edges ») en filet de sécurité supplémentaire — les deux mécanismes (dimensions correctes en amont + headroom dans le prompt + crop `attention` en aval) sont indépendants et cumulatifs, aucun ne remplace les autres.
```

- [ ] **Step 6: Commit**

```bash
git add lib/image-gen.ts lib/image-gen.test.ts app/api/generate/CLAUDE.md
git commit -m "$(cat <<'EOF'
fix: ajoute une consigne de headroom au prompt de style (filet de sécurité crop)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

## Notes pour l'exécutant

- Aucune clé Cloudflare n'est nécessaire pour ce plan : tout est couvert par les mocks `fetch` de `lib/image-gen.test.ts`. `npm run check:image-gen` (`lib/image-gen.live.test.ts`) fait un vrai appel réseau et s'auto-skip sans `CLOUDFLARE_API_TOKEN` — ne pas s'attendre à ce qu'il tourne en local sans la clé, et ne pas le considérer comme un blocage si absent.
- La validation visuelle réelle du style `flux-2-klein-4b` (cohérence avec le rendu attendu) ne peut se faire qu'en observant de vraies générations en prod après déploiement — hors périmètre de ce plan (pas testable ici).
