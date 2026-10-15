# Découpage IA d'une quête — entrée de menu et prévisualisation éditable (RG-24, issue #162, PR b/2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sur une carte `HAND`, le menu « ⋯ » d'une quête éligible propose « Découper avec l'IA », qui ouvre sous la quête une prévisualisation éditable (2 à 5 sous-étapes proposées, renommer, supprimer, ajouter) avec « Valider », « Relancer » et « Annuler ». Rien n'est écrit avant « Valider ».

**Architecture:** `lib/quest-split-client.ts` appelle `POST /api/quest-split` (livré en PR a) par `fetch` avec un `AbortController`. `components/card/QuestSplitPanel.tsx` gère chargement, erreur, édition et enregistrement (Server Action `splitQuest`, livrée en PR a). `CardInspector` ajoute l'entrée au menu partagé (`QuestActionsMenu`, ou `DodojoSendMenu` via `extraItems` quand Dodojo est connecté), monte le panneau sous la quête, consulte le verrou `isQuestSendingToDodojo` et rend le focus au bouton « ⋯ » à la fermeture.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Vitest + Testing Library (jsdom).

**Spec:** `docs/features/decoupage-ia.md` (fait foi, RG-24) · `SPECS_FONCTIONNELLES.md` RG-07, RG-19, RG-24, RG-26 · issue #162. Base livrée par la PR a (#182, commit b620607) :
- `lib/quest-split.ts` : `isSplitEligible({ cardStatus, isCompleted, stepCount })`, `SPLIT_MESSAGES` (`failed`, `ineligible`, `minSteps`, `maxSteps`), `SPLIT_SAVE_MAX_STEPS = 15`, `validateSplitSteps(raw): { steps } | { error }`.
- `lib/quest-split-proposal.ts` : `type SplitProposal = { steps: string[] } | { error: string }` (module serveur ; ici on n'en importe que le **type**).
- `app/api/quest-split/route.ts` : `POST { questId, cardId }` → 200 `{ steps }`, 422 `{ error }` (textes de la fiche ou « Quête introuvable »), 400 corps invalide, 401 sans session.
- `lib/quest-edit-actions.ts` : Server Action `splitQuest(questId, cardId, labels): Promise<EditResult>` (`EditResult = { error?: string; archived?: boolean }`).
- `lib/quest-edit.ts` : `STEP_LABEL_MAX = 120`, `EDIT_MESSAGES.saveFailed = 'Modification non enregistrée — réessaie.'`, `isTempId`.
- `components/card/QuestActionsMenu.tsx` : `QuestActionsMenu({ label, items, disabled })`, `QuestMenuItem = { id, label, onSelect }` ; focus rendu au bouton « ⋯ » **avant** `onSelect`.
- `components/card/useDodojoSend.tsx` : `isQuestSendingToDodojo(questId): boolean` ; `components/card/DodojoSendMenu.tsx` = `QuestActionsMenu` + `useDodojoSend`.

**Décisions (validées le 2026-10-15, ou prises ici — à relire) :**
- Prévisualisation **inline sous la quête** (validé), une seule à la fois ; en ouvrir une autre ferme la première (et annule sa requête).
- **Avertissement Dodojo** dans la prévisualisation si la quête a un `dodojo_task_id` (validé). Texte ajouté (absent de la fiche) : « Cette quête est dans Dodojo : une fois découpée, la synchro ne la cochera plus. Envoie ses sous-étapes vers Dodojo séparément. »
- **Verrou partagé** : si un envoi Dodojo est en cours sur la quête, « Découper avec l'IA » affiche le toast « Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant. » sans ouvrir la prévisualisation. Pendant la prévisualisation, le bouton « ⋯ » de la quête est désactivé (pas d'envoi Dodojo concurrent).
- **Ordre des entrées** : « Découper avec l'IA » puis l'entrée Dodojo. Le menu existe sur une quête éligible **même sans Dodojo connecté**. Sous-étapes : entrée Dodojo seulement.
- **Annuler** pendant le chargement interrompt le `fetch` (le serveur termine l'appel LLM en cours, accepté en PR a). **Échap** dans la prévisualisation = Annuler.
- **Relancer** jette les modifications sans confirmation et redemande une proposition. Aucune relance automatique après un échec (fiche).
- **Valider** : validation client (`validateSplitSteps`, mêmes règles que le serveur) puis `splitQuest`. Pendant l'enregistrement, « Valider », « Relancer », « Annuler » et les champs sont inertes (un double « Valider » insérerait deux fois : limite TOCTOU connue de `splitQuest`). Succès → prévisualisation fermée, toast « Quête découpée ». Échec → message en `role="alert"`, prévisualisation conservée.
- **Erreurs de proposition affichées** : le texte de la réponse 422 tel quel (« Découpage impossible pour le moment — réessaie. », « Cette quête ne peut plus être découpée. », « Quête introuvable ») ; tout autre échec (réseau, 400, 401, 5xx, réponse illisible) → « Découpage impossible pour le moment — réessaie. ».
- **Textes d'interface ajoutés** : entrée « Découper avec l'IA », titre « Découpage de « {titre} » », chargement « Découpage en cours… », champs « Sous-étape {n} », suppression « Supprimer la sous-étape {n} », ajout « + Ajouter une sous-étape », boutons « Valider » / « Enregistrement… », « Relancer », « Annuler », toast « Quête découpée ».
- **Test existant modifié (changement de comportement voulu)** : `CardInspector.test.tsx`, « %s → aucun menu » (sans prop `dodojo` / connexion absente) devient « %s → aucun menu Dodojo, entrée découpage seule sur la quête éligible ».
- Pas d'e2e (décision PR a) : recette manuelle sur la preview Vercel.

## Global Constraints

- Branche `feat/decoupage-ia-162b` depuis `main` à jour (b620607 ou plus récent) ; jamais de commit sur `main`.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`. Jamais de `try/catch` vide (`console.error('[Nom] …')`).
- Textes de la fiche exacts : « Découpage impossible pour le moment — réessaie. », « Cette quête ne peut plus être découpée. » (déjà dans `SPLIT_MESSAGES`), entrée « Découper avec l'IA » (apostrophe droite, comme la fiche).
- React 19 / eslint `react-hooks` : jamais de lecture/écriture de ref pendant le rendu (refs de rappel, gestionnaires et effets seulement) ; jamais de `setState` synchrone dans le corps d'un effet (un `setState` dans le `.then` d'une requête lancée par l'effet est permis).
- Champs texte en `text-base md:text-sm` (zoom Safari iOS sous 16 px) ; cibles tactiles `min-h-11`.
- `lib/quest-split-client.ts` n'importe de `lib/quest-split-proposal.ts` que le **type** (`import type`), jamais une valeur (module serveur).
- **Aucun appel LLM réel** : ne jamais lancer `npm run check:gemini` ni `npm run check:glm`. Aucune migration, aucune variable d'environnement.
- Tout composant de test qui rend `CardInspector` et moque `@/lib/quest-edit-actions` ajoute `splitQuest: vi.fn()` au mock.
- Vérifications : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`.

## Review Focus

- **Inspecteur fermé, autre carte ouverte ou mode édition activé pendant le chargement** : la requête est interrompue, aucun `setState` après démontage (test Task 2 « démontage → requête interrompue »).
- **Double clic sur « Valider »** : un seul `splitQuest` (test Task 2).
- **Quête cochée ailleurs (Prochaines quêtes, synchro Dodojo) pendant la prévisualisation** : « Valider » renvoie « Cette quête ne peut plus être découpée. », affiché en alerte, prévisualisation conservée pour annuler (test Task 2).
- **Ligne vidée par l'utilisateur au moment de « Valider »** : « Le libellé est obligatoire. », aucun appel serveur (test Task 2).
- **Fermeture de la prévisualisation** : le focus revient au bouton « ⋯ » de la quête (test Task 3).

---

### Task 1: Textes et appel navigateur `requestQuestSplit`

**Files:**
- Modify: `lib/quest-split.ts` (objet `SPLIT_MESSAGES`, lignes 15-20)
- Create: `lib/quest-split-client.ts`
- Test: `lib/quest-split.test.ts` (bloc « SPLIT_MESSAGES — textes de la fiche »), `lib/quest-split-client.test.ts` (nouveau)

**Interfaces:**
- Consumes: `SPLIT_MESSAGES` (`lib/quest-split.ts`), `type SplitProposal` (`lib/quest-split-proposal.ts`).
- Produces:
  - `SPLIT_MESSAGES.menuEntry`, `.loading`, `.dodojoBusy`, `.dodojoWarning`, `.saved` (en plus de `failed`, `ineligible`, `minSteps`, `maxSteps`).
  - `requestQuestSplit(questId: string, cardId: string, signal: AbortSignal): Promise<SplitProposal>` — ne lève **que** si `signal` est interrompu ; sinon renvoie toujours `{ steps }` ou `{ error }`.

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/decoupage-ia-162b
```

- [ ] **Step 2: Écrire les tests (échouent)**

Dans `lib/quest-split.test.ts`, remplacer le bloc `describe('SPLIT_MESSAGES — textes de la fiche', …)` par :

```ts
describe('SPLIT_MESSAGES — textes de la fiche et de l’interface', () => {
  it('textes exacts', () => {
    expect(SPLIT_MESSAGES.failed).toBe('Découpage impossible pour le moment — réessaie.');
    expect(SPLIT_MESSAGES.ineligible).toBe('Cette quête ne peut plus être découpée.');
    expect(SPLIT_MESSAGES.menuEntry).toBe("Découper avec l'IA");
    expect(SPLIT_MESSAGES.loading).toBe('Découpage en cours…');
    expect(SPLIT_MESSAGES.dodojoBusy).toBe('Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant.');
    expect(SPLIT_MESSAGES.dodojoWarning).toBe(
      'Cette quête est dans Dodojo : une fois découpée, la synchro ne la cochera plus. Envoie ses sous-étapes vers Dodojo séparément.'
    );
    expect(SPLIT_MESSAGES.saved).toBe('Quête découpée');
  });
});
```

Créer `lib/quest-split-client.test.ts` :

```ts
// lib/quest-split-client.test.ts
// RG-24 (issue #162) : appel navigateur de POST /api/quest-split — corps,
// signal d'interruption, traduction des réponses. fetch est remplacé.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { SPLIT_MESSAGES } from '@/lib/quest-split';

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('requestQuestSplit', () => {
  it('POST JSON { questId, cardId } avec le signal ; 200 → { steps }', async () => {
    fetchMock.mockResolvedValue(json(200, { steps: ['Poncer', 'Coller'] }));
    const controller = new AbortController();
    await expect(requestQuestSplit('q1', 'c1', controller.signal)).resolves.toEqual({ steps: ['Poncer', 'Coller'] });
    expect(fetchMock).toHaveBeenCalledWith('/api/quest-split', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questId: 'q1', cardId: 'c1' }),
      signal: controller.signal,
    });
  });

  it('422 → le texte de la réponse tel quel', async () => {
    fetchMock.mockResolvedValue(json(422, { error: SPLIT_MESSAGES.ineligible }));
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.ineligible });
  });

  it.each([
    ['400', json(400, { error: 'questId et cardId sont requis' })],
    ['401', json(401, { error: 'Non authentifié' })],
    ['500', json(500, { error: 'boom' })],
    ['200 sans steps', json(200, { autre: true })],
    ['200 steps non textuels', json(200, { steps: ['Poncer', 3] })],
    ['corps illisible', { ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } } as unknown as Response],
  ])('%s → « Découpage impossible pour le moment — réessaie. », loggé', async (_label, response) => {
    fetchMock.mockResolvedValue(response);
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.failed });
    expect(console.error).toHaveBeenCalled();
  });

  it('erreur réseau → message d’échec, loggé', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.failed });
    expect(console.error).toHaveBeenCalled();
  });

  it('requête interrompue → l’erreur est relancée (l’appelant l’ignore)', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    });
    await expect(requestQuestSplit('q1', 'c1', controller.signal)).rejects.toThrow('aborted');
  });
});
```

- [ ] **Step 3: Lancer, vérifier l'échec**

Run: `npx vitest run lib/quest-split.test.ts lib/quest-split-client.test.ts`
Expected: FAIL (`SPLIT_MESSAGES.menuEntry` indéfini ; module `@/lib/quest-split-client` introuvable).

- [ ] **Step 4: Implémenter**

Dans `lib/quest-split.ts`, remplacer l'objet `SPLIT_MESSAGES` par :

```ts
export const SPLIT_MESSAGES = {
  failed: 'Découpage impossible pour le moment — réessaie.',
  ineligible: 'Cette quête ne peut plus être découpée.',
  minSteps: 'Garde au moins une sous-étape.',
  maxSteps: '15 sous-étapes maximum',
  // Interface (PR b) : absents de la fiche, choisis à l'implémentation.
  menuEntry: "Découper avec l'IA",
  loading: 'Découpage en cours…',
  dodojoBusy: 'Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant.',
  dodojoWarning:
    'Cette quête est dans Dodojo : une fois découpée, la synchro ne la cochera plus. Envoie ses sous-étapes vers Dodojo séparément.',
  saved: 'Quête découpée',
} as const;
```

Créer `lib/quest-split-client.ts` :

```ts
// lib/quest-split-client.ts
// Appel navigateur de la proposition de découpage IA (RG-24, issue #162) :
// POST /api/quest-split par fetch, interruptible (AbortController). Route
// Handler et non Server Action : une proposition de 90 s ne doit pas bloquer
// les coches et l'édition (voir lib/CLAUDE.md, entrée RG-24).
import type { SplitProposal } from '@/lib/quest-split-proposal';
import { SPLIT_MESSAGES } from '@/lib/quest-split';

