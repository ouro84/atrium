# Perf #154, PR 3 — polling borné et groupé — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ramener le polling des illustrations en attente de 16 requêtes par carte et par visite à au plus 7 requêtes par page, en pause quand l'onglet est caché.

**Architecture:** Un module sans React (`lib/card-art-poll.ts`) porte la cadence, le groupement par `in('id', ids)`, la pause de visibilité et les délais ; `useCardImagePoll` s'y abonne sans changer de signature.

**Tech Stack:** TypeScript strict, React 19, Supabase JS (`@/lib/supabase/client`), Vitest (horloge simulée).

**Spec:** `docs/superpowers/specs/2026-11-01-perf-154-pr3-polling-design.md`.

## Global Constraints

- Communication et textes en français ; code, commits, noms en anglais ; commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, jamais sur `main`.
- `useCardImagePoll(cardId: string | null, opts?: { timeoutMs?: number }): { card: Card | null; ready: boolean; skip: () => void }` **garde exactement sa signature et ses exports** (`IMAGE_POLL_INTERVAL_MS`, `IMAGE_POLL_TIMEOUT_MS` restent exportés ; l'Exposition garde 25 s, le reveal 45 s via `useRevealArt`). Les composants appelants (`PendingCardArt`, `useRevealArt`) ne changent pas, sauf `useRevealArt` si la cadence constante du reveal l'exige (option à ajouter à `opts`, valeur par défaut = cadence des grilles).
- Règles de React du dépôt : jamais `useEffect` + `setState` pour réinitialiser un état dérivé (patron « ajuster l'état pendant le rendu » déjà utilisé par le hook), jamais `eslint-disable`, jamais `try/catch` vide (toute erreur est loggée), lecture d'une ref hors rendu.
- jsdom n'a pas toujours `document.visibilityState`/`hidden` modifiables : les tests redéfinissent `document.hidden` avec `Object.defineProperty` puis émettent `visibilitychange` (voir `useHoloMotion.test.tsx`) ; horloge simulée : `vi.useFakeTimers()` avec `toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance']` ; `fireEvent` plutôt que `userEvent` avec les faux timers.
- Les tests de composants qui montent `PendingCardArt` mockent `./useCardImagePoll` (voir `ExpositionClient*.test.tsx`, `Sleeve.test.tsx`) : ne pas casser ces mocks.
- Aucun serveur, aucun e2e, aucun build par les sous-agents. `npm ci` est fait dans le worktree.
- CLAUDE.md est un critère de merge (lignes très longues : `Edit` ciblés, `git diff --stat`).

## Review Focus

- Deux cartes montées dans le même rendu : une seule requête par échéance, jamais deux ; une carte qui arrive après (abonnement tardif) n'attend pas la prochaine échéance lente.
- Onglet caché pendant tout le délai : aucune requête, et au retour la carte n'est pas déclarée « prête » d'office à cause d'un délai écoulé en arrière-plan.
- Une carte prête (illustration arrivée) disparaît du groupe ; la dernière désabonnée arrête le minuteur (pas de requête orpheline après démontage, y compris sous StrictMode : monter, démonter, remonter).
- Réponse partielle (l'une des deux cartes absente de la réponse, par exemple supprimée) : l'autre continue normalement, l'absente atteint son délai sans exception.
- Échec de lecture (réseau, RLS) : loggé, le sondage continue, aucune boucle serrée.

---

### Task 1: Le sondeur `lib/card-art-poll.ts`

**Files:**
- Create: `lib/card-art-poll.ts`, `lib/card-art-poll.test.ts`

**Interfaces:**
- Produces:
  - `PENDING_SCHEDULE: readonly number[]` = `[1800, 2500, 3500, 5000, 7000]` et `REVEAL_SCHEDULE: readonly number[]` = `[1800]` ; le dernier délai se répète.
  - `scheduleDelay(schedule: readonly number[], attempt: number): number` (attempt 0 = délai entre la requête immédiate et la suivante).
  - `interface PollDeps { fetchCards: (ids: string[]) => Promise<Card[]>; setTimer: (cb: () => void, ms: number) => unknown; clearTimer: (handle: unknown) => void; now: () => number; isHidden: () => boolean; onVisibilityChange: (cb: () => void) => () => void; }`
  - `createCardArtPoller(deps: PollDeps): CardArtPoller` avec `subscribe(cardId: string, opts: { timeoutMs: number; schedule: readonly number[]; onCard: (card: Card | null) => void; onReady: () => void }): () => void` (renvoie le désabonnement). `onCard` reçoit la dernière ligne lue (ou `null` si la carte est absente de la réponse) ; `onReady` est appelé une seule fois par abonné, quand `image_url_base` est présente ou quand son délai (temps VISIBLE seulement) est écoulé.
  - `getCardArtPoller(): CardArtPoller` : instance de module liée au client Supabase réel (`createClient()` de `@/lib/supabase/client`, `select('*').in('id', ids)`, `document`/`setTimeout`), créée à la demande ; jamais appelée à l'import.

- [ ] **Step 1: Tests d'abord** (`lib/card-art-poll.test.ts`, dépendances injectées et horloge fournie par le test) : (a) `scheduleDelay` : `[1800,2500,3500,5000,7000]` aux tentatives 0, 4, 5, 99 → 1800, 7000, 7000, 7000 ; (b) deux abonnés au même instant → une seule requête avec les deux ids, puis une seule par échéance ; (c) sur 25 000 ms avec deux cartes jamais prêtes et `PENDING_SCHEDULE` : au plus 7 appels à `fetchCards` ; (d) un abonné dont la ligne contient `image_url_base` reçoit `onCard` puis `onReady` une fois, sort du groupe (les requêtes suivantes ne contiennent plus son id) ; (e) délai écoulé → `onReady` une fois, sans requête supplémentaire pour cet abonné ; (f) `isHidden()` vrai : aucune requête, le temps caché ne compte pas dans `timeoutMs` ; au `onVisibilityChange` de retour : une requête immédiate puis la cadence reprend ; (g) le dernier abonné qui se désabonne efface le minuteur (aucun appel de `fetchCards` ensuite) ; monter, démonter, remonter : une seule file de requêtes ; (h) `fetchCards` rejette : `console.error` appelé, le sondage continue à l'échéance suivante ; (i) carte absente de la réponse : `onCard(null)`, l'autre carte inchangée, aucune exception ; (j) un abonnement tardif déclenche une requête immédiate (groupée avec les ids en cours) sans attendre la prochaine échéance.
- [ ] **Step 2: Lancer** `npx vitest run lib/card-art-poll.test.ts` ; attendu : échec (module absent).
- [ ] **Step 3: Implémenter** `lib/card-art-poll.ts` (en-tête qui explique le pourquoi : requêtes par carte, 16 par visite, regroupement et pause) ; le type `Card` vient de `@/types`. Le groupement d'un même rendu s'obtient en différant d'une micro-tâche la requête immédiate d'un abonnement (les abonnements de la même passe de rendu partent ensemble).
- [ ] **Step 4: Relancer** `npx vitest run lib/card-art-poll.test.ts` ; `npx tsc --noEmit` ; `npx eslint lib`.
- [ ] **Step 5: Commit** `perf: sondeur groupé et à ralentissement pour les illustrations (#154)`.

---

### Task 2: `useCardImagePoll` sur le sondeur, reveal à cadence constante

**Files:**
- Modify: `components/card/useCardImagePoll.ts`, `components/card/useCardImagePoll.test.ts`, `components/atelier/useRevealArt.ts` (et son test si l'appel change), `CLAUDE.md` et `components/card/CLAUDE.md` (paragraphes sur `useCardImagePoll`/`PendingCardArt`/reveal)

**Interfaces:**
- Consumes: Task 1 (`getCardArtPoller`, `PENDING_SCHEDULE`, `REVEAL_SCHEDULE`).
- Produces: `useCardImagePoll(cardId: string | null, opts?: { timeoutMs?: number; schedule?: readonly number[] })` (nouvelle option `schedule`, défaut `PENDING_SCHEDULE`) ; `useRevealArt` passe `schedule: REVEAL_SCHEDULE`.

- [ ] **Step 1: Tests d'abord** : adapter `useCardImagePoll.test.ts` pour mocker `@/lib/card-art-poll` (ou injecter un sondeur) et vérifier : l'abonnement avec `cardId`, `timeoutMs` (25 000 par défaut) et `schedule` (par défaut `PENDING_SCHEDULE`) ; `card` mis à jour par `onCard` ; `ready` vrai à `onReady` ; `skip()` met `ready` à vrai et se désabonne ; changement de `cardId` = désabonnement puis nouvel abonnement et état remis à zéro pendant le rendu ; `cardId` nul = aucun abonnement ; un test de `useRevealArt` : la cadence demandée est `REVEAL_SCHEDULE` et le plafond `REVEAL_ART_TIMEOUT_MS` ; un test de bout en bout sans mock du sondeur (client Supabase mocké, horloge simulée) : deux `PendingCardArt` sans illustration pendant 25 s déclenchent au plus 7 requêtes `in`.
- [ ] **Step 2: Lancer** `npx vitest run components/card/useCardImagePoll.test.ts components/atelier/useRevealArt.test.ts` ; attendu : échec.
- [ ] **Step 3: Réécrire `useCardImagePoll`** : mêmes sorties, mêmes exports (`IMAGE_POLL_INTERVAL_MS` reste exporté, valeur 1800), l'effet s'abonne et renvoie le désabonnement ; l'état dérivé se réinitialise pendant le rendu comme aujourd'hui ; plus aucun appel direct à `createClient()` dans le hook. `useRevealArt` passe `schedule: REVEAL_SCHEDULE`.
- [ ] **Step 4: Vérifier** : `npx vitest run components lib/card-art-poll.test.ts` (relancer isolément un fichier qui time-out sous charge ; `ReferentielsClient` « interrupteur au clavier » est instable en local et sans rapport), `npx tsc --noEmit`, `npx eslint components lib`.
- [ ] **Step 5: Documenter** : `CLAUDE.md` (une phrase : sondage groupé, ralenti, en pause hors onglet visible, reveal à 1,8 s ; la règle « jamais un `select` par carte ») et `components/card/CLAUDE.md` (`PendingCardArt`, `useCardImagePoll`).
- [ ] **Step 6: Commit** `perf: useCardImagePoll sur le sondeur groupé, reveal à cadence constante (#154)`.
