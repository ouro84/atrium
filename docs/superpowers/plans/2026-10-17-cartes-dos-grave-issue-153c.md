# Cartes : dos gravé (issue #153, PR c) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner aux cartes un vrai dos, commun à toutes, gravé dans la pierre (filet pourpre, logo Atrium), qui garde le lore des stades dans un cartouche central, à la place du verso nu de l'inspecteur et du plein écran.

**Architecture:** Un composant `CardBack` (+ CSS Module) rend toute la face arrière ; il reprend la logique de lore aujourd'hui dupliquée dans `CardInspector.tsx` et `CardFullscreen.tsx` (`isStageReachable`/`isStageUnlocked`). Les deux faces arrière l'utilisent ; leurs styles `.back`/`.backLore` se réduisent au retournement 3D. Le dos est un objet physique : jetons fixes `card-*`, identique en jour et en nuit (changement de règle : le verso suivait jusqu'ici le thème).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules (container queries), Vitest + Testing Library.

**Spec:** issue #153 (tâche « Dos de carte au verso ») · décision du grilling (2026-10-17) : **dos gravé commun avec le lore des stades conservé, première proposition, itérée après revue visuelle** · audit #152 (« Verso nu : surface blanche et lore déjà vu ; reco : un vrai dos de carte ») · maquette de la matière SR (pierre) : `C:\Users\Arnaud\AppData\Local\Temp\claude\C--Users-Arnaud-Documents-Claude-Projects-Atrium\4af68a33-dde6-411a-a6e3-7483c4d8b07d\scratchpad\maquette\cartes.html` lignes 160-167 · plan PR a (`docs/superpowers/plans/2026-10-17-cartes-gabarit-matieres-issue-153a.md` : jetons `card-stone-*`, `card-ink`, `card-muted`, texture `stone.png`, `texturePlacementStyle`).

**Prérequis :** la PR a est mergée sur `main` ; brancher depuis `main` à jour. La PR b est développée en parallèle (elle touche le recto de `CardInspector`/`CardFullscreen` ; cette PR ne touche que leur face arrière).

**Décisions :**
- **Dos commun** à toutes les cartes (pas de couleur de type, pas de rareté) : pierre polie (`card-stone-hi → card-stone-lo` + `stone.png` en `multiply`, placement fixe `texturePlacementStyle('card-back')`), double filet intérieur (pourpre fixe + gravure claire), logo Atrium en pourpre gravé en haut, mot « ATRIUM » en Cinzel espacé dessous, cartouche central creusé (ombre intérieure) avec le lore.
- **Lore conservé, logique inchangée** : paragraphe Base toujours ; Nv. 1 et Nv. 2 seulement si le stade est atteignable (`isStageReachable`) ; texte réel si débloqué (`isStageUnlocked`), sinon « Verrouillé — atteins le niveau 1. » / « … niveau 2. » (textes exacts, testés). Chaque paragraphe est précédé de son libellé de stade (`STAGE_LABELS`) en petites capitales.
- **Débordement** : chaque lore est clampé visuellement (3 lignes sous 260 px de largeur de carte, 6 au-delà, via `@container`) ; le texte complet reste dans le DOM (lu par les lecteurs d'écran quand le verso est visible).
- **Recto fixe étendu au dos** : nouveau jeton fixe `--color-card-back-accent: oklch(0.4 0.15 350)` (la pourpre jour, figée) ; aucun jeton de thème (`ink`, `muted`, `surface`, `void`, `primary`) dans `CardBack.module.css`.
- **Première proposition** : le coordinateur fera des captures et l'utilisateur itérera. Garder les valeurs de composition (taille du logo, position du cartouche, épaisseur des filets) dans des variables CSS en tête de `.back` pour que l'itération ne touche qu'au CSS.

## Global Constraints

- Branche `feat/cartes-153c` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.**
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-17-cartes-dos-grave-issue-153c.md`) et le commiter avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide.
- **Couleurs : jetons uniquement** (aucun `oklch(`, hex, `rgb`, `white`, `black` littéral dans `CardBack.module.css` ; `color-mix` de jetons autorisé). Nouveau jeton dans le bloc `@theme static` de `app/globals.css`, groupe des jetons fixes.
- **Ne pas toucher** : le recto (`CardBase.*`), l'aperçu recto et le plein écran recto (PR b en parallèle), le bouton « Retourner la carte » (`aria-pressed`, libellés « Retourner »/« Revenir »), le geste de swipe de `CardFullscreen`, `components/profil/**`.
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local.** Aucune écriture en base, aucun appel payant. Ne jamais copier `.env.local` dans le worktree.

## Review Focus

- **Projet de 3 quêtes** (nv1 et nv2 inatteignables) : seul le lore de base, sans libellés Nv. 1/Nv. 2 → test Task 1 (repris des tests existants #89).
- **Lore très long** (lore LLM de 400 caractères) dans l'aperçu de 200 px : le cartouche ne déborde pas de la carte → clamp en CSS, test textuel Task 1 (règle `-webkit-line-clamp` présente sous `@container`) ; rendu sur capture.
- **Nuit** : le dos ne change pas → test textuel (aucun jeton de thème, aucune règle `data-theme`/`prefers-color-scheme`).
- **Verso masqué** : la face arrière garde `aria-hidden` quand la carte n'est pas retournée (inchangé, porté par le wrapper des deux composants) → tests existants de `CardInspector`/`CardFullscreen` verts sans modification.

---

### Task 1: Composant `CardBack`

**Files:**
- Create: `components/card/CardBack.tsx`, `components/card/CardBack.module.css`, `components/card/CardBack.test.tsx`
- Modify: `app/globals.css` (jeton `--color-card-back-accent`), `lib/__tests__/design-contrast.test.ts` (`FIXED_TEXT_PAIRS` : `['card-back-accent', 'card-stone-hi']`, `['card-ink', 'card-stone-hi']`, `['card-muted', 'card-stone-hi']`)

**Interfaces:**
- Consumes: `isStageReachable(stage, questsTotal)`, `isStageUnlocked(stage, questsCompleted)` de `lib/card-evolution` ; `STAGE_LABELS` de `@/components/card/CardBase` ; `LOGO_PATH`, `LOGO_VIEW_BOX` de `components/ui/logo-path.ts` ; `texturePlacementStyle` de `lib/texture-placement.ts`.
- Produces: `export function CardBack({ card, questsCompleted, questsTotal }: { card: Pick<Card, 'lore_base' | 'lore_nv1' | 'lore_nv2'>; questsCompleted: number; questsTotal: number }): JSX.Element` — racine `div.back` (remplit son parent : `position: absolute; inset: 0`, `container-type: inline-size`, `border-radius: 4.6cqi`), logo `svg` `aria-hidden`, `p` de lore avec leur libellé.

- [ ] **Step 1 : tests** — `CardBack.test.tsx` :

```ts
const card = { lore_base: 'Lore base', lore_nv1: 'Lore un', lore_nv2: 'Lore deux' };

it('3 quêtes au total : seul le lore de base', () => {
  render(<CardBack card={card} questsCompleted={3} questsTotal={3} />);
  expect(screen.getByText('Lore base')).toBeInTheDocument();
  expect(screen.queryByText('Nv. 1')).not.toBeInTheDocument();
  expect(screen.queryByText(/Verrouillé/)).not.toBeInTheDocument();
});
it('6 quêtes, 0 cochée : Nv. 1 verrouillé, pas de Nv. 2', () => {
  render(<CardBack card={card} questsCompleted={0} questsTotal={6} />);
  expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
  expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
});
it('12 quêtes, 4 cochées : vrai lore nv1, nv2 verrouillé', () => {
  render(<CardBack card={card} questsCompleted={4} questsTotal={12} />);
  expect(screen.getByText('Lore un')).toBeInTheDocument();
  expect(screen.getByText('Verrouillé — atteins le niveau 2.')).toBeInTheDocument();
});
it('nv1 débloqué sans lore_nv1 : repli sur lore_base (comme aujourd’hui)', () => {
  render(<CardBack card={{ ...card, lore_nv1: null }} questsCompleted={4} questsTotal={6} />);
  expect(screen.getAllByText('Lore base')).toHaveLength(2);
});
it('logo décoratif', () => {
  const { container } = render(<CardBack card={card} questsCompleted={0} questsTotal={3} />);
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});
```

et un test textuel sur `CardBack.module.css`, appliqué au CSS **sans commentaires** (`raw.replace(/\/\*[\s\S]*?\*\//g, '')`, sinon « #89 » ou « data-theme » cités en commentaire font échouer les regex) : aucune couleur littérale (même regex que la PR a), aucun `var(--color-(ink|muted|surface|void|primary)\b`, aucun `data-theme`/`prefers-color-scheme`, présence de `-webkit-line-clamp` dans un bloc `@container`.

Repli nv2 : `lore_nv2 ?? lore_nv1 ?? lore_base` (comportement actuel de `CardInspector.tsx:465`).

- [ ] **Step 2 : lancer** `npx vitest run components/card/CardBack.test.tsx lib/__tests__/design-contrast.test.ts` → FAIL.
- [ ] **Step 3 : implémenter** selon **Décisions**. Style inline : `texturePlacementStyle()` renvoie un `Record<'--tex-x' | …, string>` qui ne s'assigne pas à `CSSProperties` ; reprendre le patron `interface CardStyle extends CSSProperties` de `CardBase.tsx`. Le dos remplit sa face (le plein écran fait 340 px quand le recto plafonne à 320 px : écart existant, laissé à #195, ne pas le corriger ici). Variables de composition en tête de `.back` : `--back-logo-size: 26cqi`, `--back-logo-top: 9cqi`, `--back-cartouche-top: 46cqi`, `--back-rule: max(1px, .5cqi)`. Tailles de texte : libellés `max(9px, 3cqi)` Cinzel `letter-spacing: .14em`, lore `max(10px, 3.6cqi)` italique `card-ink`, verrouillé `card-muted`. Ombres de gravure en `color-mix` de `card-ink` et `card-stone-hi`.
- [ ] **Step 4 : lancer** → PASS.
- [ ] **Step 5 : commit** `feat: dos de carte gravé (#153)`.

### Task 2: Brancher `CardBack` dans l'inspecteur et le plein écran

**Files:**
- Modify: `components/card/CardInspector.tsx:456-469` (contenu de la face arrière), `components/card/CardInspector.module.css` (`.back` réduit à `transform: rotateY(180deg)` + `border-radius` ; `.backLore`, `.backLoreLocked` supprimés)
- Modify: `components/card/CardFullscreen.tsx` (face arrière, même remplacement), `components/card/CardFullscreen.module.css` (idem)
- Test: `components/card/CardInspector.test.tsx`, `components/card/CardFullscreen.test.tsx`, `components/card/a11y.test.tsx` (doivent passer **sans modification**)

**Interfaces:**
- Consumes: `CardBack` (Task 1).

- [ ] **Step 1 :** remplacer, dans les deux composants, les trois paragraphes de lore de la face arrière par `<CardBack card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} />`, le wrapper (`div.face.back` + `aria-hidden={!flipped}`) restant identique. Supprimer les imports devenus inutiles.
- [ ] **Step 2 : lancer** `npx vitest run components/card/` → PASS (les tests « lore du verso verrouillé (#89) » des deux composants passent tels quels).
- [ ] **Step 3 : commit** `refactor: verso de l'inspecteur et du plein écran via CardBack (#153)`.

### Task 3: Card-lab et documentation

**Files:**
- Modify: `components/dev/CardLabClient.tsx`, `components/dev/CardLabClient.test.tsx` (case « Montrer le dos » : la matrice rend `CardBack` à la place de `CardBase`, avec un projet de 12 quêtes dont 4 cochées)
- Modify: `DESIGN.md` §5 « CardInspector verso » (dos gravé commun, fixe jour/nuit, lore clampé), `components/card/CLAUDE.md` (entrée « Recto de carte = objet physique » : le verso ne suit plus le thème ; `CardBack` porte la logique de lore #89 pour les deux faces arrière), `CLAUDE.md` racine (paragraphe « Couleurs » : jeton `card-back-accent`)

- [ ] **Step 1 : test** — cocher « Montrer le dos » → 24 dos rendus (`getAllByText('ATRIUM')` ou un `data-testid` posé sur `.back`), aucun `article`.
- [ ] **Step 2 : lancer** → FAIL, **implémenter**, relancer → PASS.
- [ ] **Step 3 : vérifications** — `npm run test:run`, `npm run lint`, `npx tsc --noEmit` → verts.
- [ ] **Step 4 : commit** `feat: dos de carte dans le card-lab (#153)` puis `docs: dos gravé des cartes (#153)`.

## Rapport final attendu

Commits (hash + message), résultats tests/lint/tsc, écarts au plan, et points à vérifier sur capture : dos dans l'aperçu de 200 px et en plein écran, lore long, carte de 3 quêtes, jour et nuit.