type SplitResponseBody = { steps?: unknown; error?: unknown } | null;

// Ne lève que si `signal` a été interrompu : l'appelant ignore alors la
// réponse. Tout autre échec devient le message de la fiche, sauf une 422,
// dont le texte (inéligibilité, quête introuvable, échec LLM) est affiché tel quel.
export async function requestQuestSplit(questId: string, cardId: string, signal: AbortSignal): Promise<SplitProposal> {
  let res: Response;
  try {
    res = await fetch('/api/quest-split', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questId, cardId }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('[requestQuestSplit] réseau', error instanceof Error ? error.message : error);
    return { error: SPLIT_MESSAGES.failed };
  }

  let body: SplitResponseBody = null;
  try {
    body = (await res.json()) as SplitResponseBody;
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('[requestQuestSplit] réponse illisible', res.status);
    return { error: SPLIT_MESSAGES.failed };
  }

  const steps = body?.steps;
  if (res.ok && Array.isArray(steps) && steps.every((s): s is string => typeof s === 'string')) {
    return { steps };
  }
  if (res.status === 422 && typeof body?.error === 'string') return { error: body.error };
  console.error('[requestQuestSplit] réponse inattendue', res.status);
  return { error: SPLIT_MESSAGES.failed };
}
```

- [ ] **Step 5: Lancer, vérifier le succès**

Run: `npx vitest run lib/quest-split.test.ts lib/quest-split-client.test.ts`
Expected: PASS.

- [ ] **Step 6: Vérifier types et lint, puis commit**

Run: `npx tsc --noEmit && npx eslint lib/quest-split.ts lib/quest-split-client.ts lib/quest-split-client.test.ts`
Expected: aucune erreur.

```bash
git add lib/quest-split.ts lib/quest-split.test.ts lib/quest-split-client.ts lib/quest-split-client.test.ts
git commit -m "feat: request a quest split from the browser, abortable (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Prévisualisation éditable `QuestSplitPanel`

