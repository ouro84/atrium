# Découpage IA d'une quête — logique, Server Actions et menu partagé (RG-24, issue #162, PR a/2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer tout le côté serveur du découpage IA (proposition LLM sans écriture, enregistrement groupé gardé) et transformer le menu « ⋯ » Dodojo en coquille de menu partagée, **sans aucun changement visible** pour l'utilisateur.

**Architecture:** `lib/quest-split.ts` (pur, importable côté client) porte l'éligibilité, le contexte et le prompt, la validation stricte de la sortie LLM (2 à 5 libellés) et celle de la liste relue (1 à 15). `generateQuestSplit` (`lib/llm.ts`) réutilise `runCascade` avec une échéance dédiée de 90 s. La garde `guardSplittableQuest` (`lib/quest-guards.ts`) relit l'éligibilité en base ; elle sert à `proposeQuestSplit` (`lib/quest-split-actions.ts`, aucune écriture) et à `splitQuest` (`lib/quest-edit-actions.ts`, insert groupé + RG-07 + RG-22). Côté UI, `QuestActionsMenu` (coquille « ⋯ » générique, navigation clavier) et `useDodojoSend` (logique d'envoi extraite) remplacent l'intérieur de `DodojoSendMenu`, dont l'API et les tests restent identiques.

**Tech Stack:** Next.js 16 App Router (Server Actions), React 19, TypeScript strict, Supabase (RLS), Vitest + Testing Library, cascade LLM Gemini → GLM (`lib/llm.ts`).

**Spec:** `docs/features/decoupage-ia.md` (fait foi, RG-24) · `SPECS_FONCTIONNELLES.md` RG-07, RG-19, RG-22, RG-24, RG-26 · issue #162. Base existante : cascade `runCascade` (#150), gardes et actions d'édition (#158), `touchCardActivity` (#160), `DodojoSendMenu` et son verrou `sendingQuests` (#151).

**Décisions prises avant le plan (validées par l'utilisateur le 2026-10-15) :**
- **Échéance LLM du découpage : 90 s** (`SPLIT_BUDGET_MS`), cascade complète conservée (GLM en dernier secours, coupé par l'échéance). La génération de carte garde 270 s.
- **« Pas de relance automatique »** = l'interface ne relance pas seule ; le retry et la bascule internes de `runCascade` restent actifs.
- **Enregistrement groupé** par une nouvelle Server Action `splitQuest(questId, cardId, labels)` dans `lib/quest-edit-actions.ts`, jamais N appels à `addQuestStep` (non atomique, et la condition « sans sous-étape » tomberait au premier insert).
- **Sortie LLM stricte** : 2 à 5 libellés, chacun non vide et ≤ 120 caractères après nettoyage (espaces, numérotation ou puce en tête), sans doublon (casse et espaces ignorés). Sinon la réponse est invalide, ce qui déclenche le retry/bascule de la cascade.
- **Liste relue** : 1 à 15 libellés (plafond défensif côté serveur, la fiche ne fixe que le minimum), validés par `validateStepLabel`. Les doublons y sont permis (choix de l'utilisateur).
- **Ineligibilité** (carte hors `HAND`, quête cochée, quête qui a déjà des sous-étapes) → « Cette quête ne peut plus être découpée. » ; quête d'une autre carte ou absente → « Quête introuvable ».
- **La proposition n'est pas une activité RG-22** (aucune écriture) ; l'enregistrement l'est (`touchCardActivity`).
- **Pas d'e2e LLM** (l'e2e CI tourne sur un build de prod avec une vraie clé Gemini) : tests unitaires et de composants, recette manuelle sur la preview en PR b.
- **PR b** (plan séparé) : entrée « Découper avec l'IA », prévisualisation éditable inline, avertissement Dodojo, verrou partagé, docs RG-24 « implémentée ». Cette PR a n'ajoute **aucune** entrée de menu.

## Global Constraints

- Branche `feat/decoupage-ia-162a` depuis `main` à jour ; jamais de commit sur `main`.
- Commits `type: description courte` (`feat:`, `refactor:`, `test:`, `docs:`), terminés par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any` ; un cast `as` sur une ligne Supabase est accepté (convention `lib/CLAUDE.md`).
- Textes exacts de la fiche : `Découpage impossible pour le moment — réessaie.` et `Cette quête ne peut plus être découpée.` (tiret cadratin U+2014 dans le premier).
- Autres textes ajoutés : `Garde au moins une sous-étape.`, `15 sous-étapes maximum`.
- `lib/quest-split.ts` reste **pur** : aucun import serveur (`next/*`, Supabase, `node:*`, `lib/llm*`).
- Aucune fonction utilitaire exportée d'un module `'use server'` : seules `proposeQuestSplit` et `splitQuest` sont exportées (plus des types).
- Jamais de `try/catch` vide : toute erreur capturée est loggée (`console.error('[nomFonction] …')`).
- **Aucun appel LLM réel** : ne jamais lancer `npm run check:gemini` ni `npm run check:glm` (quota).
- Aucune migration, aucune variable d'environnement nouvelle.
- `DodojoSendMenu.test.tsx` : les tests existants ne sont **pas modifiés** et restent verts (un test peut être ajouté).
- Commandes de vérification : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`.

## Review Focus

- **Libellés numérotés ou à puces** (« 1. Poncer », « - Poncer ») renvoyés par le LLM malgré la consigne : l'utilisateur attend « Poncer » → nettoyage en tête dans `validateSplitResponse` (test Task 1).
- **Doublons qui ne diffèrent que par la casse ou les espaces** (« Poncer le mur » / « poncer  le mur ») : réponse invalide, pas deux sous-étapes identiques proposées (test Task 1).
- **Quête cochée ou découpée entre la proposition et « Valider »** (autre onglet, synchro Dodojo) : `splitQuest` refuse avec « Cette quête ne peut plus être découpée. », aucun insert (test Task 3).
- **Cascade lente** (Gemini en timeout) : l'utilisateur n'attend jamais plus de 90 s ; au bout de deux timeouts Gemini, plus aucun appel, GLM compris (test Task 2).
- **Anciennes cartes** sans `category`, sans `origin_title`, ou quête sans détail (`instruction_details` vide ou `null`) : prompt sans ligne vide ni `"null"`, repli sur `name_base` (tests Task 1 et Task 3).

---

### Task 1: Module pur `lib/quest-split.ts`

**Files:**
- Create: `lib/quest-split.ts`
- Test: `lib/quest-split.test.ts`

**Interfaces:**
- Consumes: `STEP_LABEL_MAX` (= 120), `validateStepLabel(raw: unknown): { value: string } | { error: string }`, `EDIT_MESSAGES` depuis `@/lib/quest-edit`.
- Produces:
  - `SPLIT_MIN_STEPS = 2`, `SPLIT_MAX_STEPS = 5`, `SPLIT_SAVE_MAX_STEPS = 15`
  - `SPLIT_MESSAGES = { failed, ineligible, minSteps, maxSteps }` (`as const`)
  - `type SplitEligibilityInput = { cardStatus: string; isCompleted: boolean; stepCount: number }`
  - `isSplitEligible(input: SplitEligibilityInput): boolean`
  - `type SplitCardSource = { origin_title?: string | null; name_base: string; category?: string | null }`
  - `type SplitQuestSource = { id: string; title: string; instruction_details?: string | null }`
  - `type SplitContext = { projectTitle: string; category: string | null; questTitle: string; questDetails: string; otherQuestTitles: string[] }`
  - `splitContextFrom(card: SplitCardSource, quest: SplitQuestSource, allQuests: ReadonlyArray<{ id: string; title: string }>): SplitContext`
  - `buildSplitPrompt(ctx: SplitContext): string`
  - `SPLIT_RESPONSE_SCHEMA` (objet JSON Schema)
  - `validateSplitResponse(data: unknown): string[] | null`
  - `validateSplitSteps(raw: unknown): { steps: string[] } | { error: string }`

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/decoupage-ia-162a
```

- [ ] **Step 2: Écrire les tests (échouent : module absent)**

Créer `lib/quest-split.test.ts` :

```ts
// lib/quest-split.test.ts
// RG-24 (issue #162) : éligibilité, contexte et prompt, validation stricte de
// la sortie LLM (2 à 5) et de la liste relue avant enregistrement (1 à 15).
import { describe, it, expect } from 'vitest';
import {
  SPLIT_MESSAGES,
  SPLIT_RESPONSE_SCHEMA,
  buildSplitPrompt,
  isSplitEligible,
  splitContextFrom,
  validateSplitResponse,
  validateSplitSteps,
  type SplitContext,
} from '@/lib/quest-split';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

const CTX: SplitContext = {
  projectTitle: 'Refaire la salle de bain',
  category: 'Bricolage',
  questTitle: 'Poser le carrelage',
  questDetails: 'Carrelage mural 30x60',
  otherQuestTitles: ['Démonter la baignoire', 'Faire les joints'],
};

describe('isSplitEligible', () => {
  it('carte HAND, quête non cochée, sans sous-étape → éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: false, stepCount: 0 })).toBe(true);
  });
  it.each(['DECK', 'ARCHIVED'])('carte %s → non éligible', cardStatus => {
    expect(isSplitEligible({ cardStatus, isCompleted: false, stepCount: 0 })).toBe(false);
  });
  it('quête cochée → non éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: true, stepCount: 0 })).toBe(false);
  });
  it('quête qui a déjà des sous-étapes → non éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: false, stepCount: 1 })).toBe(false);
  });
});

describe('splitContextFrom', () => {
  const quests = [
    { id: 'q1', title: 'Démonter la baignoire' },
    { id: 'q2', title: 'Poser le carrelage' },
    { id: 'q3', title: 'Faire les joints' },
  ];
  it('titre du projet = origin_title, autres quêtes sans la quête découpée', () => {
    const ctx = splitContextFrom(
      { origin_title: ' Refaire la salle de bain ', name_base: 'Titan', category: 'Bricolage' },
      { id: 'q2', title: 'Poser le carrelage', instruction_details: ' Carrelage mural 30x60 ' },
      quests
    );
    expect(ctx).toEqual(CTX);
  });
  it('anciennes cartes : origin_title absent ou vide → name_base ; catégorie absente → null ; détail null → vide', () => {
    for (const origin_title of [null, undefined, '  ']) {
      const ctx = splitContextFrom(
        { origin_title, name_base: 'Titan', category: null },
        { id: 'q2', title: 'Poser le carrelage', instruction_details: null },
        quests
      );
      expect(ctx.projectTitle).toBe('Titan');
      expect(ctx.category).toBeNull();
      expect(ctx.questDetails).toBe('');
    }
  });
});

describe('buildSplitPrompt', () => {
  it('contient projet, catégorie, quête, détail, autres quêtes et les bornes 2–5', () => {
    const prompt = buildSplitPrompt(CTX);
    expect(prompt).toContain('"Refaire la salle de bain"');
    expect(prompt).toContain('"Bricolage"');
    expect(prompt).toContain('"Poser le carrelage"');
    expect(prompt).toContain('Carrelage mural 30x60');
    expect(prompt).toContain('- Démonter la baignoire');
    expect(prompt).toContain('- Faire les joints');
    expect(prompt).toContain('entre 2 et 5 sous-étapes');
    expect(prompt).toContain('infinitif');
    expect(prompt).toContain('120 caractères');
  });
  it('ni rareté ni lore dans le prompt', () => {
    const prompt = buildSplitPrompt(CTX).toLowerCase();
    expect(prompt).not.toContain('rareté');
    expect(prompt).not.toContain('lore');
  });
  it('sans catégorie, sans détail, sans autre quête → aucune ligne vide de contexte, jamais "null"', () => {
    const prompt = buildSplitPrompt({ ...CTX, category: null, questDetails: '', otherQuestTitles: [] });
    expect(prompt).not.toContain('null');
    expect(prompt).not.toContain('catégorie');
    expect(prompt).not.toContain('Détail');
    expect(prompt).not.toContain('Autres étapes');
  });
});

describe('SPLIT_RESPONSE_SCHEMA', () => {
  it('objet { steps: string[] } requis', () => {
    expect(SPLIT_RESPONSE_SCHEMA).toEqual({
      type: 'object',
      properties: { steps: { type: 'array', items: { type: 'string' } } },
      required: ['steps'],
    });
  });
});

describe('validateSplitResponse — bornes et format stricts', () => {
  const steps = (n: number) => Array.from({ length: n }, (_, i) => `Étape ${i + 1}`);
  it.each([2, 3, 5])('%i libellés → acceptés', n => {
    expect(validateSplitResponse({ steps: steps(n) })).toEqual(steps(n));
  });
  it.each([0, 1, 6])('%i libellés → rejet', n => {
    expect(validateSplitResponse({ steps: steps(n) })).toBeNull();
  });
  it('hors format → rejet', () => {
    for (const data of [null, 'texte', 42, {}, { steps: 'a' }, { steps: ['Poncer', 3] }, { etapes: steps(3) }]) {
      expect(validateSplitResponse(data)).toBeNull();
    }
  });
  it('libellé vide, blanc ou > 120 caractères → rejet ; 120 → accepté', () => {
    expect(validateSplitResponse({ steps: ['Poncer', '   '] })).toBeNull();
    expect(validateSplitResponse({ steps: ['Poncer', 'a'.repeat(121)] })).toBeNull();
    expect(validateSplitResponse({ steps: ['Poncer', 'a'.repeat(120)] })).toEqual(['Poncer', 'a'.repeat(120)]);
  });
  it('espaces, numérotation et puces en tête retirés', () => {
    expect(validateSplitResponse({ steps: ['  1. Poncer le mur ', '2) Appliquer le primaire', '- Poser la colle', '• Poser les carreaux'] }))
      .toEqual(['Poncer le mur', 'Appliquer le primaire', 'Poser la colle', 'Poser les carreaux']);
  });
  it('libellé réduit à une numérotation → rejet', () => {
    expect(validateSplitResponse({ steps: ['Poncer', '3.'] })).toBeNull();
  });
  it('doublons (casse et espaces ignorés) → rejet', () => {
    expect(validateSplitResponse({ steps: ['Poncer le mur', 'poncer  le MUR'] })).toBeNull();
  });
});

describe('validateSplitSteps — liste relue avant enregistrement', () => {
  it('1 à 15 libellés, nettoyés', () => {
    expect(validateSplitSteps(['  Poncer '])).toEqual({ steps: ['Poncer'] });
    const fifteen = Array.from({ length: 15 }, (_, i) => `É${i}`);
    expect(validateSplitSteps(fifteen)).toEqual({ steps: fifteen });
  });
  it('liste vide ou pas un tableau → « Garde au moins une sous-étape. »', () => {
    expect(validateSplitSteps([])).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(validateSplitSteps('Poncer')).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(SPLIT_MESSAGES.minSteps).toBe('Garde au moins une sous-étape.');
  });
  it('16 libellés → « 15 sous-étapes maximum »', () => {
    expect(validateSplitSteps(Array.from({ length: 16 }, (_, i) => `É${i}`))).toEqual({ error: SPLIT_MESSAGES.maxSteps });
    expect(SPLIT_MESSAGES.maxSteps).toBe('15 sous-étapes maximum');
  });
  it('libellé vide ou trop long → message de validation RG-19', () => {
    expect(validateSplitSteps(['Poncer', ' '])).toEqual({ error: EDIT_MESSAGES.labelRequired });
    expect(validateSplitSteps(['a'.repeat(121)])).toEqual({ error: EDIT_MESSAGES.labelTooLong });
  });
  it('doublons permis (choix de l’utilisateur)', () => {
    expect(validateSplitSteps(['Poncer', 'Poncer'])).toEqual({ steps: ['Poncer', 'Poncer'] });
  });
});

describe('SPLIT_MESSAGES — textes de la fiche', () => {
  it('textes exacts', () => {
    expect(SPLIT_MESSAGES.failed).toBe('Découpage impossible pour le moment — réessaie.');
    expect(SPLIT_MESSAGES.ineligible).toBe('Cette quête ne peut plus être découpée.');
  });
});
```

- [ ] **Step 3: Lancer les tests, vérifier l'échec**

Run: `npx vitest run lib/quest-split.test.ts`
Expected: FAIL (`Failed to resolve import "@/lib/quest-split"`).

- [ ] **Step 4: Implémenter `lib/quest-split.ts`**

```ts
// lib/quest-split.ts
// Découpage IA d'une quête (RG-24, issue #162). Module PUR, importable côté
// client : éligibilité, contexte et prompt, validation stricte de la sortie
// LLM (2 à 5 libellés) et de la liste relue par l'utilisateur avant
// enregistrement. Les appels LLM vivent dans lib/llm.ts, les écritures dans
// lib/quest-edit-actions.ts (splitQuest).
import { STEP_LABEL_MAX, validateStepLabel } from '@/lib/quest-edit';

export const SPLIT_MIN_STEPS = 2;
export const SPLIT_MAX_STEPS = 5;
// La fiche n'impose qu'un minimum à la liste relue ; plafond défensif côté
// serveur (Server Action appelable directement).
export const SPLIT_SAVE_MAX_STEPS = 15;

export const SPLIT_MESSAGES = {
  failed: 'Découpage impossible pour le moment — réessaie.',
  ineligible: 'Cette quête ne peut plus être découpée.',
  minSteps: 'Garde au moins une sous-étape.',
  maxSteps: '15 sous-étapes maximum',
} as const;

export type SplitEligibilityInput = { cardStatus: string; isCompleted: boolean; stepCount: number };

// Vérifiée côté serveur à la proposition comme à l'enregistrement
// (guardSplittableQuest) ; côté client, elle ne fait qu'afficher l'entrée.
export function isSplitEligible({ cardStatus, isCompleted, stepCount }: SplitEligibilityInput): boolean {
  return cardStatus === 'HAND' && !isCompleted && stepCount === 0;
}

export type SplitCardSource = { origin_title?: string | null; name_base: string; category?: string | null };
export type SplitQuestSource = { id: string; title: string; instruction_details?: string | null };

export type SplitContext = {
  projectTitle: string;
  category: string | null;
  questTitle: string;
  questDetails: string;
  otherQuestTitles: string[];
};

// Contexte de la fiche : titre du projet (origin_title, repli name_base pour
// les cartes d'avant #133), catégorie, titre et détail de la quête, titres des
// autres quêtes. Ni rareté ni lore.
export function splitContextFrom(
  card: SplitCardSource,
  quest: SplitQuestSource,
  allQuests: ReadonlyArray<{ id: string; title: string }>
): SplitContext {
  return {
    projectTitle: card.origin_title?.trim() || card.name_base,
    category: card.category?.trim() || null,
    questTitle: quest.title,
    questDetails: (quest.instruction_details ?? '').trim(),
    otherQuestTitles: allQuests.filter(q => q.id !== quest.id).map(q => q.title),
  };
}

export function buildSplitPrompt(ctx: SplitContext): string {
  const lines = [
    "Tu aides à découper une étape d'un projet personnel en sous-étapes concrètes.",
    `Projet : "${ctx.projectTitle}"${ctx.category ? ` (catégorie "${ctx.category}")` : ''}.`,
    `Étape à découper : "${ctx.questTitle}".`,
  ];
  if (ctx.questDetails) lines.push(`Détail de l'étape : "${ctx.questDetails}".`);
  if (ctx.otherQuestTitles.length > 0) {
    lines.push('Autres étapes du projet, déjà prévues (ne les reprends pas) :', ...ctx.otherQuestTitles.map(t => `- ${t}`));
  }
  lines.push(
    '',
    `Propose entre ${SPLIT_MIN_STEPS} et ${SPLIT_MAX_STEPS} sous-étapes, dans l'ordre de réalisation :`,
    "- chacune commence par un verbe à l'infinitif et décrit une action concrète, faisable d'une traite ;",
    `- ${STEP_LABEL_MAX} caractères maximum chacune, en FRANÇAIS, sans numérotation ;`,
    '- aucun doublon entre elles ni avec les autres étapes.',
    'Réponds avec un objet JSON { "steps": [ ... ] }.'
  );
  return lines.join('\n');
}

// Bornes 2–5 volontairement absentes du schéma (le SDK Gemini type minItems en
// chaîne) : elles sont dans le prompt et vérifiées par validateSplitResponse.
export const SPLIT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: { steps: { type: 'array', items: { type: 'string' } } },
  required: ['steps'],
};

// Numérotation (« 1. », « 2) ») ou puce (« - », « • », « * ») en tête.
const LEADING_MARKER = /^(?:\d+[.)]|[-•*])\s*/;

function normalizeForDuplicates(label: string): string {
  return label.toLocaleLowerCase('fr').replace(/\s+/g, ' ');
}

// Sortie LLM stricte : hors format → null, la cascade retente puis bascule.
export function validateSplitResponse(data: unknown): string[] | null {
  if (!data || typeof data !== 'object') return null;
  const steps = (data as { steps?: unknown }).steps;
  if (!Array.isArray(steps) || steps.length < SPLIT_MIN_STEPS || steps.length > SPLIT_MAX_STEPS) return null;
  const labels: string[] = [];
  for (const raw of steps) {
    if (typeof raw !== 'string') return null;
    const v = validateStepLabel(raw.trim().replace(LEADING_MARKER, ''));
    if ('error' in v) return null;
    labels.push(v.value);
  }
  return new Set(labels.map(normalizeForDuplicates)).size === labels.length ? labels : null;
}

// Liste relue par l'utilisateur (prévisualisation éditable) : 1 à 15
// libellés, mêmes règles que l'édition RG-19. Les doublons sont permis.
export function validateSplitSteps(raw: unknown): { steps: string[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: SPLIT_MESSAGES.minSteps };
  if (raw.length > SPLIT_SAVE_MAX_STEPS) return { error: SPLIT_MESSAGES.maxSteps };
  const steps: string[] = [];
  for (const item of raw) {
    const v = validateStepLabel(item);
    if ('error' in v) return { error: v.error };
    steps.push(v.value);
  }
  return { steps };
}
```

- [ ] **Step 5: Lancer les tests, vérifier le succès**

Run: `npx vitest run lib/quest-split.test.ts`
Expected: PASS (tous).

- [ ] **Step 6: Commit**

```bash
git add lib/quest-split.ts lib/quest-split.test.ts
git commit -m "feat: add pure quest split logic (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `generateQuestSplit` dans la cascade LLM, échéance de 90 s

**Files:**
- Modify: `lib/llm.ts` (type `GenerationRun` ligne 53, `runCascade` ligne 81, ajout en fin de fichier)
- Test: `lib/llm.split.test.ts` (nouveau)

**Interfaces:**
- Consumes (Task 1): `SplitContext`, `buildSplitPrompt(ctx): string`, `SPLIT_RESPONSE_SCHEMA`, `validateSplitResponse(data): string[] | null`.
- Produces:
  - `type GenerationRun = { models?: LlmModel[]; startedAt?: number; budgetMs?: number }`
  - `SPLIT_BUDGET_MS = 90_000`
  - `generateQuestSplit(ctx: SplitContext, run?: GenerationRun): Promise<string[]>` — rejette (erreur de la cascade) si aucun modèle ne rend une sortie valide dans l'échéance.

- [ ] **Step 1: Écrire les tests (échouent)**

Créer `lib/llm.split.test.ts` :

```ts
// lib/llm.split.test.ts
// Découpage IA (RG-24, issue #162) : prompt et schéma transmis, validation
// stricte traitée comme transitoire, échéance de 90 s (et non 270 s).
// Les adaptateurs fournisseurs sont moqués : aucun appel réel.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const callGemini = vi.fn();
const callGlm = vi.fn();
vi.mock('./llm-providers', async importOriginal => ({
  ...(await importOriginal<typeof import('./llm-providers')>()),
  callGemini: (...a: unknown[]) => callGemini(...a),
  callGlm: (...a: unknown[]) => callGlm(...a),
}));

import { generateQuestSplit, SPLIT_BUDGET_MS } from './llm';
import { SPLIT_RESPONSE_SCHEMA, type SplitContext } from './quest-split';

const CTX: SplitContext = {
  projectTitle: 'Refaire la salle de bain',
  category: 'Bricolage',
  questTitle: 'Poser le carrelage',
  questDetails: '',
  otherQuestTitles: [],
};
const ok = (steps: string[] = ['Poncer le mur', 'Poser la colle']) => JSON.stringify({ steps });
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

describe('generateQuestSplit', () => {
  it('renvoie les libellés validés ; prompt du découpage et schéma { steps } transmis', async () => {
    callGemini.mockResolvedValueOnce(ok(['1. Poncer le mur', 'Poser la colle']));
    await expect(generateQuestSplit(CTX)).resolves.toEqual(['Poncer le mur', 'Poser la colle']);
    const [, prompt, schema] = callGemini.mock.calls[0];
    expect(prompt).toContain('"Poser le carrelage"');
    expect(schema).toBe(SPLIT_RESPONSE_SCHEMA);
  });

  it('sortie hors bornes → retry sur le même modèle puis modèle suivant', async () => {
    const one = ok(['Poncer le mur']);
    callGemini.mockResolvedValueOnce(one).mockResolvedValueOnce(one).mockResolvedValueOnce(ok());
    const p = generateQuestSplit(CTX);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toEqual(['Poncer le mur', 'Poser la colle']);
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('échéance de 90 s : deux timeouts Gemini puis plus aucun appel, GLM compris', async () => {
    expect(SPLIT_BUDGET_MS).toBe(90_000);
    callGemini.mockImplementation(never);
    const p = generateQuestSplit(CTX);
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(90_000);
    await assertion;
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
    expect(callGlm).not.toHaveBeenCalled();
  });

  it('run.startedAt est respecté (échéance mesurée depuis le début de la requête)', async () => {
    const p = generateQuestSplit(CTX, { startedAt: -86_000 });
    await expect(p).rejects.toThrow(/échéance/i);
    expect(modelsCalled()).toEqual([]);
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npx vitest run lib/llm.split.test.ts`
Expected: FAIL (`generateQuestSplit` / `SPLIT_BUDGET_MS` non exportés).

- [ ] **Step 3: Implémenter**

Dans `lib/llm.ts` :

1. Ajouter l'import (après l'import de `./llm-prompt`) :

```ts
import { SPLIT_RESPONSE_SCHEMA, buildSplitPrompt, validateSplitResponse, type SplitContext } from '@/lib/quest-split';
```

2. Remplacer la ligne 53 :

```ts
export type GenerationRun = { models?: LlmModel[]; startedAt?: number; budgetMs?: number };
```

3. Dans `runCascade`, remplacer :

```ts
  const deadline = createDeadline(run.startedAt ?? Date.now(), LLM_BUDGET_MS);
```

par :

```ts
  const deadline = createDeadline(run.startedAt ?? Date.now(), run.budgetMs ?? LLM_BUDGET_MS);
```

4. Ajouter en fin de fichier :

```ts
// Découpage IA (RG-24, issue #162) : attente interactive, échéance réduite à
// 90 s. La cascade reste complète : GLM n'est appelé que s'il reste au moins
// MIN_ATTEMPT_MS, et son timeout est borné par le temps restant.
export const SPLIT_BUDGET_MS = 90_000;

export async function generateQuestSplit(ctx: SplitContext, run?: GenerationRun): Promise<string[]> {
  return runCascade(buildSplitPrompt(ctx), SPLIT_RESPONSE_SCHEMA, data => {
    const steps = validateSplitResponse(data);
    if (!steps) throw new LlmCallError('Découpage invalide (validation)', false);
    return steps;
  }, { budgetMs: SPLIT_BUDGET_MS, ...run });
}
```

- [ ] **Step 4: Lancer les tests du découpage et de la cascade existante**

Run: `npx vitest run lib/llm.split.test.ts lib/llm.generate.test.ts`
Expected: PASS (les tests de `generateCard`, dont l'échéance de 270 s, restent verts).

- [ ] **Step 5: Commit**

```bash
git add lib/llm.ts lib/llm.split.test.ts
git commit -m "feat: generate quest split through the LLM cascade with a 90 s budget (#162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Garde `guardSplittableQuest` et Server Action `splitQuest`

**Files:**
- Modify: `lib/quest-guards.ts` (ajout après `guardQuestStep`)
- Modify: `lib/quest-edit-actions.ts` (imports, ajout de `splitQuest` après `deleteQuestStep`)
- Test: `lib/quest-guards.test.ts` (nouveau `describe`), `lib/quest-edit-actions.test.ts` (nouveau `describe`)

**Interfaces:**
- Consumes (Task 1): `isSplitEligible`, `SPLIT_MESSAGES`, `validateSplitSteps`.
- Produces:
  - `type SplittableQuest = { title: string; instruction_details: string; card: { origin_title: string | null; name_base: string; category: string | null } }`
  - `guardSplittableQuest(supabase: ServerSupabase, questId: string, cardId: string): Promise<{ error: string } | { quest: SplittableQuest }>` — **une** requête (`quests` + `cards!inner` + `quest_steps(id)`).
  - `splitQuest(questId: string, cardId: string, labels: string[]): Promise<EditResult>` — ordre des requêtes : garde, insert groupé, `syncQuestCompletion` (select + update), `touchCardActivity` (update).

- [ ] **Step 1: Écrire les tests de la garde (échouent)**

Dans `lib/quest-guards.test.ts`, ajouter `guardSplittableQuest` à l'import depuis `@/lib/quest-guards`, ajouter `import { SPLIT_MESSAGES } from '@/lib/quest-split';`, puis en fin de fichier :

```ts
describe('guardSplittableQuest (RG-24)', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    data: {
      card_id: 'c1', title: 'Poser le carrelage', instruction_details: 'Mural', is_completed: false,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      quest_steps: [],
      ...over,
    },
  });

  it('éligible → titre, détail et source de contexte de la carte', async () => {
    const { c, sb } = client([row()]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({
      quest: {
        title: 'Poser le carrelage', instruction_details: 'Mural',
        card: { origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      },
    });
    expect(c._builder.select).toHaveBeenCalledWith(
      'card_id, title, instruction_details, is_completed, cards!inner(status, origin_title, name_base, category), quest_steps(id)'
    );
  });
  it('détail, origin_title et catégorie null → détail vide, null conservés', async () => {
    const { sb } = client([row({
      instruction_details: null,
      cards: { status: 'HAND', origin_title: null, name_base: 'Titan', category: null },
    })]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({
      quest: { title: 'Poser le carrelage', instruction_details: '', card: { origin_title: null, name_base: 'Titan', category: null } },
    });
  });
  it.each([
    ['carte DECK', { cards: { status: 'DECK', origin_title: null, name_base: 'T', category: null } }],
    ['carte ARCHIVED', { cards: { status: 'ARCHIVED', origin_title: null, name_base: 'T', category: null } }],
    ['quête cochée', { is_completed: true }],
    ['quête déjà découpée', { quest_steps: [{ id: 's1' }] }],
  ])('%s → « Cette quête ne peut plus être découpée. »', async (_label, over) => {
    const { sb } = client([row(over)]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.ineligible });
  });
  it('quête d’une autre carte ou absente → « Quête introuvable »', async () => {
    let { sb } = client([row({ card_id: 'autre' })]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable' });
    ({ sb } = client([{ data: null, error: { message: 'not found' } }]));
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable' });
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run lib/quest-guards.test.ts`
Expected: FAIL (`guardSplittableQuest` non exporté).

- [ ] **Step 3: Implémenter la garde**

Dans `lib/quest-guards.ts`, ajouter l'import :

```ts
import { SPLIT_MESSAGES, isSplitEligible } from '@/lib/quest-split';
```

puis après `guardQuestStep` :

```ts
export type SplittableQuest = {
  title: string;
  instruction_details: string;
  card: { origin_title: string | null; name_base: string; category: string | null };
};

// RG-24 : éligibilité au découpage IA relue en base, à la proposition comme à
// l'enregistrement — carte HAND, quête non cochée et sans sous-étape. Renvoie
// aussi de quoi construire le contexte du prompt, en une seule requête.
export async function guardSplittableQuest(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error: string } | { quest: SplittableQuest }> {
  const { data, error } = await supabase
    .from('quests')
    .select('card_id, title, instruction_details, is_completed, cards!inner(status, origin_title, name_base, category), quest_steps(id)')
    .eq('id', questId)
    .single();
  const row = data as {
    card_id: string;
    title: string;
    instruction_details: string | null;
    is_completed: boolean;
    cards: { status: string; origin_title: string | null; name_base: string; category: string | null };
    quest_steps: unknown[];
  } | null;
  if (error || !row || row.card_id !== cardId) return { error: 'Quête introuvable' };
  const eligible = isSplitEligible({
    cardStatus: row.cards.status,
    isCompleted: row.is_completed,
    stepCount: row.quest_steps.length,
  });
  if (!eligible) return { error: SPLIT_MESSAGES.ineligible };
  return {
    quest: {
      title: row.title,
      instruction_details: row.instruction_details ?? '',
      card: { origin_title: row.cards.origin_title, name_base: row.cards.name_base, category: row.cards.category },
    },
  };
}
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run lib/quest-guards.test.ts`
Expected: PASS.

- [ ] **Step 5: Écrire les tests de `splitQuest` (échouent)**

Dans `lib/quest-edit-actions.test.ts`, ajouter `splitQuest` à l'import depuis `@/lib/quest-edit-actions`, ajouter `import { SPLIT_MESSAGES } from '@/lib/quest-split';`, puis en fin de fichier :

```ts
describe('splitQuest (RG-24)', () => {
  const SPLIT_OK = {
    data: {
      card_id: 'c1', title: 'Poser le carrelage', instruction_details: '', is_completed: false,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      quest_steps: [],
    },
  };
  const ineligible = (over: Record<string, unknown>) => ({ data: { ...SPLIT_OK.data, ...over } });

  it('insère toutes les sous-étapes en une requête (ordre 1..n), recalcule, touche l’activité, revalide', async () => {
    const client = use([SPLIT_OK, { error: null }, { data: [{ is_completed: false }, { is_completed: false }] }, { error: null }, { error: null }]);
    expect(await splitQuest('q1', 'c1', [' Poncer le mur ', 'Poser la colle'])).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledTimes(1);
    expect(client._builder.insert).toHaveBeenCalledWith([
      { quest_id: 'q1', label: 'Poncer le mur', sequence_order: 1, is_completed: false },
      { quest_id: 'q1', label: 'Poser la colle', sequence_order: 2, is_completed: false },
    ]);
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it.each([
    ['carte remisée (DECK)', { cards: { ...SPLIT_OK.data.cards, status: 'DECK' } }],
    ['carte archivée', { cards: { ...SPLIT_OK.data.cards, status: 'ARCHIVED' } }],
    ['quête cochée entre-temps', { is_completed: true }],
    ['quête déjà découpée entre-temps', { quest_steps: [{ id: 's1' }] }],
  ])('%s → « Cette quête ne peut plus être découpée. », aucun insert', async (_label, over) => {
    const client = use([ineligible(over)]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: SPLIT_MESSAGES.ineligible });
    expect(client._builder.insert).not.toHaveBeenCalled();
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('quête d’une autre carte → « Quête introuvable », aucun insert', async () => {
    const client = use([ineligible({ card_id: 'autre' })]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Quête introuvable' });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('liste invalide → refus avant toute requête', async () => {
    const client = use([]);
    expect(await splitQuest('q1', 'c1', [])).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(await splitQuest('q1', 'c1', Array.from({ length: 16 }, (_, i) => `É${i}`))).toEqual({ error: SPLIT_MESSAGES.maxSteps });
    expect(await splitQuest('q1', 'c1', ['Poncer', 'a'.repeat(121)])).toEqual({ error: EDIT_MESSAGES.labelTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('échec de l’insert → « Erreur base de données », pas d’activité', async () => {
    const client = use([SPLIT_OK, { error: { message: 'boom' } }]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Erreur base de données' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('insert réussi puis recalcul en échec → erreur ET revalidation (failAfterWrite)', async () => {
    use([SPLIT_OK, { error: null }, { data: null, error: { message: 'boom' } }]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('sans session → erreur, aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    expect((await splitQuest('q1', 'c1', ['Poncer'])).error).toBeTruthy();
    expect(client.from).not.toHaveBeenCalled();
  });
});
```

Dans `lib/actions.test.ts`, test « lib/quest-edit-actions n'exporte que les 7 Server Actions d'édition (aucun helper) » (vers la ligne 804) : renommer en « … n'exporte que les 8 Server Actions d'édition (aucun helper) » et insérer `'splitQuest',` entre `'generateMissingStage',` et `'updateQuest',` dans la liste triée attendue.

- [ ] **Step 6: Lancer, vérifier l'échec**

Run: `npx vitest run lib/quest-edit-actions.test.ts lib/actions.test.ts`
Expected: FAIL (`splitQuest` non exporté, surface à 7 au lieu de 8).

- [ ] **Step 7: Implémenter `splitQuest`**

Dans `lib/quest-edit-actions.ts` :

1. Compléter l'import de `@/lib/quest-guards` avec `guardSplittableQuest` (ordre alphabétique de la liste existante) et ajouter :

```ts
import { validateSplitSteps } from '@/lib/quest-split';
```

2. Mettre à jour le commentaire d'en-tête (ligne 2) : `// Server Actions d'édition des quêtes (RG-19), de découpage IA validé (RG-24, #162)` puis la suite inchangée.

3. Ajouter après `deleteQuestStep` :

```ts
// RG-24 (issue #162) : enregistre en une seule requête la liste relue par
// l'utilisateur. Jamais N appels à addQuestStep : la condition « sans
// sous-étape » tomberait dès le premier insert, et un échec au milieu
// laisserait un découpage partiel. L'éligibilité est relue en base : la quête
// a pu être cochée, découpée ou sa carte remisée depuis la proposition.
export async function splitQuest(questId: string, cardId: string, labels: string[]): Promise<EditResult> {
  const v = validateSplitSteps(labels);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardSplittableQuest(supabase, questId, cardId);
  if ('error' in guard) return { error: guard.error };

  const { error } = await supabase.from('quest_steps').insert(
    v.steps.map((label, index) => ({ quest_id: questId, label, sequence_order: index + 1, is_completed: false }))
  );
  if (error) {
    console.error('[splitQuest]', error);
    return { error: DB_ERROR };
  }

  // RG-07 : la quête passe sous sous-étapes (toutes non cochées).
  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return failAfterWrite(sync.error);

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}
```

- [ ] **Step 8: Lancer, vérifier le succès**

Run: `npx vitest run lib/quest-edit-actions.test.ts lib/quest-guards.test.ts lib/actions.test.ts`
Expected: PASS (dont le test de surface de `lib/actions.test.ts`, inchangé).

- [ ] **Step 9: Commit**

```bash
git add lib/quest-guards.ts lib/quest-guards.test.ts lib/quest-edit-actions.ts lib/quest-edit-actions.test.ts lib/actions.test.ts
git commit -m "feat: save a reviewed quest split in one guarded write (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Server Action `proposeQuestSplit` (aucune écriture) et doc `lib/CLAUDE.md`

**Files:**
- Create: `lib/quest-split-actions.ts`
- Test: `lib/quest-split-actions.test.ts`
- Modify: `lib/CLAUDE.md` (nouvelle entrée en fin de fichier ; phrase « découpage IA E #162 » de l'entrée « Édition des quêtes »)

**Interfaces:**
- Consumes: `guardSplittableQuest` (Task 3), `splitContextFrom`, `SPLIT_MESSAGES` (Task 1), `generateQuestSplit(ctx, run?)` (Task 2), `createClient` (`@/lib/supabase/server`), `getUserOrError` (`@/lib/auth-user`).
- Produces:
  - `type SplitProposal = { steps: string[] } | { error: string }`
  - `proposeQuestSplit(questId: string, cardId: string): Promise<SplitProposal>` — consommée par la PR b (prévisualisation).

- [ ] **Step 1: Écrire les tests (échouent)**

Créer `lib/quest-split-actions.test.ts` :

```ts
// lib/quest-split-actions.test.ts
// RG-24 (issue #162) : la proposition relit l'éligibilité, construit le
// contexte de la fiche, n'écrit RIEN en base et traduit tout échec LLM en
// « Découpage impossible pour le moment — réessaie. ». LLM moqué.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/llm', () => ({ generateQuestSplit: vi.fn() }));

import { proposeQuestSplit } from '@/lib/quest-split-actions';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { generateQuestSplit } from '@/lib/llm';
import { createClient } from '@/lib/supabase/server';

const generate = generateQuestSplit as unknown as Mock;
const GUARD_OK = (cards: Record<string, unknown> = {}) => ({
  data: {
    card_id: 'c1', title: 'Poser le carrelage', instruction_details: 'Mural 30x60', is_completed: false,
    cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage', ...cards },
    quest_steps: [],
  },
});
const QUESTS = { data: [{ id: 'q0', title: 'Démonter la baignoire' }, { id: 'q1', title: 'Poser le carrelage' }] };

function use(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']): MockSupabase {
  const client = makeSupabase({ user: { id: 'user-1' }, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

function expectNoWrite(client: MockSupabase) {
  expect(client._builder.insert).not.toHaveBeenCalled();
  expect(client._builder.update).not.toHaveBeenCalled();
  expect(client._builder.delete).not.toHaveBeenCalled();
}

beforeEach(() => vi.clearAllMocks());

describe('proposeQuestSplit', () => {
  it('quête éligible → libellés proposés, contexte de la fiche, aucune écriture', async () => {
    generate.mockResolvedValue(['Poncer le mur', 'Poser la colle']);
    const client = use([GUARD_OK(), QUESTS]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ steps: ['Poncer le mur', 'Poser la colle'] });
    expect(generate).toHaveBeenCalledWith(
      {
        projectTitle: 'Salle de bain', category: 'Bricolage', questTitle: 'Poser le carrelage',
        questDetails: 'Mural 30x60', otherQuestTitles: ['Démonter la baignoire'],
      },
      { startedAt: expect.any(Number) }
    );
    expect(client._builder.eq).toHaveBeenCalledWith('card_id', 'c1');
    expect(client._builder.order).toHaveBeenCalledWith('sequence_order');
    expectNoWrite(client);
  });

  it('carte sans origin_title → titre du projet = name_base', async () => {
    generate.mockResolvedValue(['Poncer', 'Coller']);
    use([GUARD_OK({ origin_title: null }), QUESTS]);
    await proposeQuestSplit('q1', 'c1');
    expect(generate.mock.calls[0][0].projectTitle).toBe('Titan');
  });

  it('quête inéligible → message de la fiche, aucun appel LLM', async () => {
    const client = use([{ data: { ...GUARD_OK().data, is_completed: true } }]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.ineligible });
    expect(generate).not.toHaveBeenCalled();
    expectNoWrite(client);
  });

  it('échec ou sortie invalide du LLM → « Découpage impossible pour le moment — réessaie. », loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    generate.mockRejectedValue(new Error('Découpage invalide (validation)'));
    const client = use([GUARD_OK(), QUESTS]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.failed });
    expect(log).toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
    expectNoWrite(client);
    log.mockRestore();
  });

  it('lecture des autres quêtes en échec → message d’échec, aucun appel LLM', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    use([GUARD_OK(), { data: null, error: { message: 'boom' } }]);
    expect(await proposeQuestSplit('q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.failed });
    expect(generate).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('sans session → erreur, aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    expect('error' in (await proposeQuestSplit('q1', 'c1'))).toBe(true);
    expect(client.from).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('surface Server Actions', () => {
  it("lib/quest-split-actions n'exporte que proposeQuestSplit (aucun helper appelable)", async () => {
    const mod = await import('@/lib/quest-split-actions');
    expect(Object.keys(mod)).toEqual(['proposeQuestSplit']);
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run lib/quest-split-actions.test.ts`
Expected: FAIL (module absent).

- [ ] **Step 3: Implémenter `lib/quest-split-actions.ts`**

```ts
// lib/quest-split-actions.ts
// Proposition de découpage IA d'une quête (RG-24, issue #162). AUCUNE
// écriture : la proposition n'est jamais persistée, l'enregistrement passe par
// splitQuest (lib/quest-edit-actions.ts). Pas de relance automatique côté
// interface : un échec renvoie le message de la fiche, l'utilisateur relance
// s'il le souhaite (le retry/bascule interne de la cascade reste actif).
// Appelée depuis /exposition, dont elle hérite maxDuration = 300.
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { generateQuestSplit } from '@/lib/llm';
import { guardSplittableQuest } from '@/lib/quest-guards';
import { SPLIT_MESSAGES, splitContextFrom } from '@/lib/quest-split';

export type SplitProposal = { steps: string[] } | { error: string };

export async function proposeQuestSplit(questId: string, cardId: string): Promise<SplitProposal> {
  const startedAt = Date.now();
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardSplittableQuest(supabase, questId, cardId);
  if ('error' in guard) return { error: guard.error };

  const { data: quests, error } = await supabase
    .from('quests')
    .select('id, title')
    .eq('card_id', cardId)
    .order('sequence_order');
  if (error || !quests) {
    console.error('[proposeQuestSplit] quests:', error);
    return { error: SPLIT_MESSAGES.failed };
  }

  const ctx = splitContextFrom(
    guard.quest.card,
    { id: questId, title: guard.quest.title, instruction_details: guard.quest.instruction_details },
    quests as Array<{ id: string; title: string }>
  );
  try {
    return { steps: await generateQuestSplit(ctx, { startedAt }) };
  } catch (err) {
    console.error('[proposeQuestSplit] LLM:', err instanceof Error ? err.message : err);
    return { error: SPLIT_MESSAGES.failed };
  }
}
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run lib/quest-split-actions.test.ts`
Expected: PASS.

- [ ] **Step 5: Documenter dans `lib/CLAUDE.md`**

1. Dans l'entrée « **Édition des quêtes (RG-19, issue #158)** », remplacer `découpage IA E #162` par `découpage IA E #162 — fait, via \`splitQuest\``.

2. Ajouter en fin de fichier :

```markdown
**Découpage IA d'une quête (RG-24, issue #162)** — Logique pure dans `lib/quest-split.ts` (importable côté client) : `isSplitEligible` (carte `HAND`, quête non cochée, 0 sous-étape), `splitContextFrom` (projet = `origin_title` puis `name_base`, catégorie, titre et détail de la quête, titres des **autres** quêtes ; ni rareté ni lore), `buildSplitPrompt`, `SPLIT_RESPONSE_SCHEMA`, `validateSplitResponse` (sortie LLM : **2 à 5** libellés ≤ 120 caractères après retrait des espaces et d'une numérotation ou puce en tête, sans doublon casse/espaces ignorés ; sinon `null`) et `validateSplitSteps` (liste relue : **1 à 15**, mêmes règles que `validateStepLabel`, doublons permis). Les bornes 2–5 ne sont **pas** dans le schéma JSON (le SDK Gemini type `minItems` en chaîne) : prompt + validation en code. `generateQuestSplit` (`lib/llm.ts`) passe par `runCascade` avec **`budgetMs: SPLIT_BUDGET_MS` (90 s)** au lieu de `LLM_BUDGET_MS` (270 s) : `GenerationRun.budgetMs` est optionnel, la génération de carte n'a pas changé. Une sortie invalide lève `LlmCallError(…, false)` → retry puis bascule, comme pour une carte. **Garde** : `guardSplittableQuest` (`lib/quest-guards.ts`), une requête qui relit statut, coche et sous-étapes **et** renvoie le contexte de la carte ; « Cette quête ne peut plus être découpée. » si inéligible, « Quête introuvable » si la quête est d'une autre carte. **Deux Server Actions** : `proposeQuestSplit` (`lib/quest-split-actions.ts`) n'écrit **rien** (ni quête, ni `last_activity_at`) et traduit tout échec en « Découpage impossible pour le moment — réessaie. » ; `splitQuest` (`lib/quest-edit-actions.ts`) revalide la liste, relit l'éligibilité, insère **toutes** les sous-étapes en une requête (`sequence_order` 1..n), puis `syncQuestCompletion` et `touchCardActivity` (activité RG-22). Ne jamais enregistrer un découpage par N appels à `addQuestStep` (non atomique, et la garde « sans sous-étape » refuserait dès le deuxième). Tests : `lib/quest-split.test.ts`, `lib/llm.split.test.ts`, `lib/quest-split-actions.test.ts`, blocs RG-24 de `lib/quest-guards.test.ts` et `lib/quest-edit-actions.test.ts`. Aucun e2e (le job e2e tourne sur un build de prod avec une vraie clé Gemini). **Limites connues** (appli solo) : deux enregistrements simultanés de la même quête passent tous deux la garde (TOCTOU, comme RG-19). Piège Dodojo : une quête envoyée dans Dodojo puis découpée n'est plus une feuille, la synchro RG-26 ne la coche plus via son ancien id.
```

- [ ] **Step 6: Lancer toute la suite `lib/`**

Run: `npx vitest run lib`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/quest-split-actions.ts lib/quest-split-actions.test.ts lib/CLAUDE.md
git commit -m "feat: propose a quest split without any write (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Menu « ⋯ » partagé — `QuestActionsMenu` et `useDodojoSend`, sans changement de comportement

**Files:**
- Create: `components/card/QuestActionsMenu.tsx`
- Create: `components/card/useDodojoSend.tsx`
- Modify (réécriture): `components/card/DodojoSendMenu.tsx`
- Test: `components/card/QuestActionsMenu.test.tsx` (nouveau), `components/card/DodojoSendMenu.test.tsx` (**un test ajouté, aucun modifié**)
- Modify: `components/card/CLAUDE.md` (entrées « Mode édition des quêtes » et « Envoi vers Dodojo depuis l'inspecteur »)

**Interfaces:**
- Consumes: `sendToDodojo`, `SendResult` (`@/lib/dodojo-send-actions`), `formatSentDate`, `SendMode`, `SendTarget` (`@/lib/dodojo/send`), `DODOJO_MESSAGES` (`@/lib/dodojo/shared`), `useToast` (`@/components/ui/ToastProvider`), `ConfirmDialog` (`@/components/ui/ConfirmDialog`).
- Produces (consommés par la PR b) :
  - `interface QuestMenuItem { id: string; label: string; onSelect: () => void }`
  - `QuestActionsMenu({ label, items, disabled }: { label: string; items: QuestMenuItem[]; disabled?: boolean })` — rien si `items` est vide ; à la sélection : ferme, rend le focus au bouton « ⋯ », puis appelle `onSelect`.
  - `interface DodojoSendOptions { cardId: string; target: SendTarget; status: 'connected' | 'reconnect'; sent: boolean; sentAt: string | null; dodojoUrl: string; navigate?: (url: string) => void; openExternal?: (url: string) => void }`
  - `useDodojoSend(options: DodojoSendOptions): { item: QuestMenuItem; isPending: boolean; dialog: ReactNode }` — `item.id === 'dodojo'`.
  - `isQuestSendingToDodojo(questId: string): boolean` — vrai pendant un envoi de la quête ou d'une de ses sous-étapes (verrou partagé que la PR b consultera avant un découpage).
  - `DodojoSendMenu` : props et comportement **inchangés** (`DodojoSendOptions & { label: string }`).

- [ ] **Step 1: Écrire les tests de la coquille (échouent)**

Créer `components/card/QuestActionsMenu.test.tsx` :

```tsx
// @vitest-environment jsdom
// Menu « ⋯ » partagé (issue #162) : ouverture, focus, navigation clavier,
// fermeture (Échap, Tab, clic extérieur), sélection, désactivation.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { QuestActionsMenu, type QuestMenuItem } from './QuestActionsMenu';

afterEach(() => cleanup());

function items(): QuestMenuItem[] {
  return [
    { id: 'split', label: 'Découper avec l’IA', onSelect: vi.fn() },
    { id: 'dodojo', label: 'Envoyer vers Dodojo', onSelect: vi.fn() },
  ];
}
const trigger = () => screen.getByRole('button', { name: 'Actions : Poser le carrelage' });
const item = (name: string) => screen.getByRole('menuitem', { name });

describe('QuestActionsMenu', () => {
  it('aucune entrée → rien n’est rendu', () => {
    const { container } = render(<QuestActionsMenu label="Poser le carrelage" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('ouvre le menu, focus sur la première entrée, toutes les entrées dans l’ordre', async () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} />);
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(['Découper avec l’IA', 'Envoyer vers Dodojo']);
    expect(item('Découper avec l’IA')).toHaveFocus();
  });

  it('flèches, Home et End déplacent le focus en boucle', async () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} />);
    await userEvent.click(trigger());
    await userEvent.keyboard('{ArrowDown}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(item('Découper avec l’IA')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(item('Découper avec l’IA')).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
  });

  it('sélection → menu fermé, focus rendu au bouton, onSelect appelé une fois', async () => {
    const list = items();
    render(<QuestActionsMenu label="Poser le carrelage" items={list} />);
    await userEvent.click(trigger());
    await userEvent.click(item('Envoyer vers Dodojo'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
    expect(list[1].onSelect).toHaveBeenCalledTimes(1);
    expect(list[0].onSelect).not.toHaveBeenCalled();
  });

  it('Échap ferme et rend le focus ; Tab ferme ; clic extérieur ferme', async () => {
    render(
      <>
        <QuestActionsMenu label="Poser le carrelage" items={items()} />
        <button type="button">Ailleurs</button>
      </>
    );
    await userEvent.click(trigger());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();

    await userEvent.click(trigger());
    await userEvent.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await userEvent.click(trigger());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ailleurs' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('disabled → bouton « ⋯ » désactivé', () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} disabled />);
    expect(trigger()).toBeDisabled();
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/card/QuestActionsMenu.test.tsx`
Expected: FAIL (module absent).

- [ ] **Step 3: Implémenter `components/card/QuestActionsMenu.tsx`**

```tsx
// components/card/QuestActionsMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape (issue #162) : coquille partagée
// par les actions de quête (envoi Dodojo RG-25, découpage IA RG-24). Ne sait
// rien des actions : chaque entrée apporte son libellé et son onSelect.
'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';

export interface QuestMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
}

interface QuestActionsMenuProps {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  items: QuestMenuItem[];
  /** Action en cours (ex. envoi Dodojo) : le bouton « ⋯ » est inerte. */
  disabled?: boolean;
}

export function QuestActionsMenu({ label, items, disabled = false }: QuestActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const buttons = itemRefs.current.filter((b): b is HTMLButtonElement => b !== null);
    const last = buttons.length - 1;
    const current = buttons.findIndex(b => b === document.activeElement);
    const targets: Partial<Record<string, number>> = {
      ArrowDown: current >= last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  }

  // L'entrée se démonte avec le menu : le focus revient au déclencheur AVANT
  // l'action, qu'un ConfirmDialog ouvert par onSelect restaure à sa fermeture.
  function select(item: QuestMenuItem) {
    setOpen(false);
    triggerRef.current?.focus();
    item.onSelect();
  }

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions : ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Actions : ${label}`}
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full z-10 mt-1 w-56 rounded-md border border-surface-raised bg-surface p-1 shadow-lg"
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={el => {
                itemRefs.current[index] = el;
              }}
              type="button"
              role="menuitem"
              onClick={() => select(item)}
              className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink transition-colors hover:bg-surface-raised"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run components/card/QuestActionsMenu.test.tsx`
Expected: PASS.

- [ ] **Step 5: Ajouter le test du verrou exporté (échoue)**

À la fin du `describe('DodojoSendMenu', …)` de `components/card/DodojoSendMenu.test.tsx` (sans modifier aucun test existant), ajouter le test ci-dessous, et ajouter en tête l'import `import { isQuestSendingToDodojo } from './useDodojoSend';` :

```tsx
  it('isQuestSendingToDodojo : vrai pendant l’envoi de la quête, faux ensuite (verrou partagé #162)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock.mockReturnValue(new Promise(r => { resolve = r; }));
    renderMenu({ target: { kind: 'quest', questId: 'q-lock' } });
    expect(isQuestSendingToDodojo('q-lock')).toBe(false);
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(isQuestSendingToDodojo('q-lock')).toBe(true);
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(isQuestSendingToDodojo('q-lock')).toBe(false));
  });
```

Run: `npx vitest run components/card/DodojoSendMenu.test.tsx`
Expected: FAIL (`./useDodojoSend` introuvable).

- [ ] **Step 6: Extraire la logique dans `components/card/useDodojoSend.tsx`**

```tsx
// components/card/useDodojoSend.tsx
// Entrée « Envoyer / Renvoyer vers Dodojo » du menu d'actions de quête
// (RG-25) : envoi, renvoi confirmé, toasts, verrou par quête. Extrait de
// DodojoSendMenu (issue #162) pour cohabiter avec le découpage IA (RG-24)
// dans un même menu « ⋯ » (QuestActionsMenu).
'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { sendToDodojo, type SendResult } from '@/lib/dodojo-send-actions';
import { formatSentDate, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { QuestMenuItem } from './QuestActionsMenu';

const PARTIAL_TOAST_MS = 8000;

// Verrou de module, indexé par quête : un envoi de quête crée aussi ses
// sous-étapes, donc un envoi de sous-étape (ou « Réessayer ») qui se chevauche
// créerait un doublon définitif (Dodojo ne supprime rien).
const sendingQuests = new Set<string>();

/** Un envoi Dodojo est-il en cours pour cette quête ou l'une de ses sous-étapes ? */
export function isQuestSendingToDodojo(questId: string): boolean {
  return sendingQuests.has(questId);
}

export interface DodojoSendOptions {
  cardId: string;
  target: SendTarget;
  status: 'connected' | 'reconnect';
  sent: boolean;
  sentAt: string | null;
  dodojoUrl: string;
  /** Injectés par les tests. */
  navigate?: (url: string) => void;
  openExternal?: (url: string) => void;
}

export function useDodojoSend({
  cardId,
  target,
  status,
  sent,
  sentAt,
  dodojoUrl,
  navigate = url => window.location.assign(url),
  openExternal = url => window.open(url, '_blank', 'noopener,noreferrer'),
}: DodojoSendOptions): { item: QuestMenuItem; isPending: boolean; dialog: ReactNode } {
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();

  function run(mode: SendMode) {
    if (sendingQuests.has(target.questId)) {
      showToast(DODOJO_MESSAGES.sendInProgress);
      return;
    }
    sendingQuests.add(target.questId);
    startTransition(async () => {
      try {
        let result: SendResult;
        try {
          result = await sendToDodojo(cardId, target, mode);
        } catch (error) {
          console.error('[useDodojoSend] envoi', error instanceof Error ? error.message : error);
          showToast(DODOJO_MESSAGES.sendFailed);
          return;
        }
        if (result.ok) {
          showToast(DODOJO_MESSAGES.sent, {
            action: { label: DODOJO_MESSAGES.openDodojo, onClick: () => openExternal(dodojoUrl) },
          });
          return;
        }
        showToast(
          result.error,
          result.sent > 0
            ? { action: { label: DODOJO_MESSAGES.retry, onClick: () => run('send') }, durationMs: PARTIAL_TOAST_MS }
            : undefined
        );
      } finally {
        sendingQuests.delete(target.questId);
      }
    });
  }

  // Le focus est déjà revenu au bouton « ⋯ » (QuestActionsMenu) :
  // ConfirmDialog le restaure à sa fermeture.
  function choose() {
    if (status === 'reconnect') {
      showToast(DODOJO_MESSAGES.expired, {
        action: { label: DODOJO_MESSAGES.openProfile, onClick: () => navigate('/profil') },
        durationMs: PARTIAL_TOAST_MS,
      });
      return;
    }
    if (sent) setConfirming(true);
    else run('send');
  }

  return {
    item: {
      id: 'dodojo',
      label: sent && status === 'connected' ? DODOJO_MESSAGES.resend : DODOJO_MESSAGES.send,
      onSelect: choose,
    },
    isPending,
    dialog: (
      <ConfirmDialog
        open={confirming}
        title={DODOJO_MESSAGES.resendTitle}
        description={DODOJO_MESSAGES.resendBody(sentAt ? formatSentDate(sentAt) : '—')}
        confirmLabel={DODOJO_MESSAGES.resendConfirm}
        onConfirm={() => {
          setConfirming(false);
          run('resend');
        }}
        onCancel={() => setConfirming(false)}
      />
    ),
  };
}
```

- [ ] **Step 7: Réécrire `components/card/DodojoSendMenu.tsx` en composition**

Remplacer tout le fichier par :

```tsx
// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » réduit à l'entrée Dodojo (RG-25) d'une quête ou d'une sous-étape
// non cochée. Depuis #162 : simple composition de QuestActionsMenu (coquille
// partagée) et de useDodojoSend (logique d'envoi, verrou, toasts). La PR b de
// #162 y ajoutera l'entrée « Découper avec l'IA » (RG-24).
'use client';

import { QuestActionsMenu } from './QuestActionsMenu';
import { useDodojoSend, type DodojoSendOptions } from './useDodojoSend';

interface DodojoSendMenuProps extends DodojoSendOptions {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
}

export function DodojoSendMenu({ label, ...options }: DodojoSendMenuProps) {
  const { item, isPending, dialog } = useDodojoSend(options);
  return (
    <>
      <QuestActionsMenu label={label} items={[item]} disabled={isPending} />
      {dialog}
    </>
  );
}
```

- [ ] **Step 8: Lancer tous les tests du menu et de l'inspecteur**

Run: `npx vitest run components/card/QuestActionsMenu.test.tsx components/card/DodojoSendMenu.test.tsx components/card/CardInspector.test.tsx components/card/ExpositionClient.nextQuests.test.tsx`
Expected: PASS — **tous** les tests existants de `DodojoSendMenu.test.tsx` passent sans modification, plus le test du verrou ajouté.

- [ ] **Step 9: Documenter dans `components/card/CLAUDE.md`**

1. Dans l'entrée « **Mode édition des quêtes (RG-19/RG-20, issue #158)** », remplacer :
`**Menu « ⋯ »** : livré par #151 (\`DodojoSendMenu\`, voir l'entrée Dodojo) ; le découpage IA (#162) y ajoutera son entrée.`
par :
`**Menu « ⋯ »** : livré par #151, devenu coquille partagée en #162 (\`QuestActionsMenu\`, voir l'entrée Dodojo) ; le découpage IA (#162, PR b) y ajoute son entrée.`

2. À la fin de l'entrée « **Envoi vers Dodojo depuis l'inspecteur (RG-25, issue #151)** », ajouter :

```markdown
**Menu partagé (issue #162)** : `QuestActionsMenu.tsx` est la coquille « ⋯ » générique (`items: QuestMenuItem[]` — `{ id, label, onSelect }` —, `disabled`, rien si aucune entrée ; flèches/Home/End en boucle, Échap rend le focus, Tab et clic extérieur ferment ; à la sélection, le focus revient au bouton **avant** `onSelect`, pour qu'un `ConfirmDialog` ouvert par l'action le restaure). La logique d'envoi vit dans le hook `useDodojoSend.tsx` (`{ item, isPending, dialog }`, entrée `id: 'dodojo'`), qui porte aussi le verrou `sendingQuests` et l'exporte en lecture via `isQuestSendingToDodojo(questId)` (le découpage IA le consulte). `DodojoSendMenu` n'est plus qu'une composition des deux, props et tests inchangés. Toute nouvelle action de quête s'ajoute comme une entrée de `QuestActionsMenu`, jamais comme un second bouton « ⋯ ».
```

- [ ] **Step 10: Vérifications complètes**

Run: `npm run test:run`
Expected: PASS (toute la suite).

Run: `npm run lint`
Expected: 0 erreur.

Run: `npx tsc --noEmit`
Expected: 0 erreur.

- [ ] **Step 11: Commit**

```bash
git add components/card/QuestActionsMenu.tsx components/card/QuestActionsMenu.test.tsx components/card/useDodojoSend.tsx components/card/DodojoSendMenu.tsx components/card/DodojoSendMenu.test.tsx components/card/CLAUDE.md
git commit -m "refactor: extract a shared quest actions menu from the Dodojo menu (#162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fin de branche (après revue finale)

- `npm run build` doit passer (webpack, voir `CLAUDE.md` racine).
- Push, PR `feat: quest split logic, server actions and shared quest menu (#162, part a)` (corps : résumé, décisions, « aucun changement visible », recette = non-régression Dodojo ; terminer par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`).
- Recette utilisateur : menu « ⋯ » Dodojo identique (envoi, renvoi confirmé, toasts, clavier). Merge en squash après CI verte **et** recette validée ; #162 reste ouverte jusqu'à la PR b.
