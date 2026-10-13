# Cascades LLM et images (issue #150) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** retirer les modèles Gemini dépréciés et les fournisseurs d'images morts, ajouter deux modèles GLM gratuits en dernier secours, borner chaque appel par un timeout et chaque cascade par une échéance globale, et générer systématiquement les 3 stades d'une carte (plus un stade isolé réutilisable par #158).

**Architecture :** `lib/gemini.ts` est éclaté en modules à responsabilité unique : contrat de carte (`lib/llm-card.ts`), prompts (`lib/llm-prompt.ts`), adaptateurs fournisseurs (`lib/llm-providers.ts`) et orchestration de la cascade (`lib/llm.ts`). Un module pur `lib/deadline.ts` porte timeouts et échéances, partagé par la cascade texte et la cascade images. La liste des raretés quitte le module LLM pour `lib/rarity.ts` (tâche reprise de #163).

**Tech Stack :** Next.js 16 (App Router), TypeScript strict, Vitest 4 (fake timers), `@google/genai` 2.x (conservé), `fetch` natif pour z.ai et les fournisseurs d'images, `sharp`.

**Spec :** issue [#150](https://github.com/ouro84/atrium/issues/150) (corps réécrit le 2026-10-13 : décisions, mesures réelles, critères d'acceptation). Règles : `SPECS_FONCTIONNELLES.md` (RG-04, RG-04a, RG-04c, RG-05, RG-10 à RG-13, RG-20), `docs/features/edition-quetes.md` (RG-20). Pièges : `lib/CLAUDE.md`, `app/api/generate/CLAUDE.md`.

## Global Constraints

- Cascade LLM par défaut, dans cet ordre : `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash` → `gemini-2.5-flash-lite` → `glm-4.7-flash` → `glm-4.5-flash`.
- Timeouts LLM : **45 s** par appel Gemini, **120 s** par appel GLM ; **échéance globale de 270 s** pour la cascade texte, mesurée depuis le début de la requête.
- `SMOKE_TEST_MODEL` = `gemini-3.5-flash-lite`.
- GLM : endpoint `https://api.z.ai/api/paas/v4/chat/completions` (jamais `/api/coding/...`), `Authorization: Bearer ${GLM_API_KEY}`, `response_format: { type: 'json_object' }`, `thinking: { type: 'disabled' }`, schéma JSON dans le prompt. Sans `GLM_API_KEY`, les maillons GLM sont retirés de la cascade (un `console.warn`).
- Bascule immédiate (sans retry) sur : timeout, Gemini 429/404/503 (ou message équivalent), toute réponse HTTP non-2xx de z.ai. Retry unique après 2 s, même modèle, sur erreur transitoire (réseau, JSON illisible, validation échouée).
- Cascade images par défaut : `cloudflare-klein` (`@cf/black-forest-labs/flux-2-klein-4b`, multipart) → `pollinations-klein` (`model=klein`) → `pollinations-flux` (`model=flux`) → `cloudflare-schnell` (`@cf/black-forest-labs/flux-1-schnell`, JSON, `steps: 4`).
- Images : **45 s** par appel, **échéance de 290 s** depuis le début de la requête. Hugging Face retiré entièrement (code, tests, `HUGGINGFACE_API_TOKEN`). `POLLINATION_API_KEY` obligatoire pour Pollinations (sans clé → bascule immédiate).
- `@google/genai` conservé, aucune dépendance ajoutée.
- Contrats inchangés : `RESPONSE_SCHEMA` (6 champs nv1/nv2 désormais requis), overrides rareté/durée appliqués **avant** `validateGeneratedCard` (RG-04a/RG-05), jamais de `type` demandé au LLM (RG-04c), mode mock et e2e sans aucun appel réel.
- Code, noms et commits en anglais ; commentaires de code en français comme le reste du repo ; commits au format `type: description`, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Connu et hors périmètre : `npx tsc --noEmit` remonte 3 erreurs déjà présentes sur `main` (`UpdateToast.test.tsx`, `mock-generate.test.ts`). Ne pas en ajouter.

## Review Focus

1. **Cascade entièrement saturée** (tous les modèles en 429/1305) : l'utilisateur doit recevoir le 503 « Génération échouée… » en quelques secondes, pas après 270 s. Test : Task 6, « tous les modèles en bascule immédiate → rejet sans attendre l'échéance ».
2. **Modèle qui ne répond jamais** : l'appel doit être coupé à 45 s (Gemini) ou 120 s (GLM) et la cascade continuer. Test : Task 6, « timeout Gemini à 45 s → bascule ».
3. **Échéance épuisée en cours de cascade** : plus aucun appel ne démarre si le temps restant est sous 5 s, et le dernier appel reçoit `min(timeout, temps restant)`. Test : Task 6, « l'appel reçoit le temps restant quand il est inférieur au timeout ».
4. **GLM renvoie le JSON entouré de ```json** (observé en mesure réelle) : la carte doit être acceptée. Test : Task 5, « contenu entouré de balises markdown → JSON extrait ».
5. **Pollinations sans clé en prod** : bascule immédiate vers le fournisseur suivant, sans requête réseau et avec un message explicite. Test : Task 9, « POLLINATION_API_KEY absente → aucun fetch Pollinations, bascule ».

---

## Fichiers

| Fichier | Rôle |
|---|---|
| `lib/rarity.ts` (créé) | Source unique des raretés : `VALID_RARITIES`, `isValidRarity`, `RARITY_LABELS` |
| `lib/deadline.ts` (créé) | `createDeadline`, `withTimeout`, `TimeoutError`, `sleep` — purs |
| `lib/llm-card.ts` (créé) | Contrat de carte générée : types, `RESPONSE_SCHEMA`, `validateGeneratedCard`, `applyOverrides`, `GenerateOptions`, `COMMENT_MAX_LENGTH`, `isValidDurationHours` ; contrat de stade isolé |
| `lib/llm-prompt.ts` (créé) | `buildPrompt`, `buildStagePrompt`, libellés FR |
| `lib/llm-providers.ts` (créé) | `LlmModel`, `LlmCallError`, `callGemini`, `callGlm`, `extractJson` |
| `lib/llm.ts` (créé) | Cascade : `DEFAULT_CASCADE`, `SMOKE_TEST_MODEL`, `resolveCascade`, `generateCard`, `generateStage` |
| `lib/gemini.ts` (supprimé) | Remplacé par les 4 modules ci-dessus |
| `lib/image-gen.ts` (modifié) | Nouvelle cascade images, timeouts, échéance, retrait HF |
| `lib/image-storage.ts`, `lib/card-creation.ts`, `lib/actions.ts`, `app/api/generate/route.ts` (modifiés) | Transmettent `startedAt` et les nouveaux imports |
| `scripts/dev-mock/mock-cards.json` (modifié) | Fixture SR complétée des stades nv1/nv2 |
| Composants UI rareté (modifiés) | `AtelierForm.tsx`, `PantheonClient.tsx`, `ReserveClient.tsx`, `StatsClient.tsx`, `StatsChart.tsx` |
| Live checks | `lib/llm-gemini.live.test.ts` (renommé), `lib/llm-glm.live.test.ts` (créé), `lib/image-gen.live.test.ts` (modifié) |
| Config / docs | `package.json`, `.env.example`, `.github/workflows/ci.yml`, `ADR.md`, `CLAUDE.md`, `lib/CLAUDE.md`, `app/api/generate/CLAUDE.md`, `README.md`, `SPECS_FONCTIONNELLES.md` |

---

### Task 1 : source unique des raretés (`lib/rarity.ts`)

**Files :**
- Create : `lib/rarity.ts`, `lib/rarity.test.ts`
- Modify : `lib/gemini.ts` (réexport temporaire), `components/atelier/AtelierForm.tsx:9-14`, `components/card/PantheonClient.tsx:8,55`, `components/card/ReserveClient.tsx:12`, `components/profil/StatsClient.tsx:7`, `components/profil/StatsChart.tsx:3`

**Interfaces :**
- Produces : `VALID_RARITIES: readonly ['SR','SSR','UR','LR']`, `isValidRarity(v: unknown): v is CardRarity`, `RARITY_LABELS: Record<CardRarity, string>`.

- [ ] **Step 1 : écrire le test qui échoue** — `lib/rarity.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { VALID_RARITIES, isValidRarity, RARITY_LABELS } from './rarity';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe('lib/rarity', () => {
  it('ordonne les raretés de la plus facile à la plus rare', () => {
    expect(VALID_RARITIES).toEqual(['SR', 'SSR', 'UR', 'LR']);
  });

  it('isValidRarity accepte le domaine et rejette le reste', () => {
    expect(isValidRarity('UR')).toBe(true);
    expect(isValidRarity('XR')).toBe(false);
    expect(isValidRarity(null)).toBe(false);
  });

  it('a un libellé pour chaque rareté', () => {
    expect(Object.keys(RARITY_LABELS).sort()).toEqual([...VALID_RARITIES].sort());
  });

  it('aucun composant ne redéclare la liste ni n’importe le module LLM (#163)', () => {
    const offenders = sourceFiles(path.resolve(__dirname, '../components')).filter(f => {
      const src = readFileSync(f, 'utf8');
      return /\[\s*'SR',\s*'SSR',\s*'UR',\s*'LR'\s*\]/.test(src) || /from '@\/lib\/(gemini|llm)/.test(src);
    });
    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/rarity.test.ts` → FAIL (`Cannot find module './rarity'`).

- [ ] **Step 3 : implémenter** — `lib/rarity.ts` :

```ts
// lib/rarity.ts
// Source unique des raretés (RG-04a, tâche reprise de #163). L'UI importe d'ici,
// jamais depuis le module LLM : un composant client ne doit pas tirer le code
// serveur de génération dans son bundle.
import type { CardRarity } from '@/types';

export const VALID_RARITIES = ['SR', 'SSR', 'UR', 'LR'] as const satisfies readonly CardRarity[];

export const RARITY_LABELS: Record<CardRarity, string> = {
  SR: 'SR — Facile',
  SSR: 'SSR — Technique',
  UR: 'UR — Expert',
  LR: 'LR — Maîtrise rare',
};

export function isValidRarity(v: unknown): v is CardRarity {
  return typeof v === 'string' && (VALID_RARITIES as readonly string[]).includes(v);
}
```

Dans `lib/gemini.ts`, remplacer la déclaration locale de `VALID_RARITIES` et `isValidRarity` par `import { VALID_RARITIES, isValidRarity } from '@/lib/rarity';` suivi de `export { VALID_RARITIES, isValidRarity };` (le module sera supprimé en Task 6, ce réexport évite de casser ses importeurs d'ici là), et utiliser `[...VALID_RARITIES]` comme `enum` de `RESPONSE_SCHEMA.card.properties.rarity`.

Composants :
- `AtelierForm.tsx` : supprimer `const RARITIES = [...]`, importer `VALID_RARITIES, RARITY_LABELS` depuis `@/lib/rarity`, et itérer `VALID_RARITIES.map(r => <option key={r} value={r}>{RARITY_LABELS[r]}</option>)` à la place de `RARITIES.map(...)` (garder exactement le même balisage d'`<option>` qu'aujourd'hui).
- `PantheonClient.tsx` / `ReserveClient.tsx` : `import { VALID_RARITIES } from '@/lib/rarity';` ; dans `PantheonClient`, supprimer `RARITY_ORDER_BADGES` et utiliser `VALID_RARITIES` à la ligne 115.
- `StatsClient.tsx` / `StatsChart.tsx` : supprimer `RARITY_ORDER`, importer `VALID_RARITIES` et remplacer chaque usage de `RARITY_ORDER`.

- [ ] **Step 4 : vérifier** — `npx vitest run lib/rarity.test.ts components` → PASS ; `npm run lint` → aucune erreur.

- [ ] **Step 5 : commit**

```bash
git add lib/rarity.ts lib/rarity.test.ts lib/gemini.ts components
git commit -m "refactor: single source of truth for rarities (#163, #150)"
```

---

### Task 2 : échéances et timeouts (`lib/deadline.ts`)

**Files :**
- Create : `lib/deadline.ts`, `lib/deadline.test.ts`

**Interfaces :**
- Produces :
  - `type Deadline = { readonly expiresAt: number; remainingMs(): number }`
  - `createDeadline(startedAt: number, budgetMs: number): Deadline`
  - `class TimeoutError extends Error` (`name === 'TimeoutError'`, propriété `timeoutMs: number`)
  - `withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T>`
  - `sleep(ms: number): Promise<void>`

- [ ] **Step 1 : écrire le test qui échoue** — `lib/deadline.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createDeadline, withTimeout, TimeoutError, sleep } from './deadline';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createDeadline', () => {
  it('décompte le temps restant depuis startedAt, jamais négatif', () => {
    vi.setSystemTime(10_000);
    const d = createDeadline(10_000, 5_000);
    expect(d.remainingMs()).toBe(5_000);
    vi.setSystemTime(13_000);
    expect(d.remainingMs()).toBe(2_000);
    vi.setSystemTime(20_000);
    expect(d.remainingMs()).toBe(0);
  });
});

describe('withTimeout', () => {
  it('renvoie le résultat si fn termine avant le délai', async () => {
    await expect(withTimeout(async () => 'ok', 1_000)).resolves.toBe('ok');
  });

  it('rejette en TimeoutError et annule le signal quand le délai expire', async () => {
    let captured: AbortSignal | undefined;
    const p = withTimeout(signal => {
      captured = signal;
      return new Promise<never>(() => {});
    }, 45_000);
    const assertion = expect(p).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(45_000);
    await assertion;
    expect(captured?.aborted).toBe(true);
  });

  it('propage l’erreur de fn sans la transformer', async () => {
    await expect(withTimeout(async () => { throw new Error('boom'); }, 1_000)).rejects.toThrow('boom');
  });

  it('délai ≤ 0 → TimeoutError immédiate, fn jamais appelée', async () => {
    const fn = vi.fn();
    await expect(withTimeout(fn, 0)).rejects.toBeInstanceOf(TimeoutError);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('sleep', () => {
  it('se résout après le délai', async () => {
    const done = vi.fn();
    void sleep(2_000).then(done);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/deadline.test.ts` → FAIL (module absent).

- [ ] **Step 3 : implémenter** — `lib/deadline.ts` :

```ts
// lib/deadline.ts
// Timeouts par appel et échéance globale, partagés par la cascade texte
// (lib/llm.ts) et la cascade images (lib/image-gen.ts). Issue #150 : sans
// borne, un modèle qui ne répond pas consommait tout le budget de 300 s de la
// fonction Vercel et finissait en 504 sans carte. Basé sur setTimeout pour
// rester pilotable par les fake timers de Vitest.

export type Deadline = { readonly expiresAt: number; remainingMs(): number };

export function createDeadline(startedAt: number, budgetMs: number): Deadline {
  const expiresAt = startedAt + budgetMs;
  return { expiresAt, remainingMs: () => Math.max(0, expiresAt - Date.now()) };
}

export class TimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Délai dépassé (${timeoutMs} ms)`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) return Promise.reject(new TimeoutError(timeoutMs));
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(timeoutMs));
    }, timeoutMs);
    fn(controller.signal).then(
      value => { clearTimeout(timer); resolve(value); },
      err => { clearTimeout(timer); reject(err); }
    );
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
```

- [ ] **Step 4 : vérifier** — `npx vitest run lib/deadline.test.ts` → PASS.

- [ ] **Step 5 : commit**

```bash
git add lib/deadline.ts lib/deadline.test.ts
git commit -m "feat: per-call timeout and global deadline helpers (#150)"
```

---

### Task 3 : éclater `lib/gemini.ts` sans changement de comportement

Refactor pur : les tests existants passent **sans modification d'assertion**, seuls les imports changent.

**Files :**
- Create : `lib/llm-card.ts`, `lib/llm-prompt.ts`
- Move : `lib/gemini.test.ts` → `lib/llm-card.test.ts` (describes `validateGeneratedCard`, `applyOverrides`, `RESPONSE_SCHEMA`, `creature_identity` U-142-20 à 23) et `lib/llm-prompt.test.ts` (tous les describes `buildPrompt*`)
- Modify : `lib/gemini.ts` (ne garde que la cascade `generateCard` + réexports)

**Interfaces :**
- Produces (`lib/llm-card.ts`) : `GeneratedCard`, `GenerateOptions`, `COMMENT_MAX_LENGTH`, `isValidDurationHours`, `applyOverrides`, `validateGeneratedCard`, `RESPONSE_SCHEMA` — signatures identiques à celles de `lib/gemini.ts` aujourd'hui.
- Produces (`lib/llm-prompt.ts`) : `buildPrompt(title, category, element, design, opts?)` — signature identique.

- [ ] **Step 1 : déplacer les tests** — `git mv lib/gemini.test.ts lib/llm-card.test.ts`, puis couper tous les `describe('buildPrompt…')` vers un nouveau `lib/llm-prompt.test.ts` (mêmes imports de fixtures en tête de fichier). Remplacer `from './gemini'` par `from './llm-card'` ou `from './llm-prompt'` selon le symbole.

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/llm-card.test.ts lib/llm-prompt.test.ts` → FAIL (modules absents).

- [ ] **Step 3 : déplacer le code** — copier tel quel de `lib/gemini.ts` :
  - vers `lib/llm-card.ts` : `GeneratedCard`, `GenerateOptions`, `COMMENT_MAX_LENGTH`, `isValidDurationHours`, `applyOverrides`, `isValidQuestSteps`, `isNonEmptyString`, `isStageTripletConsistent`, `validateGeneratedCard`, `RESPONSE_SCHEMA` (avec l'import `VALID_RARITIES, isValidRarity` depuis `@/lib/rarity`) ;
  - vers `lib/llm-prompt.ts` : `ELEMENT_LABELS_FR`, `FAMILY_LABELS_FR`, `REGISTER_LABELS_FR`, `buildPrompt` (import de `isValidRarity` depuis `@/lib/rarity`, de `isValidDurationHours` et `GenerateOptions` depuis `@/lib/llm-card`).
  - `lib/gemini.ts` importe ce dont `generateCard` a besoin et ajoute `export * from '@/lib/llm-card'; export { buildPrompt } from '@/lib/llm-prompt';` pour que `route.ts`, `card-creation.ts` et `actions.ts` compilent toujours.

- [ ] **Step 4 : vérifier** — `npx vitest run lib` → PASS, même nombre de tests qu'avant l'étape 1 (comparer avec `npx vitest run lib --reporter=dot` sur `main`).

- [ ] **Step 5 : commit**

```bash
git add lib
git commit -m "refactor: split LLM card contract and prompt out of gemini module (#150)"
```

---

### Task 4 : les 3 stades deviennent obligatoires

**Files :**
- Modify : `lib/llm-card.ts`, `lib/llm-prompt.ts`, `lib/llm-card.test.ts`, `lib/llm-prompt.test.ts`, `lib/card-creation.test.ts` (fixture), `lib/gemini.generate.test.ts` (fixture `VALID`)

**Interfaces :**
- Produces : `GeneratedCard['card']` porte `name_nv1`, `lore_nv1`, `image_prompt_nv1`, `name_nv2`, `lore_nv2`, `image_prompt_nv2` en `string` (non nullable) ; `STAGE_FIELDS` exporté depuis `lib/llm-card.ts`.

- [ ] **Step 1 : écrire les tests qui échouent** — dans `lib/llm-card.test.ts` :
  - **supprimer** U-38b (`name_nv1/name_nv2 null accepté`), U-142-23 et tout le describe « cohérence du triplet… (issue #92) » ;
  - ajouter, avec la fixture valide du fichier complétée des 6 champs :

```ts
import { STAGE_FIELDS } from './llm-card';

describe('3 stades obligatoires (#150)', () => {
  it('RESPONSE_SCHEMA requiert les 6 champs nv1/nv2', () => {
    expect(RESPONSE_SCHEMA.properties.card.required).toEqual(expect.arrayContaining([...STAGE_FIELDS]));
  });

  it.each(STAGE_FIELDS)('rejette une carte sans %s', field => {
    const card = { ...VALID_CARD, card: { ...VALID_CARD.card, [field]: undefined } };
    expect(validateGeneratedCard(card)).toBe(false);
  });

  it.each(STAGE_FIELDS)('rejette une carte où %s est une chaîne vide', field => {
    const card = { ...VALID_CARD, card: { ...VALID_CARD.card, [field]: '' } };
    expect(validateGeneratedCard(card)).toBe(false);
  });

  it('accepte une carte de 3 quêtes avec ses 3 stades', () => {
    expect(validateGeneratedCard({ ...VALID_CARD, quests: VALID_CARD.quests.slice(0, 3) })).toBe(true);
  });
});
```

  Dans `lib/llm-prompt.test.ts` : supprimer le test « demande d'omettre nv1/nv2 si < 4 quêtes » et le describe « seuil d'omission nv2 distinct de nv1 — issue #89 » ; ajouter :

```ts
describe('buildPrompt — 3 stades systématiques (#150)', () => {
  const prompt = buildPrompt('Étagère', 'Bricolage', 'EARTH', DESIGN);

  it('demande toujours les 3 stades, quel que soit le nombre de quêtes', () => {
    expect(prompt).toMatch(/TOUJOURS les 3 stades/);
  });

  it('ne mentionne plus aucune règle d’omission par palier', () => {
    expect(prompt).not.toMatch(/omets/i);
  });
});
```

  Mettre à jour la fixture `VALID` de `lib/gemini.generate.test.ts` et celle de `lib/card-creation.test.ts` avec les 6 champs (valeurs : `name_nv1: 'Titan II'`, `lore_nv1: 'Lore 2'`, `image_prompt_nv1: 'larger'`, `name_nv2: 'Titan III'`, `lore_nv2: 'Lore 3'`, `image_prompt_nv2: 'huge'`).

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/llm-card.test.ts lib/llm-prompt.test.ts` → FAIL sur les nouveaux tests.

- [ ] **Step 3 : implémenter**
  - `lib/llm-card.ts` :

```ts
// Depuis #150 (décision #149), toute carte reçoit ses 3 stades quel que soit
// son nombre de quêtes, pour que l'édition des quêtes (#158, RG-19) puisse
// débloquer un stade sans génération supplémentaire. Remplace la règle
// d'omission par palier de #89 et le contrôle de triplet de #92.
export const STAGE_FIELDS = [
  'name_nv1', 'lore_nv1', 'image_prompt_nv1',
  'name_nv2', 'lore_nv2', 'image_prompt_nv2',
] as const;
```

    `GeneratedCard['card']` devient `Omit<Card, 'id' | 'user_id' | 'status' | 'type' | (typeof STAGE_FIELDS)[number]> & { creature_identity: string } & Record<(typeof STAGE_FIELDS)[number], string>`.
    Dans `validateGeneratedCard`, remplacer les deux appels `isStageTripletConsistent` par `if (!STAGE_FIELDS.every(f => isNonEmptyString(card[f]))) return false;`, et supprimer `isStageTripletConsistent`.
    Dans `RESPONSE_SCHEMA.properties.card.required`, ajouter `...STAGE_FIELDS`. Typer l'objet avec `as const` n'est pas nécessaire ; garder la forme actuelle.
  - `lib/llm-prompt.ts` : remplacer le bloc « 3 noms monstrisés progressifs… Ces champs omis doivent être absents du JSON… » et la ligne « 3 lores narratifs correspondants (même règle d'omission…) » par :

```
- TOUJOURS les 3 stades (base, nv1, nv2), quel que soit le nombre de quêtes : 3 noms monstrisés progressifs (name_base, name_nv1, name_nv2) et 3 lores narratifs correspondants (lore_base, lore_nv1, lore_nv2). Aucun de ces champs ne peut être absent ou vide.
```

    et remplacer « Applique EXACTEMENT la même règle d'omission par palier que name_nv1/name_nv2 ci-dessus à image_prompt_nv1/image_prompt_nv2. » par « Les 3 image_prompt_* sont TOUJOURS fournis. ». Retirer l'import devenu inutile de `STAGE_UNLOCK_THRESHOLDS`.

- [ ] **Step 4 : vérifier** — `npx vitest run lib` → PASS.

- [ ] **Step 5 : commit**

```bash
git add lib
git commit -m "feat: always generate the three card stages (#150, #149)"
```

---

### Task 5 : adaptateurs fournisseurs Gemini et GLM

**Files :**
- Create : `lib/llm-providers.ts`, `lib/llm-providers.test.ts`

**Interfaces :**
- Consumes : rien de Task 2 (les timeouts sont posés par l'orchestrateur, Task 6).
- Produces :
  - `type LlmProvider = 'gemini' | 'glm'`
  - `type LlmModel = { provider: LlmProvider; id: string }`
  - `class LlmCallError extends Error { constructor(message: string, readonly switchNow: boolean) }`
  - `type ProviderCall = (modelId: string, prompt: string, schema: object, signal: AbortSignal) => Promise<string>` (renvoie le texte JSON brut)
  - `callGemini: ProviderCall`, `callGlm: ProviderCall`
  - `extractJson(text: string): unknown` (lève `LlmCallError(…, false)` si illisible)
  - `GLM_ENDPOINT = 'https://api.z.ai/api/paas/v4/chat/completions'`

- [ ] **Step 1 : écrire le test qui échoue** — `lib/llm-providers.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function () { return { models: { generateContent } }; }),
}));

import { callGemini, callGlm, extractJson, LlmCallError, GLM_ENDPOINT } from './llm-providers';

const fetchMock = vi.fn();
const SCHEMA = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const signal = new AbortController().signal;

function glmResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  process.env.GLM_API_KEY = 'test-key';
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GLM_API_KEY;
});

describe('extractJson', () => {
  it('parse un JSON brut', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('contenu entouré de balises markdown → JSON extrait', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('texte illisible → LlmCallError transitoire (retry)', () => {
    expect(() => extractJson('pas du json')).toThrow(LlmCallError);
    try { extractJson('pas du json'); } catch (e) { expect((e as LlmCallError).switchNow).toBe(false); }
  });
});

describe('callGemini', () => {
  it('transmet modèle, schéma et signal au SDK, renvoie le texte', async () => {
    generateContent.mockResolvedValue({ text: '{"name":"x"}' });
    await expect(callGemini('gemini-2.5-flash', 'p', SCHEMA, signal)).resolves.toBe('{"name":"x"}');
    expect(generateContent).toHaveBeenCalledWith({
      model: 'gemini-2.5-flash',
      contents: 'p',
      config: { responseMimeType: 'application/json', responseSchema: SCHEMA, abortSignal: signal },
    });
  });

  it.each([
    [Object.assign(new Error('quota'), { status: 429 }), true],
    [Object.assign(new Error('NOT_FOUND'), { status: 404 }), true],
    [new Error('503 UNAVAILABLE high demand'), true],
    [new Error('socket hang up'), false],
  ])('classe l’erreur SDK %s → switchNow=%s', async (err, switchNow) => {
    generateContent.mockRejectedValue(err);
    await expect(callGemini('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ name: 'LlmCallError', switchNow });
  });

  it('réponse vide → erreur transitoire', async () => {
    generateContent.mockResolvedValue({ text: '' });
    await expect(callGemini('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });
});

describe('callGlm', () => {
  it('POST json_object, thinking désactivé, schéma dans le prompt, clé en Bearer', async () => {
    fetchMock.mockResolvedValue(glmResponse(200, { choices: [{ message: { content: '{"name":"x"}' } }] }));
    await expect(callGlm('glm-4.5-flash', 'Génère', SCHEMA, signal)).resolves.toBe('{"name":"x"}');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(GLM_ENDPOINT);
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(init.signal).toBe(signal);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'glm-4.5-flash',
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
    });
    expect(body.messages[0].content).toContain('Génère');
    expect(body.messages[0].content).toContain(JSON.stringify(SCHEMA));
  });

  it.each([
    [429, { error: { code: '1305', message: 'overloaded' } }],
    [400, { error: { code: '1211', message: 'Unknown Model' } }],
    [401, { error: { code: '1000', message: 'Authentication Failed' } }],
    [500, { error: { code: '500', message: 'internal' } }],
  ])('HTTP %i → bascule immédiate, code z.ai dans le message', async (status, body) => {
    fetchMock.mockResolvedValue(glmResponse(status, body));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({
      switchNow: true,
      message: expect.stringContaining(body.error.code),
    });
  });

  it('GLM_API_KEY absente → bascule immédiate sans requête', async () => {
    delete process.env.GLM_API_KEY;
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('erreur réseau → transitoire', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });

  it('abort (timeout posé par l’orchestrateur) → propagé tel quel', async () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    fetchMock.mockRejectedValue(abortErr);
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toBe(abortErr);
  });

  it('contenu vide → transitoire', async () => {
    fetchMock.mockResolvedValue(glmResponse(200, { choices: [{ message: { content: '' } }] }));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/llm-providers.test.ts` → FAIL (module absent).

- [ ] **Step 3 : implémenter** — `lib/llm-providers.ts` :

```ts
// lib/llm-providers.ts
// Adaptateurs des fournisseurs LLM de la cascade (issue #150). Chaque
// adaptateur renvoie le texte JSON brut et traduit ses erreurs en
// LlmCallError, dont `switchNow` dit à l'orchestrateur (lib/llm.ts) s'il faut
// passer au modèle suivant sans retenter. Les timeouts sont posés par
// l'orchestrateur via le signal.
import { GoogleGenAI } from '@google/genai';

export type LlmProvider = 'gemini' | 'glm';
export type LlmModel = { provider: LlmProvider; id: string };
export type ProviderCall = (modelId: string, prompt: string, schema: object, signal: AbortSignal) => Promise<string>;

export class LlmCallError extends Error {
  constructor(message: string, readonly switchNow: boolean) {
    super(message);
    this.name = 'LlmCallError';
  }
}

// Mesures réelles du 2026-10-13 : GLM entoure parfois le JSON de ```json.
export function extractJson(text: string): unknown {
  const unfenced = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(unfenced);
  } catch {
    throw new LlmCallError(`JSON illisible : ${text.slice(0, 120)}`, false);
  }
}

// Quota épuisé (429), modèle absent (404) ou surchargé (503) : un autre modèle
// a sa propre capacité, inutile de retenter celui-ci.
function isGeminiSwitchError(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null;
  if (e?.status === 429 || e?.status === 404 || e?.status === 503) return true;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return /RESOURCE_EXHAUSTED|quota|\b429\b|NOT_FOUND|not found|\b404\b|\b503\b|UNAVAILABLE/i.test(msg);
}

function isAbort(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === 'AbortError';
}

export const callGemini: ProviderCall = async (modelId, prompt, schema, signal) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  let text: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: { responseMimeType: 'application/json', responseSchema: schema, abortSignal: signal },
    });
    text = response.text;
  } catch (err) {
    if (isAbort(err)) throw err;
    throw new LlmCallError(`Gemini ${modelId} : ${(err as Error).message}`, isGeminiSwitchError(err));
  }
  if (!text) throw new LlmCallError(`Gemini ${modelId} : réponse vide`, false);
  return text;
};

export const GLM_ENDPOINT = 'https://api.z.ai/api/paas/v4/chat/completions';

type GlmBody = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { code?: string; message?: string };
};

// z.ai n'accepte que `json_object` (pas `json_schema`) : le schéma passe dans
// le prompt et la conformité est vérifiée par validateGeneratedCard.
// Toute réponse HTTP non-2xx bascule : 1305 (surcharge, observée en 429 sur
// le tier gratuit), 1211 (modèle inconnu), 1000 (clé invalide), 5xx.
export const callGlm: ProviderCall = async (modelId, prompt, schema, signal) => {
  const key = process.env.GLM_API_KEY;
  if (!key) throw new LlmCallError('GLM non configuré (GLM_API_KEY absente)', true);
  const content =
    `${prompt}\n\nRéponds UNIQUEMENT avec un objet JSON conforme à ce JSON Schema ` +
    `(tous les champs "required" présents et non vides, aucun texte autour) :\n${JSON.stringify(schema)}`;
  let res: Response;
  try {
    res = await fetch(GLM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content }],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
      }),
      signal,
    });
  } catch (err) {
    if (isAbort(err)) throw err;
    throw new LlmCallError(`GLM ${modelId} : ${(err as Error).message}`, false);
  }
  const body = (await res.json().catch(() => null)) as GlmBody | null;
  if (!res.ok) {
    const code = body?.error?.code ?? '?';
    throw new LlmCallError(`GLM ${modelId} : HTTP ${res.status} code ${code} ${body?.error?.message ?? ''}`.trim(), true);
  }
  const text = body?.choices?.[0]?.message?.content;
  if (!text) throw new LlmCallError(`GLM ${modelId} : réponse vide`, false);
  return text;
};
```

- [ ] **Step 4 : vérifier** — `npx vitest run lib/llm-providers.test.ts` → PASS.

- [ ] **Step 5 : commit**

```bash
git add lib/llm-providers.ts lib/llm-providers.test.ts
git commit -m "feat: Gemini and GLM provider adapters for the LLM cascade (#150)"
```

---

### Task 6 : orchestrateur `lib/llm.ts`, suppression de `lib/gemini.ts`

**Files :**
- Create : `lib/llm.ts`
- Move : `lib/gemini.generate.test.ts` → `lib/llm.generate.test.ts` (réécrit, voir Step 1)
- Delete : `lib/gemini.ts`
- Modify : `lib/card-creation.ts`, `lib/card-creation.test.ts`, `lib/actions.ts:10`, `app/api/generate/route.ts`, `app/api/generate/route.test.ts`

**Interfaces :**
- Consumes : `createDeadline`, `withTimeout`, `TimeoutError`, `sleep` (Task 2) ; `LlmModel`, `LlmCallError`, `callGemini`, `callGlm`, `extractJson` (Task 5) ; `RESPONSE_SCHEMA`, `applyOverrides`, `validateGeneratedCard`, `GeneratedCard`, `GenerateOptions` (Tasks 3-4) ; `buildPrompt` (Task 3).
- Produces :
  - `DEFAULT_CASCADE: readonly LlmModel[]`, `SMOKE_TEST_MODEL: LlmModel`
  - `PROVIDER_TIMEOUT_MS: Record<LlmProvider, number>` (`{ gemini: 45_000, glm: 120_000 }`), `LLM_BUDGET_MS = 270_000`, `MIN_ATTEMPT_MS = 5_000`
  - `resolveCascade(): LlmModel[]`
  - `type GenerationRun = { models?: LlmModel[]; startedAt?: number }`
  - `runCascade<T>(prompt: string, schema: object, accept: (data: unknown) => T, run?: GenerationRun): Promise<T>` (exporté pour Task 7)
  - `generateCard(title: string, category: string, element: CardType, design: CreatureDesign, opts?: GenerateOptions, run?: GenerationRun): Promise<GeneratedCard>`
  - `createCardRecord(..., opts, run?: GenerationRun)` et `replaceCardContent(..., opts, run?: GenerationRun)` : le 7ᵉ paramètre `modelsOverride?: string[]` devient `run?: GenerationRun`.

- [ ] **Step 1 : écrire le test qui échoue** — `git mv lib/gemini.generate.test.ts lib/llm.generate.test.ts`, puis remplacer son contenu par :

```ts
// lib/llm.generate.test.ts
// Cascade LLM (issue #150) : ordre, bascule, retry, timeouts, échéance.
// Les adaptateurs fournisseurs sont moqués : on teste l'orchestration seule.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const callGemini = vi.fn();
const callGlm = vi.fn();
vi.mock('./llm-providers', async importOriginal => ({
  ...(await importOriginal<typeof import('./llm-providers')>()),
  callGemini: (...a: unknown[]) => callGemini(...a),
  callGlm: (...a: unknown[]) => callGlm(...a),
}));

import { generateCard, resolveCascade, DEFAULT_CASCADE, SMOKE_TEST_MODEL } from './llm';
import { LlmCallError } from './llm-providers';
import { resolveCreatureDesign } from '@/lib/creature-design';

const DESIGN = resolveCreatureDesign({ title: 't', element: 'FIRE' });
const VALID = {
  card: {
    rarity: 'SSR', hp: 40, name_base: 'Titan', lore_base: 'Lore',
    name_nv1: 'Titan II', lore_nv1: 'Lore 2', image_prompt_nv1: 'larger',
    name_nv2: 'Titan III', lore_nv2: 'Lore 3', image_prompt_nv2: 'huge',
    attack_1_name: 'Frappe', attack_1_dmg: 20,
    creature_identity: 'stocky ember-scaled creature', image_prompt_base: 'small',
  },
  quests: Array.from({ length: 3 }, (_, i) => ({ sequence_order: i + 1, title: `Q${i + 1}`, instruction_details: 'D' })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};
const ok = () => JSON.stringify(VALID);
const switchErr = () => new LlmCallError('quota', true);
const transientErr = () => new LlmCallError('réseau', false);
const never = () => new Promise<never>(() => {});
const modelsCalled = () => [...callGemini.mock.calls, ...callGlm.mock.calls].map(c => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(0);
  process.env.GLM_API_KEY = 'k';
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ['GEMINI_MODEL', 'GEMINI_MODELS', 'GLM_MODEL', 'GLM_API_KEY']) delete process.env[k];
});

describe('resolveCascade', () => {
  it('cascade par défaut : 4 Gemini non dépréciés puis 2 GLM gratuits', () => {
    expect(resolveCascade().map(m => `${m.provider}:${m.id}`)).toEqual([
      'gemini:gemini-3.6-flash', 'gemini:gemini-3.5-flash-lite', 'gemini:gemini-2.5-flash',
      'gemini:gemini-2.5-flash-lite', 'glm:glm-4.7-flash', 'glm:glm-4.5-flash',
    ]);
    expect(resolveCascade()).toEqual(DEFAULT_CASCADE);
  });

  it('aucun modèle déprécié, smoke compris', () => {
    const deprecated = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview'];
    expect(DEFAULT_CASCADE.map(m => m.id)).not.toEqual(expect.arrayContaining([expect.toBeOneOf(deprecated)]));
    expect(SMOKE_TEST_MODEL).toEqual({ provider: 'gemini', id: 'gemini-3.5-flash-lite' });
  });

  it('sans GLM_API_KEY → maillons GLM retirés', () => {
    delete process.env.GLM_API_KEY;
    expect(resolveCascade().every(m => m.provider === 'gemini')).toBe(true);
  });

  it('GEMINI_MODEL force un Gemini unique', () => {
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    expect(resolveCascade()).toEqual([{ provider: 'gemini', id: 'gemini-2.5-flash' }]);
  });

  it('GLM_MODEL force un GLM unique', () => {
    process.env.GLM_MODEL = 'glm-4.5-flash';
    expect(resolveCascade()).toEqual([{ provider: 'glm', id: 'glm-4.5-flash' }]);
  });

  it('GEMINI_MODELS remplace la partie Gemini, GLM conservé en queue', () => {
    process.env.GEMINI_MODELS = 'a, b';
    expect(resolveCascade().map(m => m.id)).toEqual(['a', 'b', 'glm-4.7-flash', 'glm-4.5-flash']);
  });
});

describe('generateCard — cascade', () => {
  it('premier modèle valide → une seule requête', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toMatchObject({ card: { rarity: 'SSR' } });
    expect(modelsCalled()).toEqual(['gemini-3.6-flash']);
  });

  it('bascule immédiate sur les 4 Gemini, GLM 4.7 répond', async () => {
    callGemini.mockRejectedValue(switchErr());
    callGlm.mockResolvedValueOnce(ok());
    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toBeDefined();
    expect(modelsCalled()).toEqual([
      'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'glm-4.7-flash',
    ]);
  });

  it('tous les modèles en bascule immédiate → rejet sans attendre l’échéance', async () => {
    callGemini.mockRejectedValue(switchErr());
    callGlm.mockRejectedValue(switchErr());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    const assertion = expect(p).rejects.toThrow('quota');
    await vi.advanceTimersByTimeAsync(0);
    await assertion;
    expect(Date.now()).toBe(0);
  });

  it('erreur transitoire → 1 retry après 2 s sur le même modèle', async () => {
    callGemini.mockRejectedValueOnce(transientErr()).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash']);
  });

  it('validation échouée → traitée comme transitoire (retry puis modèle suivant)', async () => {
    const invalid = JSON.stringify({ ...VALID, materials: [] });
    callGemini.mockResolvedValueOnce(invalid).mockResolvedValueOnce(invalid).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('timeout Gemini à 45 s → bascule sans retry', async () => {
    callGemini.mockImplementationOnce(never).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(45_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('timeout GLM à 120 s (et non 45 s)', async () => {
    process.env.GLM_MODEL = 'glm-4.5-flash';
    callGlm.mockImplementationOnce((_m: string, _p: string, _s: object, signal: AbortSignal) =>
      new Promise((resolve, reject) => {
        setTimeout(() => resolve(ok()), 100_000);
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      })
    );
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(100_000);
    await expect(p).resolves.toBeDefined();
  });

  it('l’appel reçoit le temps restant quand il est inférieur au timeout', async () => {
    callGemini.mockImplementation(never);
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { startedAt: -240_000 });
    const assertion = expect(p).rejects.toThrow();
    // Il reste 30 s sur 270 s : le 1er appel est coupé à 30 s, plus aucun ensuite.
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
    expect(callGemini).toHaveBeenCalledTimes(1);
  });

  it('échéance quasi épuisée (< 5 s) → aucun appel, erreur explicite', async () => {
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { startedAt: -266_000 });
    await expect(p).rejects.toThrow(/échéance/i);
    expect(modelsCalled()).toEqual([]);
  });

  it('run.models (smoke) remplace la cascade', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await generateCard('t', 'c', 'FIRE', DESIGN, undefined, { models: [SMOKE_TEST_MODEL] });
    expect(modelsCalled()).toEqual(['gemini-3.5-flash-lite']);
  });

  it('overrides appliqués AVANT validation (RG-04a/RG-05)', async () => {
    callGemini.mockResolvedValueOnce(JSON.stringify({ ...VALID, card: { ...VALID.card, hp: 0 } }));
    const card = await generateCard('t', 'c', 'FIRE', DESIGN, { rarity: 'LR', durationHours: 2 });
    expect(card.card).toMatchObject({ rarity: 'LR', hp: 20 });
  });

  it('ne demande jamais le type au LLM (RG-04c)', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await generateCard('t', 'c', 'FIRE', DESIGN);
    const [, , schema] = callGemini.mock.calls[0];
    const cardProps = (schema as { properties: { card: { properties: Record<string, unknown> } } }).properties.card.properties;
    expect(cardProps).not.toHaveProperty('type');
  });
});
```

  `expect.toBeOneOf` n'existe qu'à partir de Vitest 3.2 ; si l'assertion ne compile pas, la remplacer par `for (const id of deprecated) expect(DEFAULT_CASCADE.map(m => m.id)).not.toContain(id);`.

  Dans `lib/card-creation.test.ts` : remplacer `vi.mock('@/lib/gemini', …)` par `vi.mock('@/lib/llm', …)` (même forme), l'import `generateCard` par `from '@/lib/llm'`, et le test « modelsOverride transmis à generateCard » par « run transmis à generateCard » qui passe `{ models: [{ provider: 'gemini', id: 'x' }], startedAt: 123 }` et vérifie le 6ᵉ argument reçu par `generateCard`.
  Dans `app/api/generate/route.test.ts` : `import { SMOKE_TEST_MODEL } from '@/lib/llm';` ; le test smoke vérifie que `createCardRecord` reçoit `expect.objectContaining({ models: [SMOKE_TEST_MODEL] })` en 7ᵉ argument, et un test sans header vérifie `expect.objectContaining({ startedAt: expect.any(Number) })` sans `models`.

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/llm.generate.test.ts` → FAIL (module `./llm` absent).

- [ ] **Step 3 : implémenter** — `lib/llm.ts` :

```ts
// lib/llm.ts
// Cascade LLM de génération de carte (ADR-04, issue #150). Gemini d'abord
// (free tier, sortie structurée native), GLM gratuit de z.ai en dernier
// secours. Chaque appel est borné (45 s Gemini, 120 s GLM : mesures réelles
// 36 à 71 s sur GLM), et toute la cascade tient dans une échéance de 270 s
// depuis le début de la requête, sous la limite de 300 s de Vercel.
import { createDeadline, withTimeout, TimeoutError, sleep } from '@/lib/deadline';
import {
  callGemini, callGlm, extractJson, LlmCallError,
  type LlmModel, type LlmProvider, type ProviderCall,
} from '@/lib/llm-providers';
import {
  RESPONSE_SCHEMA, applyOverrides, validateGeneratedCard,
  type GeneratedCard, type GenerateOptions,
} from '@/lib/llm-card';
import { buildPrompt } from '@/lib/llm-prompt';
import type { CardRarity, CardType } from '@/types';
import type { CreatureDesign } from '@/lib/creature-design';

// Retirés le 2026-10-13 (page « deprecations » Google du 2026-10-12) :
// gemini-3.5-flash (redirigé vers 3.6), gemini-3.1-flash-lite-preview (arrêt
// 25 mai 2026), gemini-3.1-flash-lite (arrêt au plus tôt 7 mai 2027).
// Écarté : gemini-3.8-flash, 114 s à plus de 200 s pour un prompt d'une ligne
// (mesuré le 2026-10-13) — forçable via GEMINI_MODELS.
const GEMINI_DEFAULT = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
// Modèles gratuits de l'endpoint général z.ai (jamais le Coding Plan, réservé
// aux outils de code officiels). 4.7 est souvent saturé (code 1305, réponse
// en moins d'une seconde) : la bascule vers 4.5 ne coûte presque rien.
const GLM_DEFAULT = ['glm-4.7-flash', 'glm-4.5-flash'];

const gemini = (id: string): LlmModel => ({ provider: 'gemini', id });
const glm = (id: string): LlmModel => ({ provider: 'glm', id });

export const DEFAULT_CASCADE: readonly LlmModel[] = [...GEMINI_DEFAULT.map(gemini), ...GLM_DEFAULT.map(glm)];

// Smoke prod (issue #58) : modèle isolé, pour ne pas consommer le quota du
// premier maillon à chaque déploiement.
export const SMOKE_TEST_MODEL: LlmModel = gemini('gemini-3.5-flash-lite');

export const PROVIDER_TIMEOUT_MS: Record<LlmProvider, number> = { gemini: 45_000, glm: 120_000 };
export const LLM_BUDGET_MS = 270_000;
export const MIN_ATTEMPT_MS = 5_000;
const RETRY_DELAY_MS = 2_000;

const CALLS: Record<LlmProvider, ProviderCall> = { gemini: callGemini, glm: callGlm };

export type GenerationRun = { models?: LlmModel[]; startedAt?: number };

// GLM_MODEL > GEMINI_MODEL > (GEMINI_MODELS ou Gemini par défaut) + GLM par défaut.
export function resolveCascade(): LlmModel[] {
  const singleGlm = process.env.GLM_MODEL?.trim();
  if (singleGlm) return [glm(singleGlm)];
  const singleGemini = process.env.GEMINI_MODEL?.trim();
  if (singleGemini) return [gemini(singleGemini)];
  const list = process.env.GEMINI_MODELS?.split(',').map(s => s.trim()).filter(Boolean);
  const geminiPart = (list && list.length > 0 ? list : GEMINI_DEFAULT).map(gemini);
  if (!process.env.GLM_API_KEY) {
    console.warn('[llm] GLM_API_KEY absente — dernier secours GLM désactivé');
    return geminiPart;
  }
  return [...geminiPart, ...GLM_DEFAULT.map(glm)];
}

function isSwitchError(err: unknown): boolean {
  return err instanceof TimeoutError || (err instanceof LlmCallError && err.switchNow);
}

export async function runCascade<T>(
  prompt: string,
  schema: object,
  accept: (data: unknown) => T,
  run: GenerationRun = {}
): Promise<T> {
  const models = run.models && run.models.length > 0 ? run.models : resolveCascade();
  const deadline = createDeadline(run.startedAt ?? Date.now(), LLM_BUDGET_MS);

  const attempt = async (model: LlmModel): Promise<T> => {
    const timeoutMs = Math.min(PROVIDER_TIMEOUT_MS[model.provider], deadline.remainingMs());
    const text = await withTimeout(signal => CALLS[model.provider](model.id, prompt, schema, signal), timeoutMs);
    return accept(extractJson(text));
  };

  let lastError: unknown;
  for (const model of models) {
    if (deadline.remainingMs() < MIN_ATTEMPT_MS) break;
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      if (isSwitchError(err)) {
        console.warn(`[llm] ${model.provider}:${model.id} indisponible (${(err as Error).message}) — modèle suivant`);
        continue;
      }
    }
    if (deadline.remainingMs() < RETRY_DELAY_MS + MIN_ATTEMPT_MS) break;
    await sleep(RETRY_DELAY_MS);
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      console.warn(`[llm] ${model.provider}:${model.id} en échec après retry (${(err as Error).message}) — modèle suivant`);
    }
  }
  throw lastError ?? new Error('Génération échouée : échéance atteinte avant tout appel');
}

export async function generateCard(
  title: string,
  category: string,
  element: CardType,
  design: CreatureDesign,
  opts?: GenerateOptions,
  run?: GenerationRun
): Promise<GeneratedCard> {
  return runCascade(buildPrompt(title, category, element, design, opts), RESPONSE_SCHEMA, data => {
    // Forçage utilisateur AVANT validation (issue #20) : une rareté/HP imposés
    // garantissent une carte conforme même si le LLM a dérivé.
    if (data && typeof data === 'object' && 'card' in data) {
      const d = data as { card: { rarity: CardRarity; hp: number } };
      d.card = applyOverrides(d.card, opts);
    }
    if (!validateGeneratedCard(data)) throw new LlmCallError('Réponse invalide (validation)', false);
    return data;
  }, run);
}
```

  Puis :
  - `git rm lib/gemini.ts`.
  - `lib/card-creation.ts` : `import { generateCard, type GenerationRun } from '@/lib/llm';` et `import type { GenerateOptions } from '@/lib/llm-card';` ; remplacer le paramètre `modelsOverride?: string[]` par `run?: GenerationRun` dans `prepareGeneration`, `createCardRecord` et `replaceCardContent`, et le transmettre à `generateCard(title, category, element, design, opts, run)`.
  - `lib/actions.ts:10` : `import type { GenerateOptions } from '@/lib/llm-card';`. `regenerateCard` passe `{ startedAt: Date.now() }` en dernier argument de `replaceCardContent` (capturé en première ligne de l'action).
  - `app/api/generate/route.ts` : capturer `const startedAt = Date.now();` en **première ligne** de `POST` ; importer `isValidDurationHours, COMMENT_MAX_LENGTH, type GenerateOptions` depuis `@/lib/llm-card`, `isValidRarity` depuis `@/lib/rarity`, `SMOKE_TEST_MODEL` depuis `@/lib/llm` ; appeler `createCardRecord(..., opts, isSmokeTest ? { models: [SMOKE_TEST_MODEL], startedAt } : { startedAt })`. Remplacer dans les commentaires « Gemini » par « LLM » là où il désigne la génération en général.

- [ ] **Step 4 : vérifier** — `npx vitest run lib app` → PASS ; `npx tsc --noEmit` → uniquement les 3 erreurs connues.

- [ ] **Step 5 : commit**

```bash
git add -A lib app
git commit -m "feat: LLM cascade without deprecated Gemini models, GLM fallback, timeouts and deadline (#150)"
```

---

### Task 7 : génération d'un stade isolé (pour #158, RG-20)

**Files :**
- Modify : `lib/llm-card.ts`, `lib/llm-prompt.ts`, `lib/llm.ts`
- Test : `lib/llm-card.test.ts`, `lib/llm-prompt.test.ts`, `lib/llm.generate.test.ts`

**Interfaces :**
- Consumes : `runCascade`, `GenerationRun` (Task 6).
- Produces :
  - `type GeneratedStage = { name: string; lore: string; image_prompt: string }`
  - `STAGE_RESPONSE_SCHEMA`, `validateGeneratedStage(data: unknown): data is GeneratedStage` (`lib/llm-card.ts`)
  - `type StageRequest = { stage: 'nv1' | 'nv2'; title: string; category: string; element: CardType; design: CreatureDesign; creatureIdentity: string; previous: { name: string; lore: string } }`
  - `buildStagePrompt(req: StageRequest): string` (`lib/llm-prompt.ts`)
  - `generateStage(req: StageRequest, run?: GenerationRun): Promise<GeneratedStage>` (`lib/llm.ts`). Le `image_prompt` renvoyé n'est **pas** fusionné : l'appelant (#158) applique `fuseCreatureIdentity(creatureIdentity, image_prompt)` comme `createCardRecord`.

- [ ] **Step 1 : écrire les tests qui échouent**

  `lib/llm-card.test.ts` :

```ts
describe('validateGeneratedStage (#150, RG-20)', () => {
  const ok = { name: 'Titan II', lore: 'Il grandit.', image_prompt: 'larger, glowing tail' };
  it('accepte un stade complet', () => expect(validateGeneratedStage(ok)).toBe(true));
  it.each(['name', 'lore', 'image_prompt'])('rejette un stade sans %s', f =>
    expect(validateGeneratedStage({ ...ok, [f]: '' })).toBe(false));
  it('le schéma requiert les 3 champs', () =>
    expect(STAGE_RESPONSE_SCHEMA.required).toEqual(['name', 'lore', 'image_prompt']));
});
```

  `lib/llm-prompt.test.ts` :

```ts
describe('buildStagePrompt (#150, RG-20)', () => {
  const req = {
    stage: 'nv2' as const, title: 'Étagère', category: 'Bricolage', element: 'EARTH' as const,
    design: DESIGN, creatureIdentity: 'stocky oak-bark badger with a moss crest',
    previous: { name: 'Écorchêne', lore: 'Un blaireau d’écorce.' },
  };
  const prompt = buildStagePrompt(req);
  it('cite l’identité de la créature et le stade précédent', () => {
    expect(prompt).toContain(req.creatureIdentity);
    expect(prompt).toContain('Écorchêne');
  });
  it('vise le bon stade et impose le français hors image_prompt', () => {
    expect(prompt).toMatch(/Niveau 2/);
    expect(prompt).toMatch(/FRANÇAIS/);
  });
  it('interdit de répéter l’identité dans image_prompt', () => {
    expect(prompt).toMatch(/Ne répète pas l'identité/);
  });
});
```

  `lib/llm.generate.test.ts` :

```ts
import { generateStage } from './llm';

describe('generateStage', () => {
  const req = {
    stage: 'nv1' as const, title: 't', category: 'c', element: 'FIRE' as const, design: DESIGN,
    creatureIdentity: 'ember lizard', previous: { name: 'Braise', lore: 'Petit.' },
  };
  it('parcourt la même cascade et renvoie le stade validé', async () => {
    callGemini.mockRejectedValueOnce(switchErr()).mockResolvedValueOnce(
      JSON.stringify({ name: 'Brasier', lore: 'Plus grand.', image_prompt: 'bigger flames' })
    );
    await expect(generateStage(req)).resolves.toEqual({ name: 'Brasier', lore: 'Plus grand.', image_prompt: 'bigger flames' });
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });
  it('stade incomplet → retry puis modèle suivant', async () => {
    callGemini.mockResolvedValue(JSON.stringify({ name: 'x', lore: '', image_prompt: 'y' }));
    callGlm.mockResolvedValue(JSON.stringify({ name: 'x', lore: 'ok', image_prompt: 'y' }));
    const p = generateStage(req);
    await vi.advanceTimersByTimeAsync(4 * 2_000);
    await expect(p).resolves.toMatchObject({ lore: 'ok' });
  });
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/llm-card.test.ts lib/llm-prompt.test.ts lib/llm.generate.test.ts` → FAIL.

- [ ] **Step 3 : implémenter**

  `lib/llm-card.ts` :

```ts
// Stade isolé (RG-20) : pour les anciennes cartes générées sans nv1/nv2,
// #158 génère un stade à la demande en réutilisant creature_identity.
export type GeneratedStage = { name: string; lore: string; image_prompt: string };

export const STAGE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: { name: { type: 'string' }, lore: { type: 'string' }, image_prompt: { type: 'string' } },
  required: ['name', 'lore', 'image_prompt'],
};

export function validateGeneratedStage(data: unknown): data is GeneratedStage {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return isNonEmptyString(d.name) && isNonEmptyString(d.lore) && isNonEmptyString(d.image_prompt);
}
```

  `lib/llm-prompt.ts` (réutilise les libellés du module) :

```ts
export type StageRequest = {
  stage: 'nv1' | 'nv2';
  title: string;
  category: string;
  element: CardType;
  design: CreatureDesign;
  creatureIdentity: string;
  previous: { name: string; lore: string };
};

const STAGE_LABELS_FR = { nv1: 'Niveau 1', nv2: 'Niveau 2' } as const;

export function buildStagePrompt(req: StageRequest): string {
  return `Tu complètes une fiche monstre d'un jeu de cartes à collectionner inspiré de Pokémon TCG Pocket.
Le projet de l'utilisateur est : "${req.title}" dans la catégorie "${req.category}".
La créature est de type **${ELEMENT_LABELS_FR[req.element]}**, famille **${FAMILY_LABELS_FR[req.design.family]}**, traitement **${REGISTER_LABELS_FR[req.design.register]}**.
Son identité invariante (en anglais) : "${req.creatureIdentity}".
Stade précédent : nom "${req.previous.name}", lore "${req.previous.lore}".

Génère UNIQUEMENT le stade ${STAGE_LABELS_FR[req.stage]} (évolution du stade précédent) :
- name : nom monstrisé, CRÉATIF et SPÉCIFIQUE au projet, en FRANÇAIS
- lore : lore narratif en FRANÇAIS qui prolonge celui du stade précédent
- image_prompt : UNE phrase courte EN ANGLAIS décrivant ce que ce stade AJOUTE à l'identité (taille, posture, ornements, intensité). Ne répète pas l'identité, ni la palette, ni le style de rendu, ni le cadrage : le code s'en charge.`;
}
```

  `lib/llm.ts` :

```ts
import { STAGE_RESPONSE_SCHEMA, validateGeneratedStage, type GeneratedStage } from '@/lib/llm-card';
import { buildStagePrompt, type StageRequest } from '@/lib/llm-prompt';

export async function generateStage(req: StageRequest, run?: GenerationRun): Promise<GeneratedStage> {
  return runCascade(buildStagePrompt(req), STAGE_RESPONSE_SCHEMA, data => {
    if (!validateGeneratedStage(data)) throw new LlmCallError('Stade invalide (validation)', false);
    return data;
  }, run);
}
```

- [ ] **Step 4 : vérifier** — `npx vitest run lib` → PASS.

- [ ] **Step 5 : commit**

```bash
git add lib
git commit -m "feat: single-stage generation reusable by quest editing (#150, RG-20)"
```

---

### Task 8 : le mode mock renvoie toujours les 3 stades

**Files :**
- Modify : `scripts/dev-mock/mock-cards.json` (fixture SR), `lib/mock-generate.test.ts`

- [ ] **Step 1 : écrire le test qui échoue** — dans `lib/mock-generate.test.ts` :

```ts
import mockCards from '@/scripts/dev-mock/mock-cards.json';
import { STAGE_FIELDS } from '@/lib/llm-card';

describe('fixtures mock — 3 stades systématiques (#150)', () => {
  it.each(mockCards.map(f => [f.card.rarity, f] as const))('la fixture %s porte ses 3 stades', (_r, fixture) => {
    for (const field of STAGE_FIELDS) {
      expect(typeof (fixture.card as Record<string, unknown>)[field]).toBe('string');
      expect(((fixture.card as Record<string, unknown>)[field] as string).length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/mock-generate.test.ts` → FAIL sur la fixture `SR`.

- [ ] **Step 3 : implémenter** — dans la fixture `SR` de `mock-cards.json`, remplir `name_nv1`, `lore_nv1`, `image_prompt_nv1`, `name_nv2`, `lore_nv2`, `image_prompt_nv2` en Lorem Ipsum comme les autres fixtures (prompts en anglais), et `image_url_nv1` / `image_url_nv2` = `/brand/atrium_logo-primary.svg` comme `image_url_base`.

- [ ] **Step 4 : vérifier** — `npx vitest run lib/mock-generate.test.ts` → PASS.

- [ ] **Step 5 : commit**

```bash
git add scripts/dev-mock/mock-cards.json lib/mock-generate.test.ts
git commit -m "test: mock fixtures always carry the three stages (#150)"
```

---

### Task 9 : cascade images révisée, timeouts, échéance, retrait de Hugging Face

**Files :**
- Modify : `lib/image-gen.ts`, `lib/image-gen.test.ts`, `lib/image-storage.ts`, `lib/image-storage.test.ts`, `lib/card-creation.ts` (`scheduleCardImages`), `lib/actions.ts` (`regenerateCardImage`)

**Interfaces :**
- Consumes : `createDeadline`, `withTimeout`, `TimeoutError`, `sleep` (Task 2) ; `GenerationRun['startedAt']` (Task 6).
- Produces :
  - `type ImageProviderName = 'cloudflare-klein' | 'pollinations-klein' | 'pollinations-flux' | 'cloudflare-schnell'`
  - `DEFAULT_IMAGE_PROVIDERS: readonly ImageProviderName[]`, `IMAGE_CALL_TIMEOUT_MS = 45_000`, `IMAGE_BUDGET_MS = 290_000`
  - `generateCardImage(prompt: string, ctx: StyleContext, run?: { startedAt?: number }): Promise<ImageGenResult>`
  - `generateAndStoreCardImages(supabase, cardId, prompts, design, run?: { startedAt?: number })`

- [ ] **Step 1 : écrire les tests qui échouent** — dans `lib/image-gen.test.ts` :
  - **supprimer** tout test qui cite Hugging Face (« Hugging Face 503 model loading… », et les assertions « HF jamais appelé ») et le describe « Pollinations, clé optionnelle » ;
  - dans `beforeEach`, définir `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` et `POLLINATION_API_KEY`, et les supprimer en `afterEach` ;
  - adapter les tests de bascule existants aux nouveaux noms (Cloudflare 429 → **Pollinations klein**, plus HF) ;
  - ajouter :

```ts
const urlOf = (i: number) => String(fetchMock.mock.calls[i]?.[0]);
const CTX: StyleContext = { stage: 'base', register: 'mignon', family: 'animal-reel' };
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
```

  Dans `lib/image-storage.test.ts`, ajouter un test qui vérifie que `generateAndStoreCardImages(..., { startedAt: 42 })` transmet `{ startedAt: 42 }` en 3ᵉ argument à `generateCardImage` (module `./image-gen` déjà moqué dans ce fichier ; sinon le moquer avec `vi.mock`).

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run lib/image-gen.test.ts lib/image-storage.test.ts` → FAIL.

- [ ] **Step 3 : implémenter** dans `lib/image-gen.ts` :
  - remplacer l'en-tête de fichier : la référence à `lib/gemini.ts` devient `lib/llm.ts`, la liste des fournisseurs devient la nouvelle cascade ;
  - supprimer `callHuggingFace` ; dans le commentaire de `STYLE_BASE`, remplacer la mention du plafond T5 de `FLUX.1-schnell` chez Hugging Face par : « FLUX.1-schnell (Pollinations `flux`, CF `flux-1-schnell`) plafonne T5 à 256 tokens et tronque la FIN du prompt » (la contrainte d'ordre reste vraie) ;
  - chaque fournisseur reçoit `(prompt: string, signal: AbortSignal)` et passe `signal` à `fetch` ;
  - nouveaux fournisseurs :

```ts
export type ImageProviderName = 'cloudflare-klein' | 'pollinations-klein' | 'pollinations-flux' | 'cloudflare-schnell';
// Mesures réelles 2026-10-13 : CF klein 14 à 26 s (~104 neurons/image, 10k/jour),
// Pollinations klein 5,5 à 6 s (0,005 pollen), Pollinations flux 5 à 8 s
// (0,002 pollen), CF schnell 1,3 s (~58 neurons, sortie carrée recadrée par
// normalizeToCardArt). Hugging Face retiré : FLUX.1-schnell en 410, seul
// modèle restant (sd3-medium) en 402 faute de crédits gratuits.
export const DEFAULT_IMAGE_PROVIDERS: readonly ImageProviderName[] = [
  'cloudflare-klein', 'pollinations-klein', 'pollinations-flux', 'cloudflare-schnell',
];
export const IMAGE_CALL_TIMEOUT_MS = 45_000;
// Les images tournent dans after(), dans le même budget de 300 s que la
// requête : l'échéance part du début de la requête, pas du début des images.
export const IMAGE_BUDGET_MS = 290_000;
const MIN_ATTEMPT_MS = 5_000;
const RETRY_DELAY_MS = 2_000;

function resolveProviders(): readonly ImageProviderName[] {
  const single = process.env.IMAGE_PROVIDER?.trim();
  return single && (DEFAULT_IMAGE_PROVIDERS as readonly string[]).includes(single)
    ? [single as ImageProviderName]
    : DEFAULT_IMAGE_PROVIDERS;
}
```

    `callCloudflareKlein(prompt, signal)` = l'actuel `callCloudflare` (multipart, URL `flux-2-klein-4b`) avec `signal`. `callCloudflareSchnell(prompt, signal)` = même gestion d'erreurs et de réponse (`result.image` base64, `image/jpeg`) mais body `JSON.stringify({ prompt: prompt.slice(0, 2048), steps: 4 })` avec `Content-Type: application/json`, URL `@cf/black-forest-labs/flux-1-schnell`. Factoriser l'interprétation de la réponse Cloudflare (`parseCloudflare(res)`) entre les deux. `callPollinations(model: 'klein' | 'flux')` renvoie une fonction `(prompt, signal)` : sans `POLLINATION_API_KEY` → `{ ok: false, switchNow: true, message: 'Pollinations non configuré (POLLINATION_API_KEY absente)' }` sans fetch ; sinon même requête qu'aujourd'hui avec `model=${model}` et le header `Authorization` systématique.
  - `generateCardImage(prompt, ctx, run = {})` :

```ts
export async function generateCardImage(
  prompt: string,
  ctx: StyleContext,
  run: { startedAt?: number } = {}
): Promise<ImageGenResult> {
  if (isDisabled()) return { ok: false, error: "Génération d'images désactivée (IMAGE_GEN_DISABLE)" };

  const styledPrompt = `${prompt}${buildStyleSuffix(ctx)}`;
  const deadline = createDeadline(run.startedAt ?? Date.now(), IMAGE_BUDGET_MS);
  let lastMessage = 'Aucun fournisseur disponible';

  const attempt = async (name: ImageProviderName): Promise<ProviderOutcome> => {
    const timeoutMs = Math.min(IMAGE_CALL_TIMEOUT_MS, deadline.remainingMs());
    try {
      return await withTimeout(signal => PROVIDER_FN[name](styledPrompt, signal), timeoutMs);
    } catch (err) {
      if (err instanceof TimeoutError) return { ok: false, switchNow: true, message: `${name}: ${err.message}` };
      return { ok: false, switchNow: false, message: `${name}: ${(err as Error).message}` };
    }
  };

  for (const name of resolveProviders()) {
    if (deadline.remainingMs() < MIN_ATTEMPT_MS) break;
    const first = await attempt(name);
    if (first.ok) return normalizeToCardArt(first);
    lastMessage = first.message;
    if (first.switchNow) {
      console.warn(`[image-gen] ${name} indisponible (${first.message}) — fournisseur suivant`);
      continue;
    }
    if (deadline.remainingMs() < RETRY_DELAY_MS + MIN_ATTEMPT_MS) break;
    await sleep(RETRY_DELAY_MS);
    const second = await attempt(name);
    if (second.ok) return normalizeToCardArt(second);
    lastMessage = second.message;
    console.warn(`[image-gen] ${name} indisponible après retry (${second.message}) — fournisseur suivant`);
  }
  return { ok: false, error: lastMessage };
}
```

  - `lib/image-storage.ts` : `generateAndStoreCardImages(..., design, run?: { startedAt?: number })` transmet `run` à `generateCardImage`.
  - `lib/card-creation.ts` : `scheduleCardImages(supabase, cardId, fusedPrompts, design, run?.startedAt)` passe `{ startedAt }` à `generateAndStoreCardImages` ; `createCardRecord` et `replaceCardContent` transmettent `run?.startedAt`.
  - `lib/actions.ts` (`regenerateCardImage`) : `const startedAt = Date.now();` en première ligne, passé à `generateCardImage(prompt, ctx, { startedAt })`.

- [ ] **Step 4 : vérifier** — `npx vitest run lib` → PASS ; `npx tsc --noEmit` → uniquement les 3 erreurs connues.

- [ ] **Step 5 : commit**

```bash
git add lib
git commit -m "feat: image cascade without dead providers, per-call timeout and request deadline (#150)"
```

---

### Task 10 : checks live, scripts, CI, `.env.example`

**Files :**
- Move : `lib/gemini.live.test.ts` → `lib/llm-gemini.live.test.ts`
- Create : `lib/llm-glm.live.test.ts`
- Modify : `lib/image-gen.live.test.ts`, `package.json`, `.env.example`, `.github/workflows/ci.yml`

- [ ] **Step 1 : écrire le check GLM** — `lib/llm-glm.live.test.ts` :

```ts
// lib/llm-glm.live.test.ts
// Check du VRAI appel GLM (z.ai, endpoint général, modèle gratuit) — les
// autres tests moquent fetch. Auto-skip sans GLM_API_KEY (CI, dev sans clé).
//   npm run check:glm                     (lit .env.local, cascade GLM complète)
//   GLM_MODEL=glm-4.7-flash npm run check:glm
import { describe, it, expect } from 'vitest';
import { generateCard } from './llm';
import { validateGeneratedCard } from './llm-card';
import { resolveCreatureDesign } from '@/lib/creature-design';

const RUN = !!process.env.GLM_API_KEY;

describe.skipIf(!RUN)('generateCard — appel GLM réel (check pré-déploiement)', () => {
  it('génère une carte valide avec ses 3 stades', async () => {
    const ids = process.env.GLM_MODEL ? [process.env.GLM_MODEL] : ['glm-4.7-flash', 'glm-4.5-flash'];
    console.log(`[check:glm] modèle(s) : ${ids.join(' → ')}`);
    const design = resolveCreatureDesign({ title: 'Étagère murale en chêne', element: 'EARTH' });
    const card = await generateCard('Étagère murale en chêne', 'Bricolage', 'EARTH', design, undefined, {
      models: ids.map(id => ({ provider: 'glm' as const, id })),
    });
    expect(validateGeneratedCard(card)).toBe(true);
    expect(card.card.name_nv2.length).toBeGreaterThan(0);
  }, 280_000);
});
```

- [ ] **Step 2 : adapter les autres checks**
  - `git mv lib/gemini.live.test.ts lib/llm-gemini.live.test.ts` ; imports `./llm` et `./llm-card` ; forcer la partie Gemini (`models: resolveCascade().filter(m => m.provider === 'gemini')`) ; libellé « cascade Gemini par défaut (gemini-3.6-flash en tête) » ; timeout 280 000.
  - `lib/image-gen.live.test.ts` : `RUN = !!process.env.CLOUDFLARE_API_TOKEN || !!process.env.POLLINATION_API_KEY` ; retirer toute mention de Hugging Face ; exemples `IMAGE_PROVIDER=pollinations-klein npm run check:image-gen` ; libellé « cascade par défaut (Cloudflare klein en tête) ».

- [ ] **Step 3 : scripts et config**
  - `package.json` : les checks lisent `.env.local` eux-mêmes, pour ne jamais coller une clé dans le terminal (Node ≥ 20.6 ; `--env-file` échoue si le fichier manque, voulu : ces scripts ne tournent jamais en CI) :

```json
"check:gemini": "node --env-file=.env.local node_modules/vitest/vitest.mjs run lib/llm-gemini.live.test.ts",
"check:glm": "node --env-file=.env.local node_modules/vitest/vitest.mjs run lib/llm-glm.live.test.ts",
"check:image-gen": "node --env-file=.env.local node_modules/vitest/vitest.mjs run lib/image-gen.live.test.ts",
```

  - `.env.example` : remplacer le bloc des modèles Gemini par la nouvelle cascade (4 modèles), ajouter `GLM_API_KEY=` (commentaire : « z.ai, endpoint général, modèles gratuits glm-4.7-flash puis glm-4.5-flash en dernier secours ; jamais une clé de Coding Plan ») et `GLM_MODEL=` (force un GLM unique) ; supprimer `HUGGINGFACE_API_TOKEN` ; marquer `POLLINATION_API_KEY` comme **requise** (« sans clé, Pollinations répond 401 depuis 2026 ») ; documenter les valeurs d'`IMAGE_PROVIDER` (`cloudflare-klein`, `pollinations-klein`, `pollinations-flux`, `cloudflare-schnell`).
  - `.github/workflows/ci.yml`, job `e2e` : ajouter `GLM_API_KEY: ${{ secrets.GLM_API_KEY }}` sous `GEMINI_API_KEY`, et remplacer « (Cloudflare/HF/Pollinations) » par « (Cloudflare/Pollinations) » dans le commentaire d'`IMAGE_GEN_DISABLE`.

- [ ] **Step 4 : vérifier**
  - `npm run test:run` → PASS (les 3 checks live s'auto-skippent : vitest ne lit pas `.env.local`).
  - `npm run check:glm` → PASS (vrai appel, jusqu'à ~4 min si 4.7 est saturé).
  - `npm run check:gemini` → PASS.
  - `npm run check:image-gen` → PASS.
  - `npm run lint && npm run build` → OK.

- [ ] **Step 5 : commit**

```bash
git add -A lib package.json .env.example .github/workflows/ci.yml
git commit -m "chore: live checks for GLM, Gemini and image cascades read .env.local (#150)"
```

---

### Task 11 : documentation

**Files :**
- Modify : `ADR.md` (ADR-04, ADR-05 secrets e2e, ADR-08), `CLAUDE.md`, `lib/CLAUDE.md`, `app/api/generate/CLAUDE.md`, `components/card/CLAUDE.md` (référence `lib/gemini.ts`), `README.md`, `SPECS_FONCTIONNELLES.md`

- [ ] **Step 1 : ADR.md**
  - ADR-04 : décision « **Cascade Gemini (free tier) + GLM gratuit z.ai en dernier secours** » ; ajouter une note datée 2026-10-13 avec la cascade, les timeouts (45 s / 120 s / 270 s), les modèles retirés et la raison, l'écart de `gemini-3.8-flash`, le Coding Plan exclu (politique d'usage), `json_object` + schéma dans le prompt côté GLM. Conserver l'historique existant (cascade #26) en le marquant « historique ».
  - ADR-05 : ajouter `GLM_API_KEY` aux secrets e2e.
  - ADR-08 : nouvelle cascade images, retrait de Hugging Face (410 puis 402), Pollinations à clé obligatoire, timeouts 45 s / échéance 290 s.

- [ ] **Step 2 : CLAUDE.md racine** — section Secrets : ajouter `GLM_API_KEY` ; ligne cascade images : `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `POLLINATION_API_KEY` **requises**, retirer `HUGGINGFACE_API_TOKEN`, valeurs d'`IMAGE_PROVIDER`.

- [ ] **Step 3 : lib/CLAUDE.md**
  - Remplacer les entrées « Retry LLM : 1 seul retry… », « Gemini JSON mode… », « Modèle Gemini = cascade multi-modèles… » par une seule entrée « **Cascade LLM = Gemini puis GLM, bornée (issue #150)** » : ordre, `resolveCascade` (priorités `GLM_MODEL` > `GEMINI_MODEL` > `GEMINI_MODELS`), timeouts et échéance, règles de bascule/retry, `json_object` + `extractJson` (balises ```json), Coding Plan interdit, `check:glm`/`check:gemini` lisant `.env.local`.
  - Remplacer les entrées #89 (omission par palier) et #92 (triplet) par « **3 stades toujours générés (issue #150)** » : `STAGE_FIELDS` requis dans `RESPONSE_SCHEMA` et `validateGeneratedCard`, `generateStage` pour #158 (l'appelant fusionne `creature_identity`), et note sur le stock ancien (RG-20).
  - Mettre à jour la ligne d'en-tête (« prompt Gemini » → « prompts LLM »).

- [ ] **Step 4 : app/api/generate/CLAUDE.md** — remplacer « Gemini » par « LLM » là où il désigne la génération ; entrée smoke : `SMOKE_TEST_MODEL = gemini-3.5-flash-lite` (objet `LlmModel`, passé via `run.models`) ; entrée cascade images : nouvelle cascade, HF retiré, Pollinations à clé obligatoire, `startedAt` capturé en première ligne de `POST` et transmis aux images (échéance 290 s) ; retirer le paragraphe « Hugging Face est actuellement cassé… ».

- [ ] **Step 5 : README.md** — stack « Gemini Flash + GLM (z.ai) en secours » ; table des variables (`GLM_API_KEY`, `POLLINATION_API_KEY` requise, sans `HUGGINGFACE_API_TOKEN`) ; scripts `check:gemini`, `check:glm`, `check:image-gen` (lisent `.env.local`).

- [ ] **Step 6 : SPECS_FONCTIONNELLES.md** — ligne 278 : remplacer « aujourd'hui optionnels selon le nombre de quêtes ; **obligatoires après #150** » par « **obligatoires** (3 stades toujours générés depuis #150) ».

- [ ] **Step 7 : vérifier** — `grep -rn "lib/gemini\|HUGGINGFACE\|Hugging Face\|gemini-3.1-flash-lite\|gemini-3.5-flash'" --include=*.md --include=*.ts --include=*.tsx --include=*.yml --include=*.example . | grep -v node_modules | grep -v "docs/superpowers\|RELEASE_NOTES\|PLAN_DE_CADRAGE\|.superpowers"` → seules restent les mentions historiques assumées (ADR « historique », commentaires « retiré le 2026-10-13 »).

- [ ] **Step 8 : commit**

```bash
git add ADR.md CLAUDE.md lib/CLAUDE.md app/api/generate/CLAUDE.md components/card/CLAUDE.md README.md SPECS_FONCTIONNELLES.md
git commit -m "docs: LLM and image cascades after #150"
```

---

### Task 12 : vérification finale et PR

- [ ] **Step 1 :** `npm run test:run && npm run lint && npm run build` → tout vert ; `npx tsc --noEmit` → uniquement les 3 erreurs connues.
- [ ] **Step 2 :** `npm run check:glm`, `npm run check:gemini`, `npm run check:image-gen` → verts (vrais appels).
- [ ] **Step 3 :** dev local en mode mock (`GENERATE_MOCK_MODE=true npm run dev:pwa`) : créer une carte SR depuis l'Atelier, vérifier en base que `name_nv1`/`name_nv2`/`image_prompt_nv1`/`image_prompt_nv2` sont remplis.
- [ ] **Step 4 :** donner à l'utilisateur les commandes de secrets **sans valeur** (il les exécute lui-même) :
  - `gh secret set GLM_API_KEY` (saisie interactive)
  - Vercel (dashboard ou CLI, prod + preview) : ajouter `GLM_API_KEY`, vérifier `POLLINATION_API_KEY`, supprimer `HUGGINGFACE_API_TOKEN` ; `gh secret delete HUGGINGFACE_API_TOKEN` s'il existe.
- [ ] **Step 5 :** `git push -u origin feat/llm-image-cascades` puis `gh pr create` (titre `feat: LLM and image cascades — deprecated models out, GLM fallback, timeouts, three stages (#150)`, corps : résumé, mesures, checklist des critères d'acceptation de #150, `Closes #150`, mention de la tâche #163 livrée), terminé par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- [ ] **Step 6 :** attendre la CI verte, puis **attendre le go de l'utilisateur avant tout merge**. Après merge : déplacer #150 en « Terminé » sur le Kanban, cocher la tâche raretés dans #163, vérifier le smoke prod post-déploiement.