**Files:**
- Create: `components/card/QuestSplitPanel.tsx`
- Test: `components/card/QuestSplitPanel.test.tsx`

**Interfaces:**
- Consumes (Task 1): `requestQuestSplit(questId, cardId, signal)`, `SPLIT_MESSAGES` (`loading`, `dodojoWarning`, `failed`). PR a : `splitQuest(questId, cardId, labels): Promise<EditResult>`, `validateSplitSteps`, `SPLIT_SAVE_MAX_STEPS`, `STEP_LABEL_MAX`, `EDIT_MESSAGES.saveFailed`, `EDIT_MESSAGES.labelRequired`.
- Produces: `QuestSplitPanel({ cardId, questId, questTitle, inDodojo, onCancel, onSaved }: { cardId: string; questId: string; questTitle: string; inDodojo: boolean; onCancel: () => void; onSaved: () => void })` — lance la proposition au montage, l'interrompt au démontage ; `onCancel` sur « Annuler » ou Échap (rien n'est écrit) ; `onSaved` après un `splitQuest` réussi.

- [ ] **Step 1: Écrire les tests (échouent)**

Créer `components/card/QuestSplitPanel.test.tsx` :

```tsx
// @vitest-environment jsdom
// RG-24 (issue #162) : prévisualisation éditable du découpage IA —
// chargement, erreur, édition (renommer, supprimer, ajouter), Valider,
// Relancer, Annuler, Échap, interruption au démontage, double clic.
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/quest-split-client', () => ({ requestQuestSplit: vi.fn() }));
vi.mock('@/lib/quest-edit-actions', () => ({ splitQuest: vi.fn() }));

import { QuestSplitPanel } from './QuestSplitPanel';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { splitQuest } from '@/lib/quest-edit-actions';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

const request = requestQuestSplit as unknown as Mock;
const save = splitQuest as unknown as Mock;

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}

function renderPanel(props: Partial<React.ComponentProps<typeof QuestSplitPanel>> = {}) {
  const onCancel = vi.fn();
  const onSaved = vi.fn();
  const utils = render(
    <QuestSplitPanel
      cardId="card-1"
      questId="q1"
      questTitle="Poser le carrelage"
      inDodojo={false}
      onCancel={onCancel}
      onSaved={onSaved}
      {...props}
    />
  );
  return { ...utils, onCancel, onSaved };
}

const inputs = () => screen.getAllByRole('textbox') as HTMLInputElement[];

beforeEach(() => {
  vi.clearAllMocks();
  request.mockResolvedValue({ steps: ['Poncer le mur', 'Poser la colle'] });
  save.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('QuestSplitPanel', () => {
  it('chargement : titre, « Découpage en cours… », focus sur « Annuler » ; requête lancée une seule fois avec un signal', async () => {
    const pending = deferred<{ steps: string[] }>();
    request.mockReturnValue(pending.promise);
    renderPanel();
    expect(screen.getByRole('region', { name: 'Découpage de « Poser le carrelage »' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(SPLIT_MESSAGES.loading);
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Valider' })).not.toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('q1', 'card-1', expect.any(AbortSignal));
  });

  it('proposition reçue : un champ par sous-étape, focus sur le premier', async () => {
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(inputs().map(i => i.value)).toEqual(['Poncer le mur', 'Poser la colle']);
    expect(screen.getByRole('textbox', { name: 'Sous-étape 1' })).toHaveFocus();
  });

  it('renommer, supprimer, ajouter puis Valider → splitQuest avec la liste éditée, puis onSaved', async () => {
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Sous-étape 1' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 1' }), 'Poncer les murs');
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape 2' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Ajouter une sous-étape' }));
    expect(screen.getByRole('textbox', { name: 'Sous-étape 2' })).toHaveFocus();
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 2' }), 'Poser les carreaux');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith('q1', 'card-1', ['Poncer les murs', 'Poser les carreaux']);
  });

  it('au moins une sous-étape : la suppression de la dernière est désactivée', async () => {
    request.mockResolvedValue({ steps: ['Poncer', 'Coller'] });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape 2' }));
    expect(screen.getByRole('button', { name: 'Supprimer la sous-étape 1' })).toBeDisabled();
  });

  it('15 sous-étapes : l’ajout est désactivé', async () => {
    request.mockResolvedValue({ steps: Array.from({ length: 5 }, (_, i) => `É${i}`) });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(5));
    const add = screen.getByRole('button', { name: '+ Ajouter une sous-étape' });
    for (let i = 0; i < 10; i++) await userEvent.click(add);
    expect(inputs()).toHaveLength(15);
    expect(add).toBeDisabled();
  });

  it('ligne vide au moment de Valider → « Le libellé est obligatoire. », aucun appel serveur', async () => {
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Sous-étape 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(screen.getByRole('alert')).toHaveTextContent(EDIT_MESSAGES.labelRequired);
    expect(save).not.toHaveBeenCalled();
  });

  it('double clic sur Valider → un seul enregistrement ; boutons inertes pendant l’enregistrement', async () => {
    const pending = deferred<{ error?: string }>();
    save.mockReturnValue(pending.promise);
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    const valider = screen.getByRole('button', { name: 'Valider' });
    await userEvent.click(valider);
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrement…' }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Relancer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
    pending.resolve({});
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it('refus serveur (quête cochée entre-temps) → message en alerte, prévisualisation conservée', async () => {
    save.mockResolvedValue({ error: SPLIT_MESSAGES.ineligible });
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.ineligible);
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Valider' })).toBeEnabled();
  });

  it('Server Action qui rejette → « Modification non enregistrée — réessaie. », loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    save.mockRejectedValue(new Error('réseau'));
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(EDIT_MESSAGES.saveFailed);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('échec de proposition → message, aucune relance automatique ; Relancer redemande', async () => {
    request.mockResolvedValueOnce({ error: SPLIT_MESSAGES.failed });
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.failed);
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Relancer' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Relancer' }));
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('Relancer depuis une proposition éditée → modifications jetées, nouvelle proposition', async () => {
    request
      .mockResolvedValueOnce({ steps: ['Poncer', 'Coller'] })
      .mockResolvedValueOnce({ steps: ['Mesurer', 'Découper', 'Poser'] });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 1' }), ' modifié');
    await userEvent.click(screen.getByRole('button', { name: 'Relancer' }));
    await waitFor(() => expect(inputs()).toHaveLength(3));
    expect(inputs().map(i => i.value)).toEqual(['Mesurer', 'Découper', 'Poser']);
  });

  it('Annuler et Échap → onCancel, rien n’est écrit', async () => {
    const { onCancel } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('textbox', { name: 'Sous-étape 1' }));
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });

  it('démontage pendant le chargement → requête interrompue, réponse tardive ignorée', async () => {
    const pending = deferred<{ steps: string[] }>();
    request.mockReturnValue(pending.promise);
    const { unmount } = renderPanel();
    const signal = request.mock.calls[0][2] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    pending.resolve({ steps: ['Poncer', 'Coller'] });
    await Promise.resolve();
  });

  it('requête qui rejette sans interruption → message d’échec, loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockRejectedValueOnce(new Error('inattendu'));
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.failed);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('quête dans Dodojo → avertissement affiché ; sinon absent', async () => {
    renderPanel({ inDodojo: true });
    expect(screen.getByText(SPLIT_MESSAGES.dodojoWarning)).toBeInTheDocument();
    cleanup();
    renderPanel({ inDodojo: false });
    expect(screen.queryByText(SPLIT_MESSAGES.dodojoWarning)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/card/QuestSplitPanel.test.tsx`
