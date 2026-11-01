# Perf #154, PR 4 — ouverture de l'inspecteur — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser `inert` sur le reste de la page une image après l'ouverture d'un dialogue, pour retirer ~130 ms de la première image de l'inspecteur, sans rien changer à l'accessibilité observable.

**Architecture:** `components/ui/dialog-stack.ts` garde sa pile ; seule la pose d'`inert` (`applyInert`) est planifiée après la première image, le retrait reste synchrone ; l'outillage de mesure est versionné.

**Tech Stack:** TypeScript strict, React 19, Vitest (horloge simulée), jsdom (sans `requestAnimationFrame` réel).

**Spec:** `docs/superpowers/specs/2026-11-01-perf-154-pr4-inspecteur-design.md`.

## Global Constraints

- Communication et textes en français ; code, commits, noms en anglais ; commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, jamais sur `main`.
- Contrat de `dialog-stack` à conserver (voir CLAUDE.md « Dialogues modaux = `Dialog` + pile `dialog-stack` ») : tout enfant direct de `body` qui n'est pas le dialogue du dessus reçoit `inert`, sauf `[data-dialog-exempt]` et `<nextjs-portal>` ; seuls les éléments sur lesquels la pile a posé `inert` sont retirés ; verrou de scroll à compteur ; `data-modal-open` sur `<html>` tant qu'un dialogue est empilé (posé et retiré **de façon synchrone**, comme aujourd'hui) ; Échap en un seul écouteur sur `window`.
- La **pose** d'`inert` est différée d'une image : callback `requestAnimationFrame` puis `setTimeout(…, 0)` (la pose a lieu après la peinture de l'image qui suit l'ouverture) ; le **retrait** reste synchrone ; une pose en attente est annulée si la pile se vide avant son exécution ; plusieurs ouvertures avant l'exécution ne planifient qu'une seule pose ; au moment de l'exécution, le dialogue « du dessus » est recalculé (jamais l'état de l'ouverture).
- jsdom : `requestAnimationFrame` existe (setTimeout 16 ms) mais l'horloge des tests est simulée : `vi.useFakeTimers()` avec `toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']` ; `fireEvent` plutôt que `userEvent` avec les faux timers. Les tests existants qui lisent `inert` juste après l'ouverture doivent avancer les minuteurs (ou attendre) : les adapter, jamais les affaiblir.
- Aucun serveur, aucun e2e, aucun build par les sous-agents. `npm ci` est fait dans le worktree. Le lead mesure.
- CLAUDE.md est un critère de merge (lignes très longues : `Edit` ciblés, `git diff --stat`).

## Review Focus

- Dialogue ouvert puis fermé avant la première image (double clic, Échap immédiat) : aucun `inert` résiduel sur `body > *`, aucune pose après la fermeture.
- Deux dialogues empilés dans la même image (inspecteur puis confirmation) : à l'exécution, seul le dialogue du dessus est interactif, et l'inspecteur dessous devient inerte comme avant.
- Fermeture du dialogue du dessus avec un dialogue dessous : retrait synchrone de l'inertie du dialogue dessous (comportement actuel).
- Un enfant de `body` ajouté pendant l'attente (toast, portail) : traité à l'exécution comme aujourd'hui (inerte sauf exemption).
- StrictMode (monter, démonter, remonter) : pas de pose orpheline ni de double planification.

---

### Task 1: Pose d'`inert` différée dans `dialog-stack`

**Files:**
- Modify: `components/ui/dialog-stack.ts`, `components/ui/dialog-stack.test.ts`, `components/ui/Dialog.test.tsx` et tout test qui lit `inert` juste après une ouverture (`grep -rn "inert" components lib app --include=*.test.ts --include=*.test.tsx`), `CLAUDE.md` (paragraphe « Dialogues modaux » : une phrase)
- Create: `scripts/perf/trace-inspector.mjs` est déjà copié (non suivi) : le relire, le commiter, et documenter ses modes dans `scripts/perf/README.md`

**Interfaces:**
- Consumes: l'API actuelle de `dialog-stack` (lire le fichier : `pushDialog`/`removeDialog` ou équivalents, `lockScroll`, `unlockScroll`). **Aucune signature publique ne change.**
- Produces: la pose d'`inert` planifiée ; un export de test facultatif `flushInertForTests()` n'est PAS souhaité (les tests avancent l'horloge simulée).

- [ ] **Step 1: Tests d'abord** (`dialog-stack.test.ts`, horloge simulée) : (a) après l'empilement d'un dialogue, `inert` n'est PAS encore posé sur les enfants de `body` ; après avancement de l'horloge d'une image (`vi.advanceTimersByTime(40)`), il l'est, sauf sur le dialogue, les exemptés et `<nextjs-portal>` ; (b) `data-modal-open` est posé **immédiatement** ; (c) dépiler avant l'exécution : aucune pose ensuite, aucun `inert` résiduel ; (d) dépiler après la pose : `inert` retiré **immédiatement**, sans avancer l'horloge ; (e) deux empilements dans la même image : une seule pose, et seul le dialogue du dessus reste interactif ; (f) un enfant de `body` ajouté pendant l'attente devient inerte à l'exécution ; (g) empiler, dépiler, empiler (StrictMode) : une seule pose, pas d'`inert` après la dernière fermeture. Adapter les tests existants (`Dialog.test.tsx`, `ConfirmDialog.test.tsx`, `CardInspector.test.tsx`, `PhotoViewer.test.tsx`, etc.) qui lisent `inert` juste après l'ouverture.
- [ ] **Step 2: Lancer** `npx vitest run components/ui/dialog-stack.test.ts` ; attendu : échec.
- [ ] **Step 3: Implémenter** : `applyInert` planifie une seule pose différée (`requestAnimationFrame` puis `setTimeout(0)`, handles conservés, annulation quand la pile est vide) ; le retrait d'`inert` (pile vide ou élément devenu le dessus) et `data-modal-open` restent synchrones ; commentaire d'en-tête qui explique le pourquoi (poser `inert` sur ~26 enfants de `body` invalide le style de toute la salle : ≈ 130 ms de la première image mesurés).
- [ ] **Step 4: Vérifier** : `npx vitest run components lib app` (relancer isolément un fichier qui time-out sous charge ; `ReferentielsClient` « interrupteur au clavier » est instable en local et sans rapport), `npx tsc --noEmit`, `npx eslint components lib scripts/perf`.
- [ ] **Step 5: Documenter** : `CLAUDE.md` (« Dialogues modaux » : pose d'`inert` différée d'une image, retrait synchrone, pourquoi et mesure) ; `scripts/perf/README.md` (section `trace-inspector.mjs` : usage, `--runs`, `--trace` et `--invalidations` (fausse l'INP), `--css`/`--init`, mode A/B entrelacé `--ab`/`--ab-init`/`--pairs`, pourquoi seules les paires entrelacées sont fiables).
- [ ] **Step 6: Commit** `perf: inert posé une image après l'ouverture d'un dialogue (#154)` (le script et son README dans un second commit `chore: trace-inspector, profil et A/B entrelacé de l'ouverture de l'inspecteur (#154)`).