Expected: FAIL (module `./QuestSplitPanel` introuvable).

- [ ] **Step 3: Implémenter `components/card/QuestSplitPanel.tsx`**

```tsx
// components/card/QuestSplitPanel.tsx
// Prévisualisation éditable du découpage IA d'une quête (RG-24, issue #162),
// affichée sous la quête dans l'inspecteur. La proposition vient de
// POST /api/quest-split (requestQuestSplit, interrompue au démontage) ; rien
// n'est écrit avant « Valider », qui passe par la Server Action splitQuest.
// Aucune relance automatique : après un échec, « Relancer » est manuel.
'use client';

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { SPLIT_MESSAGES, SPLIT_SAVE_MAX_STEPS, validateSplitSteps } from '@/lib/quest-split';
import { EDIT_MESSAGES, STEP_LABEL_MAX, type EditResult } from '@/lib/quest-edit';
import { splitQuest } from '@/lib/quest-edit-actions';

interface QuestSplitPanelProps {
  cardId: string;
  questId: string;
  questTitle: string;
  /** Quête déjà envoyée dans Dodojo : la synchro RG-26 ne la cochera plus une fois découpée. */
  inDodojo: boolean;
  /** « Annuler » ou Échap : rien n'est écrit. */
  onCancel: () => void;
  /** Découpage enregistré par splitQuest. */
  onSaved: () => void;
}

type Row = { key: number; label: string };
type Status = 'loading' | 'error' | 'ready';

// text-base (16 px) sous md : en dessous, Safari iOS zoome au focus du champ.
const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-surface-raised bg-void px-2 text-base md:text-sm text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const ICON_BUTTON_CLASS =
  'flex min-h-11 min-w-11 flex-shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-40';
const LINK_BUTTON_CLASS =
  'flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40';
const SECONDARY_BUTTON_CLASS =
  'flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-4 text-xs font-medium text-ink transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40';
const PRIMARY_BUTTON_CLASS =
  'flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60';

export function QuestSplitPanel({ cardId, questId, questTitle, inDodojo, onCancel, onSaved }: QuestSplitPanelProps) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const headingId = useId();
  const nextKeyRef = useRef(0);
  // Index du champ à focaliser au prochain rendu (proposition reçue, ajout,
  // suppression) ; lu par les refs de rappel des champs, jamais au rendu.
  const focusIndexRef = useRef<number | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    requestQuestSplit(questId, cardId, controller.signal).then(
      result => {
        if (controller.signal.aborted) return;
        if ('steps' in result) {
          setRows(result.steps.map(label => ({ key: nextKeyRef.current++, label })));
          focusIndexRef.current = 0;
          setStatus('ready');
        } else {
          setMessage(result.error);
          setStatus('error');
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('[QuestSplitPanel] proposition', error instanceof Error ? error.message : error);
        setMessage(SPLIT_MESSAGES.failed);
        setStatus('error');
      }
    );
    return () => controller.abort();
  }, [questId, cardId, attempt]);

  // Focus : « Annuler » pendant le chargement, « Relancer » après un échec ;
  // le premier champ est focalisé par sa ref de rappel (focusIndexRef).
  useEffect(() => {
    if (status === 'loading') cancelRef.current?.focus();
    else if (status === 'error') retryRef.current?.focus();
  }, [status, attempt]);

  function retry() {
    setRows([]);
    setMessage(null);
    setSaveError(null);
    setStatus('loading');
    setAttempt(value => value + 1);
  }

  function updateRow(key: number, label: string) {
    setRows(current => current.map(row => (row.key === key ? { ...row, label } : row)));
  }

  function removeRow(index: number) {
    focusIndexRef.current = Math.max(0, Math.min(index, rows.length - 2));
    setRows(current => current.filter((_, i) => i !== index));
  }

  function addRow() {
    const key = nextKeyRef.current++;
    focusIndexRef.current = rows.length;
    setRows(current => [...current, { key, label: '' }]);
  }

  // Contrairement à QuestEditor (commit au blur), rien ne démarre avant le
  // clic : désactiver pendant l'enregistrement n'avale aucun clic et empêche
  // un double « Valider » (deux inserts, limite TOCTOU de splitQuest).
  function save() {
    const v = validateSplitSteps(rows.map(row => row.label));
    if ('error' in v) {
      setSaveError(v.error);
      return;
    }
    setSaveError(null);
    startSaving(async () => {
      let result: EditResult;
      try {
        result = await splitQuest(questId, cardId, v.steps);
      } catch (error) {
        console.error('[QuestSplitPanel] enregistrement', error instanceof Error ? error.message : error);
        result = { error: EDIT_MESSAGES.saveFailed };
      }
      if (result.error) {
        setSaveError(result.error);
        return;
      }
      onSaved();
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || saving) return;
    event.stopPropagation();
    onCancel();
  }

  return (
    <section
      aria-labelledby={headingId}
      onKeyDown={onKeyDown}
      className="mt-1 ml-8 rounded-md border border-surface-raised bg-surface p-3"
    >
      <h3 id={headingId} className="text-xs font-medium text-muted">
        {`Découpage de « ${questTitle} »`}
      </h3>
      {inDodojo && <p className="mt-2 text-xs text-muted">{SPLIT_MESSAGES.dodojoWarning}</p>}

      {status === 'loading' && (
        <p role="status" className="mt-2 text-sm text-muted">
          {SPLIT_MESSAGES.loading}
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {message}
        </p>
      )}
      {status === 'ready' && (
        <>
          <ul className="mt-2 flex flex-col gap-2" role="list">
            {rows.map((row, index) => (
              <li key={row.key} className="flex items-center gap-1">
                <input
                  ref={el => {
                    if (el && focusIndexRef.current === index) {
                      el.focus();
                      focusIndexRef.current = null;
                    }
                  }}
                  type="text"
                  value={row.label}
                  maxLength={STEP_LABEL_MAX}
                  readOnly={saving}
                  onChange={event => updateRow(row.key, event.target.value)}
                  aria-label={`Sous-étape ${index + 1}`}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => removeRow(index)}
                  disabled={rows.length <= 1 || saving}
                  aria-label={`Supprimer la sous-étape ${index + 1}`}
                  className={ICON_BUTTON_CLASS}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={addRow}
            disabled={rows.length >= SPLIT_SAVE_MAX_STEPS || saving}
            className={LINK_BUTTON_CLASS}
          >
            + Ajouter une sous-étape
          </button>
          {saveError && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {saveError}
            </p>
          )}
        </>
      )}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {status !== 'loading' && (
          <button ref={retryRef} type="button" onClick={retry} disabled={saving} className={SECONDARY_BUTTON_CLASS}>
            Relancer
          </button>
        )}
        <button ref={cancelRef} type="button" onClick={onCancel} disabled={saving} className={SECONDARY_BUTTON_CLASS}>
          Annuler
        </button>
        {status === 'ready' && (
          <button type="button" onClick={save} disabled={saving} className={PRIMARY_BUTTON_CLASS}>
            {saving ? 'Enregistrement…' : 'Valider'}
          </button>
        )}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run components/card/QuestSplitPanel.test.tsx`
Expected: PASS, sortie sans avertissement `act(...)`. Si un avertissement `act` apparaît, l'éliminer dans le test concerné (attendre l'état final avec `waitFor`/`findBy*`), jamais en le masquant.

- [ ] **Step 5: Vérifier types et lint, puis commit**

Run: `npx tsc --noEmit && npx eslint components/card/QuestSplitPanel.tsx components/card/QuestSplitPanel.test.tsx`
Expected: aucune erreur (notamment aucune règle `react-hooks`).

```bash
git add components/card/QuestSplitPanel.tsx components/card/QuestSplitPanel.test.tsx
git commit -m "feat: editable preview for an AI quest split (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Entrée « Découper avec l'IA » dans l'inspecteur, verrou Dodojo, docs RG-24 « implémentée »

**Files:**
- Modify: `components/card/DodojoSendMenu.tsx` (props `extraItems`, `disabled`)
- Modify: `components/card/CardInspector.tsx` (imports, état, effet de focus, rendu des quêtes ~lignes 609-700, bouton « Modifier »)
- Test: `components/card/CardInspector.test.tsx` (mock, test « %s → aucun menu » modifié, nouveau `describe`), `components/card/a11y.test.tsx` (mock), `components/card/DodojoSendMenu.test.tsx` (deux tests ajoutés)
- Docs: `components/card/CLAUDE.md`, `lib/CLAUDE.md`, `CLAUDE.md` (racine), `SPECS_FONCTIONNELLES.md`, `docs/features/decoupage-ia.md`

**Interfaces:**
- Consumes: `QuestSplitPanel` (Task 2) ; `SPLIT_MESSAGES.menuEntry`, `.dodojoBusy`, `.saved` (Task 1) ; `isSplitEligible` (PR a) ; `QuestActionsMenu`, `type QuestMenuItem` ; `isQuestSendingToDodojo` (`@/components/card/useDodojoSend`).
- Produces: `DodojoSendMenu` accepte `extraItems?: QuestMenuItem[]` (placées **avant** l'entrée Dodojo) et `disabled?: boolean` (OU logique avec l'envoi en cours).

- [ ] **Step 1: Tests de `DodojoSendMenu` (échouent)**

À la fin du `describe('DodojoSendMenu', …)` de `components/card/DodojoSendMenu.test.tsx`, ajouter (aucun test existant modifié) :

```tsx
  it('extraItems : entrées placées avant celle de Dodojo, sélection transmise', async () => {
    const onSelect = vi.fn();
    renderMenu({ extraItems: [{ id: 'split', label: "Découper avec l'IA", onSelect }] });
    await openMenu();
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(["Découper avec l'IA", 'Envoyer vers Dodojo']);
    await userEvent.click(screen.getByRole('menuitem', { name: "Découper avec l'IA" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('disabled → bouton « ⋯ » désactivé même sans envoi en cours', () => {
    renderMenu({ disabled: true });
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeDisabled();
  });
```

Run: `npx vitest run components/card/DodojoSendMenu.test.tsx`
Expected: FAIL (props inconnues, entrée absente).

- [ ] **Step 2: Implémenter `DodojoSendMenu`**

Remplacer `components/card/DodojoSendMenu.tsx` par :

```tsx
// components/card/DodojoSendMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape non cochée quand Dodojo est
// connecté (RG-25) : composition de QuestActionsMenu (coquille partagée) et
// de useDodojoSend (envoi, verrou, toasts). Les autres actions de quête
// (découpage IA, RG-24) passent par extraItems, placées avant l'entrée Dodojo.
'use client';

import { QuestActionsMenu, type QuestMenuItem } from './QuestActionsMenu';
import { useDodojoSend, type DodojoSendOptions } from './useDodojoSend';

interface DodojoSendMenuProps extends DodojoSendOptions {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  /** Entrées placées avant celle de Dodojo (ex. « Découper avec l'IA »). */
  extraItems?: QuestMenuItem[];
  /** Autre action en cours sur la quête (ex. découpage) : bouton « ⋯ » inerte. */
  disabled?: boolean;
}

export function DodojoSendMenu({ label, extraItems = [], disabled = false, ...options }: DodojoSendMenuProps) {
  const { item, isPending, dialog } = useDodojoSend(options);
  return (
    <>
      <QuestActionsMenu label={label} items={[...extraItems, item]} disabled={disabled || isPending} />
      {dialog}
    </>
  );
}
```

Run: `npx vitest run components/card/DodojoSendMenu.test.tsx`
Expected: PASS (tous, existants compris).

- [ ] **Step 3: Tests de l'inspecteur (échouent)**

Dans `components/card/CardInspector.test.tsx` :

1. Ajouter `splitQuest: vi.fn(),` au mock `vi.mock('@/lib/quest-edit-actions', …)` (après `generateMissingStage: vi.fn(),`), et les mocks suivants juste après ce bloc :

```tsx
vi.mock('@/lib/quest-split-client', () => ({ requestQuestSplit: vi.fn() }));
vi.mock('@/components/card/useDodojoSend', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/card/useDodojoSend')>()),
  isQuestSendingToDodojo: vi.fn(() => false),
}));
```

2. Compléter les imports :

```tsx
import { addQuest, updateQuest, deleteQuest, deleteQuestStep, generateMissingStage, splitQuest } from '@/lib/quest-edit-actions';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { isQuestSendingToDodojo } from '@/components/card/useDodojoSend';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
```

(la ligne d'import existante depuis `@/lib/quest-edit-actions` est remplacée par la première ligne ci-dessus).

3. Dans le `beforeEach` global, ajouter :

```tsx
  (splitQuest as unknown as Mock).mockResolvedValue({});
  (requestQuestSplit as unknown as Mock).mockResolvedValue({ steps: ['Poncer le mur', 'Poser la colle'] });
  (isQuestSendingToDodojo as unknown as Mock).mockReturnValue(false);
```

4. Dans `describe('Dodojo — menu « ⋯ » et badge (RG-25, issue #151)', …)`, **remplacer** le test `it.each([...])('%s → aucun menu', …)` par (changement de comportement voulu : le menu existe désormais sans Dodojo pour le découpage) :

```tsx
  it.each([
    ['sans prop dodojo', undefined],
    ['connexion absente', { status: 'absent' as const, url: 'https://dodojo.vercel.app' }],
  ])('%s → aucun menu Dodojo, entrée découpage seule sur la quête éligible', async (_label, dodojo) => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={dodojo} />);
    expect(screen.queryByRole('button', { name: 'Actions : Monter le meuble' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Déballer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual([SPLIT_MESSAGES.menuEntry]);
  });
```

5. Ajouter en fin de fichier :

```tsx
describe('Découpage IA (RG-24, issue #162)', () => {
  const DODOJO = { status: 'connected' as const, url: 'https://dodojo.vercel.app' };
  const quests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Peindre', is_completed: true }),
    quest({
      id: 'q3', sequence_order: 3, title: 'Monter le meuble',
      steps: [step({ id: 's1', quest_id: 'q3', sequence_order: 1, label: 'Déballer' })],
    }),
    quest({ id: 'q4', sequence_order: 4, title: 'Joints', dodojo_task_id: 't4', dodojo_sent_at: '2026-10-15T08:00:00.000Z' }),
  ];
  const trigger = (title: string) => screen.getByRole('button', { name: `Actions : ${title}` });

  async function openSplit(title = 'Poser le carrelage') {
    await userEvent.click(trigger(title));
    await userEvent.click(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry }));
  }

  it('entrée visible seulement sur une quête éligible (non cochée, sans sous-étape)', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Actions : Peindre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Monter le meuble' })).not.toBeInTheDocument();
    await userEvent.click(trigger('Poser le carrelage'));
    expect(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry })).toBeInTheDocument();
  });

  it('Dodojo connecté : « Découper avec l’IA » puis l’entrée Dodojo dans le même menu ; quête à sous-étapes : Dodojo seul', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await userEvent.click(trigger('Poser le carrelage'));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual([SPLIT_MESSAGES.menuEntry, 'Envoyer vers Dodojo']);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(trigger('Monter le meuble'));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(['Envoyer vers Dodojo']);
  });

  it.each(['DECK', 'ARCHIVED'] as const)('carte %s → aucune entrée', status => {
    renderWithToast(<CardInspector card={{ ...CARD, status }} quests={quests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^Actions :/ })).not.toBeInTheDocument();
  });

  it('id temporaire (tmp-) → aucune entrée', () => {
    renderWithToast(
      <CardInspector card={CARD} quests={[quest({ id: 'tmp-1', sequence_order: 1, title: 'Nouvelle' })]} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: 'Actions : Nouvelle' })).not.toBeInTheDocument();
  });

  it('choisir l’entrée → prévisualisation sous la quête, requête lancée, « ⋯ » désactivé', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    expect(screen.getByRole('region', { name: 'Découpage de « Poser le carrelage »' })).toBeInTheDocument();
    expect(requestQuestSplit).toHaveBeenCalledWith('q1', 'card-1', expect.any(AbortSignal));
    expect(trigger('Poser le carrelage')).toBeDisabled();
  });

  it('Annuler → prévisualisation fermée, focus rendu au bouton « ⋯ », rien n’est écrit', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(trigger('Poser le carrelage')).toHaveFocus();
    expect(splitQuest).not.toHaveBeenCalled();
  });

  it('Valider → splitQuest, prévisualisation fermée, toast « Quête découpée »', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(await screen.findByRole('button', { name: 'Valider' }));
    expect(splitQuest).toHaveBeenCalledWith('q1', 'card-1', ['Poncer le mur', 'Poser la colle']);
    expect(await screen.findByText(SPLIT_MESSAGES.saved)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
  });

  it('quête dans Dodojo → avertissement dans la prévisualisation', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await openSplit('Joints');
    expect(screen.getByText(SPLIT_MESSAGES.dodojoWarning)).toBeInTheDocument();
  });

  it('envoi Dodojo en cours sur la quête → toast, aucune prévisualisation ni requête', async () => {
    (isQuestSendingToDodojo as unknown as Mock).mockReturnValue(true);
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await openSplit();
    expect(await screen.findByText(SPLIT_MESSAGES.dodojoBusy)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(requestQuestSplit).not.toHaveBeenCalled();
  });

  it('une seule prévisualisation à la fois : en ouvrir une autre ferme la première', async () => {
    const twoEligible = [
      quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
      quest({ id: 'q5', sequence_order: 2, title: 'Poncer' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={twoEligible} materials={[]} onClose={vi.fn()} />);
    await openSplit('Poser le carrelage');
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await openSplit('Poncer');
    expect(screen.getAllByRole('region', { name: /^Découpage de/ })).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Découpage de « Poncer »' })).toBeInTheDocument();
  });

  it('passage en mode édition → prévisualisation fermée', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
  });
});
```

6. Dans `components/card/a11y.test.tsx`, ajouter `splitQuest: vi.fn(),` au mock `vi.mock('@/lib/quest-edit-actions', …)`.

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL (entrée « Découper avec l'IA » absente).

- [ ] **Step 4: Implémenter l'intégration dans `CardInspector.tsx`**

1. Imports — remplacer la ligne `import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';` par :

```tsx
import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';
import { QuestActionsMenu, type QuestMenuItem } from '@/components/card/QuestActionsMenu';
import { QuestSplitPanel } from '@/components/card/QuestSplitPanel';
import { isQuestSendingToDodojo } from '@/components/card/useDodojoSend';
import { isSplitEligible, SPLIT_MESSAGES } from '@/lib/quest-split';
```

2. État — après `const editButtonRef = useRef<HTMLButtonElement>(null);`, ajouter :

```tsx
  // RG-24 : une seule prévisualisation de découpage à la fois ; le bouton
  // « ⋯ » qui l'a ouverte reçoit le focus à sa fermeture.
  const [splittingQuestId, setSplittingQuestId] = useState<string | null>(null);
  const splitOpenerRef = useRef<HTMLElement | null>(null);
```

3. Effet de focus — juste après l'effet existant `wasEditingRef` (« Rend le focus au bouton « Modifier » … »), ajouter :

```tsx
  // RG-24 : à la fermeture de la prévisualisation, le focus revient au bouton
  // « ⋯ » qui l'a ouverte (désactivé tant qu'elle est ouverte, d'où l'effet
  // après rendu). S'il a disparu (quête découpée, plus de menu), rien.
  const wasSplittingRef = useRef(false);
  useEffect(() => {
    if (wasSplittingRef.current && splittingQuestId === null && splitOpenerRef.current?.isConnected) {
      splitOpenerRef.current.focus();
    }
    wasSplittingRef.current = splittingQuestId !== null;
  }, [splittingQuestId]);
```

4. Gestionnaires — juste avant `function handleGenerateStage(`, ajouter :

```tsx
  // RG-24 : QuestActionsMenu a rendu le focus au bouton « ⋯ » avant d'appeler
  // onSelect : c'est lui qu'on mémorise pour la fermeture.
  function startSplit(questId: string) {
    if (isQuestSendingToDodojo(questId)) {
      showToast(SPLIT_MESSAGES.dodojoBusy);
      return;
    }
    splitOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSplittingQuestId(questId);
  }

  function handleSplitSaved() {
    setSplittingQuestId(null);
    showToast(SPLIT_MESSAGES.saved);
  }
```

5. Bouton « Modifier » — remplacer `onClick={() => setEditing(true)}` par :

```tsx
                    onClick={() => {
                      setSplittingQuestId(null);
                      setEditing(true);
                    }}
```

6. Rendu d'une quête — dans le `.flatMap((quest, index) => { … })`, après `const nodes = [];`, ajouter :

```tsx
                      // RG-24 : entrée « Découper avec l'IA » sur une quête
                      // éligible, avec ou sans Dodojo ; jamais sur un id tmp-.
                      const splitItems: QuestMenuItem[] =
                        canEdit && !isTempId(quest.id) &&
                        isSplitEligible({ cardStatus: card.status, isCompleted: questChecked, stepCount: steps.length })
                          ? [{ id: 'split', label: SPLIT_MESSAGES.menuEntry, onSelect: () => startSplit(quest.id) }]
                          : [];
                      const splitting = splittingQuestId === quest.id;
```

puis remplacer le bloc :

```tsx
                          {dodojoMenu && !questChecked && !isTempId(quest.id) && (
                            <DodojoSendMenu
                              cardId={card.id}
                              target={{ kind: 'quest', questId: quest.id }}
                              label={quest.title}
                              status={dodojoMenu.status}
                              sent={isSent(quest, { kind: 'quest', questId: quest.id })}
                              sentAt={quest.dodojo_sent_at ?? null}
                              dodojoUrl={dodojoMenu.url}
                            />
                          )}
                          </div>
```

par :

```tsx
                          {dodojoMenu && !questChecked && !isTempId(quest.id) ? (
                            <DodojoSendMenu
                              cardId={card.id}
                              target={{ kind: 'quest', questId: quest.id }}
                              label={quest.title}
                              status={dodojoMenu.status}
                              sent={isSent(quest, { kind: 'quest', questId: quest.id })}
                              sentAt={quest.dodojo_sent_at ?? null}
                              dodojoUrl={dodojoMenu.url}
                              extraItems={splitItems}
                              disabled={splitting}
                            />
                          ) : splitItems.length > 0 ? (
                            <QuestActionsMenu label={quest.title} items={splitItems} disabled={splitting} />
                          ) : null}
                          </div>
                          {splitting && splitItems.length > 0 && (
                            <QuestSplitPanel
                              cardId={card.id}
                              questId={quest.id}
                              questTitle={quest.title}
                              inDodojo={Boolean(quest.dodojo_task_id)}
                              onCancel={() => setSplittingQuestId(null)}
                              onSaved={handleSplitSaved}
                            />
                          )}
```

(`splitItems.length > 0` démonte la prévisualisation — et interrompt sa requête — si la quête devient inéligible pendant le chargement, ex. cochée.)

- [ ] **Step 5: Lancer les tests de l'inspecteur et des composants voisins**

Run: `npx vitest run components/card/CardInspector.test.tsx components/card/DodojoSendMenu.test.tsx components/card/QuestSplitPanel.test.tsx components/card/a11y.test.tsx components/card/ExpositionClient.test.tsx components/card/ExpositionClient.nextQuests.test.tsx components/card/ExpositionClient.completed.test.tsx components/card/ExpositionClient.dormant.test.tsx components/card/PantheonClient.test.tsx`
Expected: PASS. Si un test existant hors de ceux listés au Step 3 échoue parce qu'un bouton « Actions : … » apparaît désormais (changement voulu), **le signaler dans le rapport** avec le nom du test et la correction faite ; ne jamais affaiblir une assertion Dodojo.

- [ ] **Step 6: Documentation**

1. `components/card/CLAUDE.md` — ajouter une entrée en fin de fichier :

```markdown
**Découpage IA depuis l'inspecteur (RG-24, issue #162)** — Entrée « Découper avec l'IA » du menu « ⋯ » d'une quête **éligible** (`isSplitEligible` : carte `HAND`, quête non cochée, sans sous-étape ; jamais sur un id `tmp-`), **avec ou sans Dodojo** : sans connexion, `CardInspector` monte `QuestActionsMenu` avec cette seule entrée ; connecté, `DodojoSendMenu` la reçoit par `extraItems` (placée avant l'entrée Dodojo). Les sous-étapes n'ont que l'entrée Dodojo. Le choix ouvre `QuestSplitPanel` **sous la quête** (une seule prévisualisation à la fois, `splittingQuestId`) ; le passage en mode édition la ferme. `QuestSplitPanel` appelle `requestQuestSplit` (`lib/quest-split-client.ts`, `fetch` vers `POST /api/quest-split` avec un `AbortController` interrompu au démontage : fermer l'inspecteur ou annuler libère l'interface, le serveur termine l'appel LLM en cours) ; une réponse arrivée après interruption est ignorée. États : chargement (« Découpage en cours… », focus sur « Annuler »), erreur (texte 422 tel quel, sinon « Découpage impossible pour le moment — réessaie. », focus sur « Relancer », **aucune relance automatique**), édition (renommer, supprimer — jamais la dernière —, ajouter jusqu'à 15, focus géré par refs de rappel `focusIndexRef`). « Valider » valide côté client (`validateSplitSteps`) puis appelle `splitQuest` ; pendant l'enregistrement **tous** les boutons et champs sont inertes (contrairement à `QuestEditor` : aucun commit au blur ne précède le clic, et un double « Valider » insérerait deux fois). Succès → fermeture + toast « Quête découpée » ; refus → `role="alert"`, prévisualisation conservée. Échap = Annuler (`stopPropagation`), ignoré pendant l'enregistrement. **Verrou Dodojo** : `startSplit` consulte `isQuestSendingToDodojo` (toast « Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant. », rien d'ouvert) et le bouton « ⋯ » de la quête est désactivé tant que sa prévisualisation est ouverte. **Focus** : `QuestActionsMenu` focalise le bouton « ⋯ » avant `onSelect`, `startSplit` le mémorise (`splitOpenerRef`) et un effet le refocalise à la fermeture (le bouton étant désactivé pendant la prévisualisation, le focus ne peut pas être rendu dans le gestionnaire) ; après un découpage sans Dodojo, le menu disparaît (quête plus éligible) et le focus n'est pas rendu. Quête déjà dans Dodojo : avertissement dans la prévisualisation (la synchro RG-26 ne coche plus une quête devenue non-feuille). Tests : `QuestSplitPanel.test.tsx`, `CardInspector.test.tsx` (« Découpage IA (RG-24, issue #162) », et le test Dodojo « aucun menu Dodojo, entrée découpage seule »), `DodojoSendMenu.test.tsx` (`extraItems`, `disabled`). Tout test qui rend `CardInspector` en moquant `@/lib/quest-edit-actions` doit exposer `splitQuest`. Pas d'e2e (appel LLM réel en CI) : recette manuelle sur la preview.
```

Dans l'entrée « **Mode édition des quêtes (RG-19/RG-20, issue #158)** », remplacer `le découpage IA (#162, PR b) y ajoute son entrée.` par `le découpage IA (#162) y a son entrée, voir l'entrée « Découpage IA depuis l'inspecteur ».`. Dans le paragraphe « Menu partagé (issue #162) », remplacer `(le découpage IA le consultera, PR b de #162)` par `(le découpage IA le consulte avant d'ouvrir sa prévisualisation)`.

2. `lib/CLAUDE.md` — à la fin de l'entrée RG-24 (dernière entrée), ajouter la phrase : ` Côté navigateur, \`lib/quest-split-client.ts\` (\`requestQuestSplit\`) appelle la route ; il n'importe de \`lib/quest-split-proposal.ts\` que le **type** \`SplitProposal\` (module serveur) et ne lève que sur interruption. UI : voir \`components/card/CLAUDE.md\`, « Découpage IA depuis l'inspecteur ».` (avec de vrais accents graves, sans barres obliques inverses).

3. `CLAUDE.md` racine — remplacer la ligne qui commence par `- **RG-24** (en cours, #162)` par :

```markdown
- **RG-24** : implémentée (#162) — découpage IA d'une quête depuis le menu « ⋯ » de l'inspecteur, prévisualisation éditable, enregistrement par `splitQuest` ; proposition servie par `POST /api/quest-split` (pas une Server Action). Voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`.
```

4. `SPECS_FONCTIONNELLES.md` :
   - ligne 3 (Statut) : remplacer `; RG-24 reste **spécifiée, pas encore implémentée** (voir « Nouvelles features »).` par `; RG-24 est **implémentée** ([#162](https://github.com/ouro84/atrium/issues/162)).`
   - ligne « **RG-24 — Découpage IA** » : remplacer `*(spécifié, non implémenté)*` par `*(implémentée, #162)*`.
   - supprimer la ligne `Légende : les éléments spécifiés mais pas encore implémentés (RG-24, découpage IA) sont marqués **(spécifié, non implémenté)**.` (plus aucun élément concerné ; vérifier par `grep -n "non implémenté" SPECS_FONCTIONNELLES.md` qu'il n'en reste aucun).

5. `docs/features/decoupage-ia.md` — cocher les cinq critères d'acceptation (`- [x]`) et ajouter sous le titre « Critères d'acceptation » la ligne : `Livré par #182 (logique, route, menu partagé) et la PR b de #162 (entrée de menu, prévisualisation). Mock du LLM : les tests moquent les adaptateurs (\`lib/llm.split.test.ts\`) et la route (\`lib/quest-split-client.test.ts\`, \`QuestSplitPanel.test.tsx\`) ; aucun e2e n'appelle le LLM.` (avec de vrais accents graves).

- [ ] **Step 7: Vérifications complètes**

Run: `npm run test:run`
Expected: PASS (toute la suite).

Run: `npm run lint`
Expected: 0 erreur (les 5 avertissements `next/no-img-element` préexistants sont acceptés ; tout autre avertissement est signalé).

Run: `npx tsc --noEmit`
Expected: 0 erreur.

- [ ] **Step 8: Commit**

```bash
git add components/card/DodojoSendMenu.tsx components/card/DodojoSendMenu.test.tsx components/card/CardInspector.tsx components/card/CardInspector.test.tsx components/card/a11y.test.tsx components/card/CLAUDE.md lib/CLAUDE.md CLAUDE.md SPECS_FONCTIONNELLES.md docs/features/decoupage-ia.md
git commit -m "feat: split a quest with AI from the inspector menu (RG-24, #162)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fin de branche (après revue finale)

- `npm run build` doit passer.
- Push, PR `feat: split a quest with AI from the inspector (#162, part b)` (corps : résumé, décisions, textes ajoutés, recette ; `Closes #162` ; terminer par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`).
- Recette utilisateur sur la preview Vercel (vrai appel LLM, quota consommé par la recette seulement) : entrée visible sur une quête éligible seulement ; chargement, Annuler, Échap ; proposition 2–5 éditable ; Relancer ; Valider → sous-étapes enregistrées, carte « réveillée » ; avertissement sur une quête envoyée dans Dodojo ; menu Dodojo inchangé.
- Merge en squash après CI verte **et** recette validée ; #162 → « Done » sur le kanban n°5.
