# Salles, PR 1 « Exposition » (#190) — plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, tâche par tâche. Les étapes utilisent des cases `- [ ]` pour le suivi.

**Objectif :** l'Exposition devient une salle : cinq emplacements sous leur projecteur (passe-partout en carton, lampe, fiche « assoupie » à la place du `saturate-50`), un cartel de papier sous chaque carte qui porte la prochaine quête **cochable sans ouvrir l'inspecteur**, un carrousel à une carte courante sur téléphone avec flèches et pastilles, le bandeau « Prochaines quêtes » devenu tiroir mobile, « Remiser » rangé dans le menu ⋯ du cartel, un état vide dont le lien mène à l'Atelier quand la Réserve est vide aussi.

**Architecture :** composants propres sous `components/salle/exposition/` (CSS Modules pour lumière et matière, Tailwind pour la mise en page, jetons `--color-mat-*`) : `Lamp`, `Mount` (passe-partout + lampe + fiche), `Cartel`, `NextQuestsSheet`, `CarouselNav` + `useCarousel`, `FreeSlot`. `components/card/ExpositionClient.tsx` **reste à sa place** (importé par `app/exposition/page.tsx` et par quatre fichiers de test) et compose ces briques dans `RoomShell` / `RoomHead` (0b) ; les cartes sont le vrai `CardBase` via `PendingCardArt`, jamais redessiné. La logique pure (visée des lampes, respiration, arithmétique du carrousel, texte du toast) vit dans `lib/`.

**Tech stack :** Next.js 16 App Router (build webpack), React 19.2, TypeScript strict, Tailwind v4, CSS Modules, Vitest 4 + Testing Library (jsdom), Playwright.

**Spec :** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3, §4, §6, §7, §8) ; issue #190 (`gh issue view 190`) ; RG-01, RG-02, RG-06, RG-21, RG-22 (`SPECS_FONCTIONNELLES.md`), `docs/features/prochaines-quetes.md`, `docs/features/cartes-assoupies.md`. **Prototype, non suivi par git : lire par chemin absolu, ne rien copier tel quel** — `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/exposition.html` (DOM `.hang > .slot > article.piece > .mount [lampe .scallop + .crown, .slip, .mat, .bevel, img.card] + .tag`, `.pager`, `.where-row`, `.sheet`, 7 états) ; `salles.css` du même dossier : §10 Passe-partout 586-610, §10 bis Lampe 617-655, assoupie `.mount.is-off` 646-667 et `.slip` 668-681, rareté 685-689, coche 692-697, cartel 700-756 ; `common.js` : `lamp()` 257, toast 168, menus 187-203. Boucle 12 : le soleil du tilleul n'est **pas** utilisé en Exposition (elle garde ses couronnes).

## Global Constraints

- Sous-agent Sonnet en worktree isolé, branche `feat/salles-1-exposition` depuis `main` à jour **après le merge de 0c** (donc 0a, 0b et 0c fusionnées ; ordre de fusion : 0a, 0b, 0c, puis 1, 4 et 5 en parallèle ; sinon s'arrêter et le signaler). Cette PR dépend de 0c pour `QuestActionsMenu` (`ariaLabel` d'entrée). `npm ci` si `node_modules` manque ; ne jamais copier `.env.local` dans un commit. **Jamais de commit sur `main`, PAS de push**, aucune écriture en base par l'exécutant, aucun appel payant, **pas de Playwright e2e en local** (les specs tournent en CI). Seule exception : l'**étape de mesure bloquante** de la Tâche 8 (`measure-idle.mjs`, voir ses conditions).
- TDD : test rouge, code, vert, commit. Commits en anglais, `type: description`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Ne jamais contourner un hook.
- Contrat de la brique commune (spec §6), lu dans les plans 0a, 0b et 0c : on **consomme** `RoomShell({ salle, air?, children })`, `RoomHead({ title, meta?, children?, className? })`, `Air({ zones })`, `AirZone` (dont `desktop?: null`, 0b), `airBudgetWarnings` et `countVisibleZones` (`lib/salle-air.ts`), `QuestActionsMenu` et `QuestMenuItem` tels que 0c les livre (`ariaLabel?`, `triggerClassName?` sur le menu ; `tone?`, `ariaLabel?` sur l'entrée : **cette PR ne modifie pas `QuestActionsMenu.tsx`**), `Grain({ id, kind, className? })`, `fnv1a` et `mulberry32` (`lib/texture-placement.ts`), `Button` restylé, `ToastProvider` restylé, les jetons `--color-mat-*` (dont `ambient`) et les variables `--mat-scallop-opacity`, `--mat-crown-hi`.
  - **Aucun autre nom n'est inventé.** Le jour/nuit atteint les lampes par **`--air-day` et `--air-night`** (0b : mot-clé `display`, `block` / `none`, posés dans `:root` et dans les deux blocs nuit) ; si ces deux variables manquent, s'arrêter et le signaler.
  - Si un nom lu dans 0a/0b/0c diffère de ce plan, adapter le plan à ce qui est fusionné et le dire dans le compte rendu ; ne rien recréer.
- Tout est jeton : pas de hex, `oklch()` littéral, `bg-white`, `dark:` dans un composant ; **aucun composant ni CSS Module ne lit `data-theme` ni `prefers-color-scheme`** (le jour/nuit passe par les valeurs des jetons) ; les deux blocs nuit de `app/globals.css` restent textuellement identiques et hors `@layer`. Ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*`. `body` garde `background-color: var(--color-void)`.
- **Idle (spec §3, §6)** : n'animer que `opacity`, `translate`, `rotate`, `scale` ; jamais `filter`, `backdrop-filter`, `mix-blend-mode` sur une règle qui porte une `animation` ; **keyframes en littéral, sans `var()`** ; chaque module qui anime porte un bloc `@media (prefers-reduced-motion: reduce)` qui **fige la lumière à ≈ 85 % de la crête** (jamais éteinte) ; **aucune couche animée dans un `article` ni sur du texte** (`e2e/card-rarity-visuals.spec.ts` compte les animations infinies dans `main article`) : lampes, couronnes et fiches sont des **frères** du `CardBase`, et le montage n'est **pas** un `<article>`. **Budget** : ≤ 3 couches animées sur téléphone, 6 sur bureau, couronnes comprises.
- Aucun `data-rarity`, `data-stage`, `data-shine`, `data-status` hors de `CardBase` : `e2e/smoke.spec.ts:90` cible `[role="list"] li [data-rarity="ur"]` et `.first()` doit tomber sur l'`article`. Les attributs du montage s'appellent `data-mat`, `data-dormant`, `data-current`.
- **Aucun texte dupliqué dans la salle** : beaucoup de specs font `page.getByText(nom)` en mode strict (`card-lifecycle`, `core-loop`, `card-fullscreen`, `journal`, `pantheon-stages`, `pending-card-art`). Le cartel n'affiche le titre du projet que si `origin_title` existe (sinon il omettrait `name_base`, déjà écrit par la carte) ; « Assoupie · N j » n'est écrit qu'**une fois** dans la grille (la fiche), le cartel dit « Lampe éteinte · une quête la rallume ». Aucun titre (`h2`) contenant « exposition » : `getByRole('heading', { name: 'Exposition' })` est une recherche par sous-chaîne (`e2e/isolation.spec.ts`).
- Noms accessibles à garder tels quels : `Cocher « {label} » — {projet}` (cartel **et** tiroir), `Actions : {nom}` (menu ⋯ de `QuestActionsMenu`), `Remiser {nom}` (désormais `menuitem`), `Prochaines quêtes` (bouton d'ouverture et dialogue), `Carte précédente` / `Carte suivante`. Zone de toasts : un seul `role="status"` « Notifications » ; **aucun autre `role="status"`** dans la salle chargée (`await screen.findByRole('status')` dans `ExpositionClient.test.tsx` en dépend) ; le repère « 1 / 5 » est un `<p aria-live="polite">` sans rôle.
- Sélecteurs : la grille reste un `<ul role="list">` dont les `li` directs sont les emplacements ; **la carte n'est jamais sous 220 px de large** (seuil du mode compact `max-width: 219.98px`), sur téléphone comme sur bureau ; les e2e comptent `main [role="list"] > li`.
- Tout modal passe par `Dialog` (couche `modal`), tout bouton par `Button` (`type="button"` par défaut), cibles ≥ 44 px, `aria-disabled` + garde dans `onClick` (jamais `disabled`) sur les boutons de coche (le focus ne doit pas partir sur `<body>`). Trois états UI : chargement (`loading.tsx`), erreur (`error.tsx`), vide.
- `app/exposition/page.tsx` garde `export const maxDuration = 300` (Server Actions de l'inspecteur : LLM 270 s, images 290 s). Aucune modification de `CardBase`, de `CardInspector` ni du schéma de base.
- Vérification finale : `npm run lint`, `npx tsc --noEmit`, `npx vitest run` verts ; `npm run build` passe ; `grep -oE "'url':'[^']*'" public/sw.js` ne gagne aucun fichier de `public/salles/` (précache inchangé).

## Review Focus

1. **Un seul emplacement, ou cinq cartes toutes assoupies.** Carrousel borné (flèches `aria-disabled` aux deux bouts, pastille unique, « 1 / 1 »), aucune couronne animée sur une carte assoupie, la fiche n'est jamais dupliquée. Tests : Tâches 2, 6, 8.
2. **Même action cochée depuis le cartel puis le tiroir ouvert** (état `pending` partagé, double tap inerte, « Annuler » encore valable tiroir fermé). Tests : Tâches 4, 5.
3. **Une carte quitte la salle** (Remiser, archivage) **pendant que le carrousel est sur la dernière** : l'index est borné, les pastilles se recalculent, la carte retenue le temps de sa célébration n'a ni menu ni coche. Tests : Tâches 6, 8.
4. **Réserve illisible ou clé `localStorage` héritée.** Le nombre de cartes de la Réserve absent (`undefined`) garde le lien vers la Réserve (jamais l'Atelier par défaut) ; la clé `atrium.nextQuests.open` restée dans un navigateur est ignorée sans erreur. Tests : Tâches 5, 8.
5. **Mouvement réduit, onglet masqué, lumière de l'autre thème.** Couronnes figées à 0,72 (nuit) et 0,85 (jour) sous `prefers-reduced-motion`, pause sous `html[data-idle="paused"]`, **la couche du thème absent est en `display: none` via `--air-day` / `--air-night`** (pas seulement transparente : une couche invisible animée coûte quand même). Tests : Tâches 1, 2.
6. **Air posé sous le contenu (spec §6) : idle mort sans qu'aucun test unitaire le voie** (zones masquées par les montages et le cartel opaques au téléphone, couronnes trop pâles au bureau). Attendu : la mesure bloquante de la Tâche 8 (étape 6) relève un écart d'images ≥ 1,5 sur 255 entre les fenêtres 0–5 s et 5–10 s et 60 images/s au bureau de jour sous CPU 4× ; sinon arrêt et signalement au lead (aucun repli codé sans ordre).

## Décisions (celles marquées « propriétaire » sont tranchées le 2026-10-21 et ne se rouvrent pas)

1. **Le bandeau disparaît du bureau** (redondant avec les cartels) ; sur téléphone c'est un tiroir `Dialog` fermé par défaut, ouvert par le bouton `Prochaines quêtes` de l'en-tête. Conséquence : `useNextQuestsOpen` (repli mémorisé) n'a plus de sens, il est **supprimé** avec sa clé `localStorage`, et RG-21 est réécrite (SPECS + fiche). *Propriétaire.*
2. **Une seule structure DOM**, carrousel sous 768 px et grille dès 768 px par CSS (`overflow-x` + `scroll-snap` ; `flex-wrap` centré à colonnes pilotées par container query). Colonnes : 2 dès un conteneur de 600 px, 3 dès 904 px, 5 dès 1448 px (`5 × 264 + 4 × 24 + 2 × 16` : la carte = emplacement − 44 px de passe-partout, soit ≥ 220 px). Entre les deux, la dernière rangée est centrée : **à 1440 px d'écran, 3 + 2 colonnes**. *Propriétaire.*
3. **Cinq emplacements toujours visibles dès 768 px** : les libres sont des `li` `aria-hidden` (« Emplacement libre », lampe fixe) ; sous 768 px le carrousel ne compte que les cartes.
4. **Pastilles** = un petit rond par carte, couleur du type, rempli à la proportion de quêtes cochées (`conic-gradient` statique), l'actuelle cerclée ; chaque pastille est un bouton de 44 px de zone cliquable. *Propriétaire.*
5. **Coche** : les traits de progression bougent tout de suite (optimiste) ; la pulsation de la couleur du type et le toast `Cochée : {label}` partent **après** la réponse serveur (règle #159 : pas de fausse célébration sur un refus). « Annuler » reste le contrat existant (5 s).
6. **Air** : trois zones `leaves` (jour), `lamp` et `motes` (nuit), **sur téléphone seulement** : chaque zone porte `desktop: null` (0b : retrait dès 768 px, symétrique de `mobile: null` ; `display: none` coupe aussi l'animation), et les zones passent par la prop `air` de `RoomShell`, sans enveloppe `md:hidden`. L'air reste **sous** le contenu (spec §6) ; la Tâche 8 le prouve par une mesure bloquante. **Aucune zone d'air sur bureau** : la lumière du bureau vit dans les couronnes des montages (jour : 5 carreaux moins les assoupies ; nuit : 3, comme la boucle 11). Budget : téléphone de jour 1 zone + 1 couronne = 2, de nuit 2 zones + 1 couronne = 3 ; bureau de jour 5 au plus, de nuit 3.

## Traitement de chaque état (spec §7)

| État | Rendu | Tâche |
|---|---|---|
| Nominal (1 à 5 cartes) | grille de montages (bureau) ou carrousel (téléphone), cartel par carte, emplacements libres `aria-hidden` dès 768 px | 8 |
| Assoupie (RG-22) | lampe absente, carton `board-off`, fiche `Assoupie · N j`, cartel « Lampe éteinte · une quête la rallume », **carte intacte** (ni voile, ni flou, ni désaturation) ; une coche la réveille à la revalidation serveur | 2, 8 |
| Cochée | traits de progression immédiats (optimiste), pulsation de la couleur du type et toast `Cochée : {label}` (+ `Annuler` 5 s) après la réponse serveur ; archivage ou montée de stade : célébration existante, pas de pulsation | 4, 8 |
| Vide | cinq emplacements libres sous leur lampe fixe, `<p>` `Ton exposition est vide.`, lien `Expose une carte depuis ta Réserve` | 8 |
| Vide + Réserve vide | même décor, texte `La Réserve est vide elle aussi`, lien `Ouvrir l’Atelier` vers `/atelier` (fin de l'impasse de `ExpositionClient.tsx:122`) | 8 |
| Réserve illisible | `reserveCount` absent : lien vers la Réserve, jamais l'Atelier | 8 |
| Chargement | `loading.tsx` : en-tête, cinq emplacements libres, `role="status"` `sr-only`, `aria-busy` | 7 |
| Erreur | `error.tsx` : `role="alert"`, `La salle n’a pas pu ouvrir`, `Réessayer`, erreur loggée | 7 |
| Image en attente | inchangé (`PendingCardArt` : la carte reste entière et cliquable) | 8 |
| Carte archivée « retenue » | montage et carte le temps de la célébration, **sans** menu ni case | 3, 8 |

## Zone d'air et budget d'idle

| Où | Couches animées | Total |
|---|---|---|
| Téléphone, jour | zone `leaves` + couronne de la carte courante (`sunCloudSoft`) | 2 |
| Téléphone, nuit | zones `lamp` et `motes` + couronne de la carte courante (`crownBreathe` + `crownDrift`) | 3 |
| Bureau, jour | 5 couronnes en `opacity` seule (`sunCloud`), 4 si une carte est assoupie ; **aucune** zone d'air | ≤ 5 |
| Bureau, nuit | 3 couronnes (indices 0, 2, 4 : `breathFor(i).night`) ; aucune zone d'air | 3 |

- Les zones d'air sont déclarées dans `components/salle/exposition/air.ts`, dans les marges et la bande de mur sous l'en-tête, **sous** le contenu (`--z-air` de 0b), jamais sur un recto ni sur du texte.
- Les emplacements libres, l'état vide et le chargement ne portent **aucune** couronne (lampe fixe) : la lumière « attend ».
- Les couronnes des cartes hors champ du carrousel sont en pause (`data-paused`, sous 768 px).
- Mesure : `scripts/salles/measure-idle.mjs` (0a), **étape bloquante de la Tâche 8** (étape 6), reprise en Tâche 10 ; cibles : écart d'images ≥ 1,5 sur 255 entre 0–5 s et 5–10 s, bureau de jour à 60 images/s sous CPU 4× ; l'Entrée n'est pas concernée.

## Ce qui n'est pas porté du prototype

- Les données de démo (`BASE`, créatures répétées, projets inventés, `5 sur 5` en dur), la rotation locale des quêtes (`c.quests.push(c.quests.shift())`) et le réveil local d'une assoupie : l'état vient du serveur.
- `D.shell`, la barre « régie », le sélecteur d'état, `idle.html`, `D.toast` (le `ToastProvider` fait foi), les menus `[data-menu]` (c'est `QuestActionsMenu`), le voile et la feuille maison (c'est `Dialog`), le `MutationObserver` de `grain()` (c'est `Grain`).
- Le placeholder `piece.ph` posé à la remise : la carte quitte la salle à la revalidation, le toast `Carte remisée en Réserve` suffit.
- Le texte d'intro `La salle d'honneur…` et la ligne `Salle d'honneur · 5 sur 5` : `RoomHead` garde `meta` = `{n}/5 cartes actives` (contrat `ExpositionClient.test.tsx` C-31) ; le texte d'intro est une question au propriétaire.
- Le dégradé de mur propre à la salle (`.wall::before` : `--lit`, `--fall`) : le mur est celui de `Wall` (0b).
- L'ombre du tilleul en bande sur bureau (retirée dès la boucle 11) et le soleil du tilleul de la boucle 12 : non repris.

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `components/salle/exposition/exposition-contract.test.ts` (créé) | Garde : fichiers, exports, jetons et variables de 0a/0b/0c dont dépend la PR | 1 |
| `lib/exposition-lamp.ts` (créé) | `lampAim`, `lampStyle`, `breathFor` purs | 1 |
| `lib/exposition-carousel.ts` (créé) | arithmétique du carrousel | 1 |
| `lib/next-quests.ts` | + `checkedToastMessage`, `checkAriaLabel` | 1 |
| `components/salle/exposition/Lamp.tsx`, `Lamp.module.css` (créés) | projecteur : feston de nuit, carreau de jour, couronnes | 2 |
| `components/salle/exposition/Mount.tsx`, `Mount.module.css`, `DormantSlip.tsx` (créés) | passe-partout par rareté, pulsation, fiche assoupie | 2 |
| `components/salle/exposition/exposition-css.test.ts` (créé) | garde textuelle de tous les modules CSS de la salle | 2 |
| `components/salle/exposition/Cartel.tsx`, `Cartel.module.css` (créés) | cartel : projet, prochaine quête, case, traits, menu ⋯ (consomme `QuestActionsMenu` de 0c, non modifié) | 3 |
| `components/card/useExpositionChecks.ts` | + `pulses`, toast nommé, réveil | 4 |
| `components/salle/exposition/NextQuestsSheet.tsx`, `.module.css`, `useHydrated.ts` (créés) | tiroir + bouton d'ouverture | 5 |
| `components/card/NextQuestsPanel.tsx`, `useNextQuestsOpen.ts` (+ tests) | **supprimés** | 5 |
| `components/salle/exposition/useCarousel.ts`, `CarouselNav.tsx`, `CarouselNav.module.css`, `Hang.module.css` (créés) | carrousel mobile et colonnes | 6 |
| `components/salle/exposition/air.ts`, `ExpositionLoading.tsx`, `ExpositionError.tsx`, `FreeSlot.tsx`, `FreeSlot.module.css` (créés) ; `app/exposition/loading.tsx`, `error.tsx` | air, états chargement et erreur, emplacement libre | 7 |
| `components/card/ExpositionClient.tsx`, `app/exposition/page.tsx` | assemblage, états vides, `reserveCount` | 8 |
| `e2e/helpers/exposition.ts`, `e2e/exposition-salle.spec.ts` (créés) + 9 specs existantes | contrats e2e | 9 |
| `docs/features/prochaines-quetes.md`, `cartes-assoupies.md`, `SPECS_FONCTIONNELLES.md`, `CLAUDE.md`, `components/card/CLAUDE.md`, `DESIGN.md` | docs | 10 |

## Contrats e2e et unitaires, un par un

| Contrat | Sort | Tâche |
|---|---|---|
| `e2e/next-quests.spec.ts` : bouton `Prochaines quêtes` + `aria-expanded`, région `Prochaines quêtes`, nom `Cocher « Étape 1 » — Projet bandeau`, statut `Notifications` contenant `Coché` | **adapté** : mobile, on ouvre le tiroir (`aria-expanded="false"` → `"true"`, attribut posé après hydratation) et on cible `getByRole('dialog', { name: 'Prochaines quêtes' })` ; nom des cases inchangé ; le toast `Cochée : Étape 1` contient toujours `Coché`. Le test bureau « replié par défaut, mémorisé » est **remplacé** par « coche depuis le cartel sans inspecteur » | 5, 9 |
| `e2e/dormant-cards.spec.ts` : `main [role="list"]`, `Assoupie · 20 j` à exactement 2 endroits | **gardé** : 1 dans la grille (la fiche), 1 dans le tiroir (une fois ouvert) ; `getByText(/Assoupie/)` à 0 après la coche ; `Remiser Projet ressorti` devient `Actions : Projet ressorti` visible | 8, 9 |
| `e2e/card-lifecycle.spec.ts` E-09b : aucun bouton `Supprimer` en Exposition ; E-07 : `Remiser {nom}` | E-09b **inchangé** ; E-07 : ouvrir `Actions : Bascule`, cliquer le `menuitem` `Remiser Bascule` | 3, 9 |
| `e2e/card-rarity-visuals.spec.ts` : `button /^Carte SR — /`, animations infinies dans `main article` = 0 | **gardé tel quel** (lampes hors `article`) ; un test neuf compte les animations hors `article` (≤ 6 bureau, ≤ 3 téléphone) | 2, 9 |
| `e2e/pending-card-art.spec.ts` | gardé, relancé (`PendingCardArt` intact) | 8 |
| `e2e/core-loop.spec.ts`, `e2e/quest-steps.spec.ts` : sélecteur `ul.grid` | **adapté** : `main [role="list"]` | 9 |
| `e2e/responsive.spec.ts` : carte compacte à 375 px, `main [role="list"] > li` | **adapté** : à 375 px la carte n'est plus compacte (≥ 220 px, règle du propriétaire) ; on garde « la seconde attaque reste entière » avec la garde inversée ; `main [role="list"] > li` inchangé | 9 |
| `e2e/touch-targets.spec.ts` : `Remiser` ≥ 44 px | **adapté** : ⋯, `menuitem` Remiser, case de coche, flèches, pastilles ≥ 44 × 44 | 9 |
| `e2e/isolation.spec.ts` : un seul heading `Exposition` | gardé (Tâche 8 : pas d'autre titre contenant « exposition ») | 8 |
| `ExpositionClient.test.tsx` (C-30 à C-33, #98, #102, D2, #110) | **adapté** (menu ⋯, lien Atelier) ; `.completed.test.tsx` **inchangé** ; `.dormant.test.tsx` **adapté** (`data-dormant`, plus de `saturate`) ; `.nextQuests.test.tsx` **adapté** (tiroir `dialog`) | 8 |
| `NextQuestsPanel.test.tsx` | **migré** vers `NextQuestsSheet.test.tsx` | 5 |
| `useNextQuestsOpen.test.ts` | **supprimé** avec le hook | 5 |
| `a11y.test.tsx` | inchangé (le gabarit de carte n'est pas touché), relancé | 8 |

---

### Task 1: Garde de contrat et logique pure

**Files:**
- Create: `components/salle/exposition/exposition-contract.test.ts`, `lib/exposition-lamp.ts`, `lib/exposition-lamp.test.ts`, `lib/exposition-carousel.ts`, `lib/exposition-carousel.test.ts`
- Modify: `lib/next-quests.ts`, `lib/next-quests.test.ts`

**Interfaces:**
- Consumes: `fnv1a(input: string): number`, `mulberry32(seed: number): () => number` (0a).
- Produces :
  - `lampAim(id: string): { lx: number; ls: number; lo: number }` (px, ratio, ratio) ; `lampStyle(id: string): Record<'--lx' | '--ls' | '--lo', string>`
  - `interface Breath { period: number; delay: number; night: boolean }` ; `breathFor(index: number): Breath` ; `BREATH_PERIODS: readonly number[]` = `[7.3, 8.9, 7.9, 9.7, 8.3]` (s)
  - `clampSlot(index: number, count: number): number` ; `slotFromScroll(scrollLeft: number, step: number, count: number): number` ; `slotScrollLeft(index: number, step: number, count: number): number` ; `stepSlot(current: number, delta: -1 | 1, count: number): number`
  - `checkedToastMessage(label: string, wakes?: string): string` ; `checkAriaLabel(label: string, projectLabel: string): string`

- [ ] **Step 1: Test de garde de contrat (rouge si 0b ou 0c n'est pas fusionnée).** `exposition-contract.test.ts` (Vitest, `node:fs`) vérifie :
  - les fichiers : `components/salle/{Wall,Air,RoomShell,RoomHead,Grain}.tsx`, `lib/salle-air.ts`, `lib/salle-grain.ts`, `scripts/salles/measure-idle.mjs`, `lib/__tests__/idle-budget.test.ts`
  - les exports : `lib/texture-placement.ts` → `fnv1a` et `mulberry32` ; `lib/salle-air.ts` → `airBudgetWarnings` et `countVisibleZones` (import dynamique, `typeof === 'function'`) ; `countVisibleZones([{ …zone, desktop: null }], 'desktop', 'day') === 0` (0b gère `desktop: null`)
  - 0c : `components/card/QuestActionsMenu.tsx` contient `ariaLabel` sur `QuestMenuItem` (lecture texte : `item.ariaLabel` ou équivalent) ; absent : s'arrêter, 0c n'est pas fusionnée
  - les lumières : `public/salles/lumiere/{scallop,crown,verriere,verriere-tilleul,verriere-tilleul-2}.webp` et `public/salles/tex/cloth-2.webp` existent
  - `app/globals.css` : chacun de `--color-mat-` + `board`, `board-core-lit`, `board-core-shade`, `board-backing`, `board-ur`, `board-ur-fillet`, `board-lr`, `board-lr-core`, `board-off`, `board-ur-off`, `board-lr-off`, `ambient`, `shadow-spot`, `shadow-sky`, `shadow`, `shadow-deep`, `rule`, `rule-strong` est déclaré ; `--mat-scallop-opacity` et `--mat-crown-hi` aussi ; `--air-day` et `--air-night` apparaissent **au moins trois fois chacun** (`:root`, `:root[data-theme="dark"]`, bloc `@media (prefers-color-scheme: dark)`)
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition/exposition-contract.test.ts`. Attendu : PASS une fois 0a, 0b et 0c fusionnées. S'il échoue sur un fichier, un export ou un jeton : **s'arrêter** et le signaler (le plan s'appuie sur ces noms), ne rien recréer.
- [ ] **Step 3: Tests rouges de la logique pure.**
  - `lib/exposition-lamp.test.ts` : (a) `lampAim(id)` déterministe ; sur 200 ids : `lx` entier dans `[-8, 8]`, `ls` dans `[0.95, 1.05]`, `lo` dans `[0.84, 1]`, au moins 10 valeurs de `lx` distinctes ; (b) `lampStyle` rend les trois variables en chaînes (`'-3px'`, `'1.012'`, `'0.9'`) ; (c) `breathFor(0).night === true`, `breathFor(1).night === false`, `breathFor(2).night === true` ; (d) les périodes de `BREATH_PERIODS`, ramenées en dixièmes de seconde, sont **premières entre elles deux à deux** ; chaque `delay` est négatif ; `breathFor(7)` est défini (modulo 5).
  - `lib/exposition-carousel.test.ts` : `clampSlot(5, 3) === 2`, `clampSlot(-1, 3) === 0`, `clampSlot(0, 0) === 0` ; `slotFromScroll(300, 150, 5) === 2`, `slotFromScroll(10, 0, 5) === 0` (pas nul), `slotFromScroll(9999, 150, 5) === 4` ; `slotScrollLeft(2, 150, 5) === 300` et borné à `count - 1` ; `stepSlot(0, -1, 5) === 0`, `stepSlot(4, 1, 5) === 4`, `stepSlot(2, 1, 5) === 3`.
  - `lib/next-quests.test.ts` : `checkedToastMessage('Poncer les murs') === 'Cochée : Poncer les murs'` ; avec `wakes` `'Alpha'` : `'Cochée : Poncer les murs — la lumière se rallume sur Alpha'` ; `checkAriaLabel('Étape 1', 'Projet bandeau') === 'Cocher « Étape 1 » — Projet bandeau'` (texte identique à l'actuel `NextQuestsPanel.tsx:75`).
- [ ] **Step 4: Implémenter** les trois modules. `lampAim` : `mulberry32(fnv1a('lamp-' + id))`, trois tirages successifs (`lx = Math.round((r1 - 0.5) * 16)`, `ls = 0.95 + r2 * 0.1`, `lo = 0.84 + r3 * 0.16`, `ls` à trois décimales) ; `breathFor` : table de périodes ci-dessus, délais `[-1.1, -4.2, -2.7, -6, -3.3]`, `night = index % 2 === 0`.
- [ ] **Step 5: Lancer** `npx vitest run lib/exposition-lamp.test.ts lib/exposition-carousel.test.ts lib/next-quests.test.ts components/salle/exposition` — PASS.
- [ ] **Step 6: Commit** — `feat: exposition lamp aim, carousel math and toast text (#190)`.

---

### Task 2: Lampe, passe-partout, fiche assoupie

**Files:**
- Create: `components/salle/exposition/Lamp.tsx`, `Lamp.module.css`, `Mount.tsx`, `Mount.module.css`, `DormantSlip.tsx`, `exposition-css.test.ts`, `Lamp.test.tsx`, `Mount.test.tsx`

**Interfaces:**
- Consumes: `lampStyle`, `breathFor` (T1) ; `Grain` (0a) ; `TYPE_COLOR_VAR`, `TYPE_INK_VAR` (`components/card/CardBase.tsx`) ; `dormantLabel` (`lib/dormancy.ts`) ; `Card['rarity']`, `Card['type']`.
- Produces :
  - `Lamp({ id, index, still = false, paused = false }: { id: string; index: number; still?: boolean; paused?: boolean })` : `<span data-lamp aria-hidden="true" style={lampStyle(id)}>` qui contient :
    - `span[data-part="spot"]` : feston de nuit (`scallop.webp`), `display: var(--air-night)`
    - `span[data-part="sun"]` : carreau de jour (`verriere.webp` doublé), `display: var(--air-day)`
    - sauf `still` : `span[data-crown="sun"]` (jour, tous les indices) et `span[data-crown="night"]` (seulement si `breathFor(index).night`) ; `data-paused="true"` sur la racine si `paused`
  - `Mount({ id, index, rarity?, type?, dormantDays?, current = true, still = false, pulseKey = 0, children }: MountProps)` : `div[data-mat={rarity?.toLowerCase()}][data-dormant="true"?]` > `Lamp` (**absente** si `dormantDays !== undefined`) · `DormantSlip` (si assoupie) · `div.mat` (`Grain id={'mat-' + id} kind="paper"`, `span.glow` à `key={pulseKey}`) > `div.bevel` > `children`. `--t` / `--ti` posés en style inline depuis `type`.
  - `DormantSlip({ days }: { days: number })` : `<span>` avec icône de lampe éteinte (`aria-hidden`) et le texte exact `dormantLabel(days)`.

- [ ] **Step 1: Tests rouges.**
  - `Lamp.test.tsx` : `[data-lamp]` est `aria-hidden` ; `index` 1 → aucun `[data-crown="night"]`, un `[data-crown="sun"]` ; `index` 0 → les deux ; `still` → aucune couronne ; `paused` → `data-paused="true"`.
  - `Mount.test.tsx` : pas un `article` (`container.querySelector('article')` nul quand `children` n'en a pas) ; `data-mat="ur"` pour `UR` ; assoupie : texte `Assoupie · 21 j` **une fois**, `data-dormant="true"`, **aucun** `[data-lamp]`, aucune classe ni style contenant `saturate` ; non assoupie : pas de `data-dormant`, une lampe ; `pulseKey` qui change **remonte** `.glow` (nouvel élément) ; les enfants sont dans le biseau, **après** la lampe dans l'ordre du DOM.
  - `exposition-css.test.ts` (générique : lit tous les `components/salle/exposition/*.module.css`, retire les commentaires) : aucun `oklch(`, hex, `rgb(`, `white`, `black` (`(?!-)`), `data-theme`, `prefers-color-scheme`, `saturate(` ; chaque `@keyframes` n'anime que `opacity`, `translate`, `rotate`, `scale` et ne contient aucun `var(` ; toute règle qui porte `animation` ne porte ni `filter` ni `backdrop-filter` ni `mix-blend-mode` ; un module qui contient `@keyframes` contient `prefers-reduced-motion` ; chaque `url('/salles/...')` pointe un fichier existant de `public/`.
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition` — FAIL.
- [ ] **Step 3: Implémenter** les composants et CSS Modules.
  - `Lamp.module.css`, géométrie du prototype (§10 bis), **deux éléments, aucun sélecteur de thème** :
    - `.spot` (feston de nuit) : `display: var(--air-night, none)`, aspect `600 / 860`, `left: -21%`, `width: 142%`, `margin-top: calc(-35.4% - var(--apex, 56px))`, opacité `calc(var(--mat-scallop-opacity) * var(--lo, 1))`
    - `.sun` (carreau de jour) : `display: var(--air-day, block)`, image `verriere.webp` posée deux fois, aspect `1050 / 750`, `left: -10%`, `width: 120%`, `margin-top: calc(-6% - var(--apex, 56px))` ; sous `@media (width < 48rem)` : `left: -46%`, `width: 192%`, `margin-top: calc(-2% - var(--apex, 56px))` (les croisillons se lisent dans les marges)
    - les deux : `translate: var(--lx) 0; scale: var(--ls)`, `pointer-events: none`
  - Couronnes (une par élément, mêmes `display` que leur feston) :
    - `@keyframes crownBreathe { from { opacity: 0 } to { opacity: 0.85 } }`, `crownDrift` (`translate: -10px -22px` → `10px 22px`) et `crownDriftWide` (±16 / ±34 px, dès `md`) ; durée `--d`, délai `--dl`, **durée de la dérive = `--d` × 1,37**, posées par `Mount` depuis `breathFor`
    - `@keyframes sunCloud { from { opacity: 0 } to { opacity: 1 } }` dès `md`, `sunCloudSoft` (0 → 0,85) sous `md` ; images `verriere-tilleul.webp` (indice pair) ou `verriere-tilleul-2.webp` (indice impair), posées deux fois ; au bureau de jour le carreau fixe descend à `opacity: 0.3` pour que le nuage passe vraiment (boucle 11)
  - Mouvement et pause :
    - `@media (prefers-reduced-motion: reduce)` : `animation: none` ; couronne de nuit à `opacity: 0.72`, de jour à `0.85`
    - `[data-paused='true']` sous `@media (width < 48rem)` : `animation-play-state: paused` ; `:global(html[data-idle='paused'])` pause aussi les couronnes (doublon volontaire de la règle d'`Air` de 0b, inoffensif)
  - `Mount.module.css` :
    - `.mat` : fond `--color-mat-board`, filet `--color-mat-rule`, deux ombres (`--color-mat-shadow-spot` nette et courte, `--color-mat-shadow-sky` large et douce), reflet `::after` en dégradé radial **en %** de `--color-mat-ambient`
    - `.bevel` : bordure 5 px (`--color-mat-board-core-shade` haut et gauche, `--color-mat-board-core-lit` bas et droite), fond `--color-mat-board-backing`, `padding: 5px` : le chrome du montage fait **44 px** de large
    - raretés : `[data-mat='ur']` (`board-ur`, liseré `board-ur-fillet`), `[data-mat='lr']` (`board-lr`, âme `board-lr-core`)
    - assoupie `[data-dormant='true']` : `board-off` / `board-ur-off` / `board-lr-off`, plus d'ombre nette ni de reflet
    - `.glow` : cadre `var(--t)` autour de la fenêtre, `@keyframes glowPulse { 0% { opacity: 0 } 18% { opacity: 0.9 } 100% { opacity: 0 } }`, 1,2 s, une fois, **retiré** sous mouvement réduit
    - fiche `DormantSlip` : papier `--color-surface`, encre `--color-ink`, `rotate: -2deg`, charnière de toile `/salles/tex/cloth-2.webp`, `z-index` de l'échelle `--z-*`, collée au bord haut du carton, jamais sur la carte
- [ ] **Step 4: Lancer** `npx vitest run components/salle/exposition lib/__tests__` — PASS (dont `design-contrast`, `idle-budget`).
- [ ] **Step 5: Commit** — `feat: exposition lamp, mat mount and dormant slip (#190)`.

---

### Task 3: Cartel

**Files:**
- Create: `components/salle/exposition/Cartel.tsx`, `Cartel.module.css`, `Cartel.test.tsx`

**Interfaces:**
- Consumes: `QuestActionsMenu({ label, items, disabled?, ariaLabel?, triggerClassName? })` et `QuestMenuItem` (`tone?`, `ariaLabel?` : rendu en `aria-label` du `menuitem`, le texte visible reste `label`) **tels que 0c les livre** (aucune modification de `QuestActionsMenu.tsx` ici), `NextQuestRow` (T5 le déplace ; pour l'instant l'importer de `@/components/card/NextQuestsPanel`, la Tâche 5 met à jour l'import), `checkAriaLabel` (T1), `Grain`, `TYPE_COLOR_VAR`, `TYPE_INK_VAR`.
- Produces :
  - `Cartel({ cardId, cardName, projectTitle, type, row, completed, total, dormant, pending, pulseKey, onCheck, onRemiser, onOpen }: CartelProps)` avec `projectTitle: string | null` (déjà tronqué ; `null` si pas d'`origin_title`), `row: NextQuestRow | null`, `dormant: boolean`, `pending: boolean`, `pulseKey: number`, `onCheck: (row: NextQuestRow) => void`, `onRemiser: () => void`, `onOpen: () => void`.

- [ ] **Step 1: Tests rouges.** `Cartel.test.tsx` (l'`ariaLabel` d'entrée est testé par 0c dans `QuestActionsMenu.test.tsx`) :
  - (a) avec `row` : bouton `Cocher « Étape 1 » — Refaire le garage` ; clic → `onCheck(row)` ; `pending` → `aria-disabled="true"` (jamais `disabled`) et le clic n'appelle rien
  - (b) `projectTitle: null` → aucun élément ne contient exactement le nom de la carte (`queryByText('Alpha')` nul) ; avec titre → le texte est rendu
  - (c) menu : déclencheur `Actions : Alpha` ; ouvert → `menuitem` `Remiser Alpha` (texte `Remiser`) et `Ouvrir la fiche` ; clic → `onRemiser` / `onOpen` ; **aucun bouton nommé `Supprimer`** (RG-06)
  - (d) `dormant` → mention `Lampe éteinte · une quête la rallume`, jamais le mot « Assoupie » ; non assoupie → `Prochaine quête`
  - (e) badge `Dans Dodojo` si `row.badges` en contient un ; le badge `dormant` de `row.badges` **n'est pas** rendu
  - (f) traits : `total` éléments `[data-tick]`, `completed` portent `data-on="true"`, le bloc est `aria-hidden` ; `total = 15` accepté
  - (g) `row: null` → ni case ni menu (carte retenue le temps de sa célébration)
  - (h) étape : le texte contient ` · {questTitle}` comme l'ancien bandeau
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition/Cartel.test.tsx` — FAIL.
- [ ] **Step 3: Implémenter.** Cartel : `div` papier `--color-surface` (`Grain id={'tag-' + cardId} kind="paper"`), filet `--color-mat-rule`, ligne projet (`line-clamp: 2`, `font-weight: 700`), menu ⋯ par `QuestActionsMenu` (`label = cardName`, items `Ouvrir la fiche`, `Remiser` + `ariaLabel: 'Remiser ' + cardName`), case ronde de 44 px (bordure `color-mix(in srgb, var(--t) 60%, var(--color-ink))`, disque `var(--t)` à `scale: 0` qui monte au survol et à l'état coché, coche en `var(--ti)`), mention au crayon (`--color-muted`, une ligne), texte de la quête (2 lignes, `min-height: 2.6em`), traits (hauteur 4 px, `--t` pour les cochés, `rule-strong` sinon, `n/m` en `--color-muted`), `@keyframes tick` (`scale: 1 0.2` → `1 1.8` → `1 1`) joué sur le dernier trait coché quand `pulseKey > 0`, coupé sous mouvement réduit. Hauteur de cartel stable (assoupie comprise) pour aligner une rangée. `--t` / `--ti` depuis `TYPE_COLOR_VAR` / `TYPE_INK_VAR`.
- [ ] **Step 4: Lancer** les mêmes tests plus `npx vitest run components/card/QuestActionsMenu.test.tsx components/card/DodojoSendMenu.test.tsx components/card/CardInspector.test.tsx` (le menu partagé, non modifié : non-régression) — PASS.
- [ ] **Step 5: Commit** — `feat: exposition cartel with next quest and card menu (#190)`.

---

### Task 4: Coche : pulsation, toast nommé, réveil

**Files:**
- Modify: `components/card/useExpositionChecks.ts`, `components/card/ExpositionClient.nextQuests.test.tsx` (assertions du toast seulement ; la migration vers le tiroir est en T8)

**Interfaces:**
- Consumes: `checkedToastMessage` (T1) ; `toggleFor`, `applyQuestToggle`, `checkOutcome` (`lib/next-quests.ts`, inchangés).
- Produces : `useExpositionChecks(initialCards: CardFull[], dormantDaysById?: Readonly<Record<string, number>>)` renvoie en plus `pulses: Readonly<Record<string, number>>` (compteur par carte, incrémenté **après succès serveur** d'une coche simple, jamais sur archivage ni montée de stade, jamais sur « Annuler » ni sur refus) ; le toast d'une coche simple devient `checkedToastMessage(action.label, wakes)` où `wakes` = `name_base` de la carte si `dormantDaysById[cardId] !== undefined`, sinon `undefined`. `UNDO_TOAST_MS`, `CHECK_FAILED`, `ARCHIVED_TOAST` inchangés.

- [ ] **Step 1: Tests rouges** (dans `ExpositionClient.nextQuests.test.tsx`, rendu via `ExpositionClient`, en attendant la T8 qui déplace le tiroir : si la T8 n'est pas faite, cibler la coche par `useExpositionChecks` monté dans un composant d'essai `HookProbe`) : (a) coche simple réussie → toast `Cochée : Étape 1` (contient toujours `Coché`) et `pulses[cardId] === 1` ; (b) refus serveur → `pulses` inchangé, toast du message d'erreur ; (c) montée de stade et archivage → `pulses` inchangé ; (d) carte assoupie → toast `Cochée : Étape 1 — la lumière se rallume sur Alpha` ; (e) « Annuler » → `toggleQuest(..., false)` appelé, `pulses` inchangé (Review Focus 2 : « Annuler » tiroir fermé).
- [ ] **Step 2: Lancer** `npx vitest run components/card/ExpositionClient.nextQuests.test.tsx` — FAIL.
- [ ] **Step 3: Implémenter** : `useState` de `pulses`, incrément dans la branche `plain` de `onSuccess` de `check`, message par `checkedToastMessage`. Ne pas toucher à `celebrate`, `retained` ni au `try/catch` de `run`.
- [ ] **Step 4: Lancer** — PASS.
- [ ] **Step 5: Commit** — `feat: name the checked quest in the toast and pulse the mat (#190)`.

---

### Task 5: Tiroir « Prochaines quêtes »

**Files:**
- Create: `components/salle/exposition/NextQuestsSheet.tsx`, `NextQuestsSheet.module.css`, `NextQuestsSheet.test.tsx`, `useHydrated.ts`
- Delete: `components/card/NextQuestsPanel.tsx`, `NextQuestsPanel.test.tsx`, `useNextQuestsOpen.ts`, `useNextQuestsOpen.test.ts`
- Modify: `components/salle/exposition/Cartel.tsx` (import de `NextQuestRow`), `components/card/ExpositionClient.tsx` (imports seulement, remplacés en T8)

**Interfaces:**
- Consumes: `Dialog` (`layer="modal"`, `label`, `panelClassName`), `Button`, `checkAriaLabel` (T1), `NextAction`.
- Produces :
  - `NextQuestBadge`, `NextQuestRow` : **mêmes types** qu'aujourd'hui, ré-exportés depuis `NextQuestsSheet.tsx`.
  - `NextQuestsSheet({ open, onClose, rows, pendingCardIds, onCheck, onOpenCard }: { open: boolean; onClose: () => void; rows: NextQuestRow[]; pendingCardIds: ReadonlySet<string>; onCheck: (row: NextQuestRow) => void; onOpenCard: (cardId: string) => void })` : `Dialog` nommé `Prochaines quêtes`, panneau collé en bas (`max-height: 82dvh`, `overflow-y: auto`, fond `--color-void`, bords hauts arrondis, marge basse `env(safe-area-inset-bottom, 0px)`), `h2` `Prochaines quêtes` + bouton de fermeture ; une ligne par `row` : case (`aria-disabled` si `pendingCardIds.has(row.cardId)`, nom `checkAriaLabel(...)`, 44 px) et libellé-bouton (projet + badges + action, 44 px) qui appelle `onOpenCard(row.cardId)`. Entrée du panneau en `translate` + `opacity` seulement, coupée sous mouvement réduit. Le tiroir **reste ouvert** après une coche.
  - `NextQuestsOpener({ onClick, expanded }: { onClick: () => void; expanded: boolean })` : `Button variant="secondary"`, `aria-label="Prochaines quêtes"`, `aria-haspopup="dialog"`, `aria-expanded` **posé seulement après hydratation** (signal que les e2e attendent), classe `md:hidden`.
  - `useHydrated(): boolean` : `useSyncExternalStore(() => () => {}, () => true, () => false)`.

- [ ] **Step 1: Tests rouges.** `NextQuestsSheet.test.tsx` (migration de `NextQuestsPanel.test.tsx`, mêmes `row()`) : (a) `open={false}` → rien dans le document ; (b) ouvert : `getByRole('dialog', { name: 'Prochaines quêtes' })`, case et libellé déclenchent `onCheck` / `onOpenCard('a')` ; (c) sous-étape : libellé de la sous-étape + titre de sa quête ; (d) badges `Assoupie · 21 j` (une fois) et `Dans Dodojo` ; (e) `pendingCardIds` → case `aria-disabled="true"`, jamais `disabled`, clic ignoré ; (f) `rows = []` ouvert → texte vide `Aucune quête à cocher.` (jamais un dialogue sans contenu) ; (g) Échap appelle `onClose` ; (h) `NextQuestsOpener` : nom exact `Prochaines quêtes`, `aria-expanded` absent au rendu serveur (`renderToString`), `"false"` après montage ; (i) **clé héritée** : `localStorage.setItem('atrium.nextQuests.open', 'true')` ne change rien et ne lève rien (Review Focus 4).
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition/NextQuestsSheet.test.tsx` — FAIL.
- [ ] **Step 3: Implémenter** et **supprimer** les quatre fichiers listés (`git rm`) ; mettre à jour les imports de `NextQuestRow`. Ne pas laisser `NEXT_QUESTS_OPEN_KEY` ni `matchMedia` dans le code produit.
- [ ] **Step 4: Lancer** `npx vitest run components/salle components/card/ExpositionClient` (les tests d'`ExpositionClient` qui visaient la région `Prochaines quêtes` sont encore rouges jusqu'à la T8 : les marquer `it.skip` **avec** le commentaire `// migré en T8`, jamais supprimés) puis `npx tsc --noEmit`.
- [ ] **Step 5: Commit** — `feat: next quests drawer replaces the collapsible banner (#190)`.

---

### Task 6: Carrousel mobile et colonnes

**Files:**
- Create: `components/salle/exposition/useCarousel.ts`, `CarouselNav.tsx`, `CarouselNav.module.css`, `Hang.module.css`, `useCarousel.test.tsx`, `CarouselNav.test.tsx`

**Interfaces:**
- Consumes: `clampSlot`, `slotFromScroll`, `slotScrollLeft`, `stepSlot` (T1), `Button`, `TYPE_COLOR_VAR`.
- Produces :
  - `useCarousel(count: number): { listRef: RefObject<HTMLUListElement | null>; current: number; goTo: (index: number) => void }` : `current` est **dérivé** au rendu (`clampSlot(rawIndex, count)`, pas d'effet pour re-borner), `rawIndex` mis à jour par un `scroll` écouté en `requestAnimationFrame` ; le pas (`step`) = `children[1].offsetLeft - children[0].offsetLeft` (repli : `children[0].offsetWidth`) ; `goTo` appelle `listRef.current.scrollTo({ left, behavior })`, `behavior = 'auto'` si `typeof window.matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches`.
  - `CarouselNav({ names, types, progress, current, onGo }: { names: string[]; types: Card['type'][]; progress: number[]; current: number; onGo: (index: number) => void })` : rangée `md:hidden` : flèche `Carte précédente`, `<p aria-live="polite">` « 2 / 5 » avec le nom en `sr-only`, cinq pastilles, flèche `Carte suivante`. Flèches : `Button variant="quiet"`, rondes, 44 px, `aria-disabled` aux bouts (garde dans le `onClick`). Pastille : bouton à zone de 44 px, nom `Carte {i} sur {n} : {nom}`, `aria-current="true"` sur l'actuelle, disque de 14 px de la couleur du type, rempli à `progress[i]` par `conic-gradient` statique, actuelle cerclée.
  - `Hang.module.css` : `.hangWrap { container-type: inline-size }` ; `.hang` = **scroller** sous 768 px (`display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; padding-inline` pour centrer la première et la dernière), `.slot` = `flex: 0 0 clamp(17.5rem, 78%, 19rem)`, `scroll-snap-align: center` (**la voisine se devine** : 78 % de largeur laisse ≈ 36 px de la suivante à 375 px), `padding-top` ≥ `--apex` + 24 px (le scroller écrête `overflow-y`, la lampe doit tenir dans ce padding) ; dès 768 px : `overflow: visible`, `flex-wrap: wrap; justify-content: center`, `--cols` = 2 / 3 / 5 par `@container (min-width: 600px | 904px | 1448px)`, `.slot { flex: 0 0 calc((100% - (var(--cols) - 1) * var(--gap)) / var(--cols)) }`, `--gap: 40px` (24 px à 5 colonnes), `isolation: isolate` + `padding-top` ≥ 84 px (la lampe ne remonte jamais sur l'en-tête : le titre reste lisible au-dessus).

- [ ] **Step 1: Tests rouges.**
  - `useCarousel.test.tsx` (composant d'essai, `scrollTo` stubbé sur `HTMLElement.prototype`, `offsetLeft` défini par `Object.defineProperty` sur les `li`) : (a) `goTo(2)` appelle `scrollTo({ left: 2 × pas, behavior: 'smooth' })`, `'auto'` si `matchMedia` annonce le mouvement réduit ; (b) un événement `scroll` avec `scrollLeft = pas` met `current` à 1 après un `requestAnimationFrame` (horloge simulée) ; (c) **`count` qui passe de 5 à 3 alors que `current` valait 4** → `current === 2` au rendu suivant, sans erreur ; (d) `count === 0` → `current === 0`.
  - `CarouselNav.test.tsx` : « 1 / 5 » ; flèche précédente `aria-disabled="true"` à 0 et suivante à `n - 1` ; clic sur une flèche désactivée n'appelle rien ; pastille 3 → `onGo(2)` ; seule la pastille courante a `aria-current` ; `n = 1` → deux flèches inertes, une pastille ; aucun `role="status"` dans le composant (Global Constraints).
  - `exposition-css.test.ts` (déjà générique) : ajouter l'assertion que `Hang.module.css` contient `container-type: inline-size`, les trois seuils `600px`, `904px`, `1448px` et **aucun** `column-count` ni `grid-template-columns` fixe à 5 sans `@container`.
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition` — FAIL.
- [ ] **Step 3: Implémenter.** Le `scroll` est attaché par `useEffect` sur `listRef` (écouteur passif) ; aucun accès à `window`/`document` pendant le rendu (hydratation).
- [ ] **Step 4: Lancer** — PASS.
- [ ] **Step 5: Commit** — `feat: exposition mobile carousel and column layout (#190)`.

---

### Task 7: Air, emplacement libre, états chargement et erreur

**Files:**
- Create: `components/salle/exposition/air.ts`, `air.test.ts`, `FreeSlot.tsx`, `FreeSlot.module.css`, `ExpositionLoading.tsx`, `ExpositionError.tsx`, `ExpositionLoading.test.tsx`, `ExpositionError.test.tsx`
- Modify: `app/exposition/loading.tsx`, `app/exposition/error.tsx`

**Interfaces:**
- Consumes: `AirZone` (0b), `RoomShell`, `RoomHead`, `Mount` (T2), `Button`.
- Produces :
  - `EXPOSITION_AIR_MOBILE: readonly AirZone[]` : exactement trois zones, longueurs **relatives au conteneur** (`%` ou `calc()`), posées dans la bande de mur entre l'en-tête et la carte courante et dans les marges, jamais sur une carte (valeurs initiales à valider sur capture, §9 de la spec) :
    - `leaves` (ombre du tilleul, jour) : `lo: 0`, `hi: 0.9`, `period: 9.7`, `delay: -2.2`
    - `lamp` (lampe de salle, nuit) : `lo: 0.1`, `hi: 0.36`, `period: 6.7`, `delay: -1.4`
    - `motes` (poussière, nuit) : `lo: 0.1`, `hi: 0.5`, `period: 11.3`, `delay: -6.1`
    - **aucune zone `sun`** (soleil du tilleul de la boucle 12 non repris en Exposition), aucune zone propre au bureau : **chaque zone porte `desktop: null`** (0b)
  - `FreeSlot({ index }: { index: number })` : `Mount` fixe (`still`) dont l'enfant est un `div` en `5 / 7` avec le texte `Emplacement libre` (italique, `--color-ink`).
  - `ExpositionLoading()` : `RoomShell salle="exposition"` + `RoomHead title="Exposition"` + `<p role="status" className="sr-only">Chargement de l’Exposition…</p>` + `aria-busy="true"` + cinq `FreeSlot` à la place des cartes (squelette d'emplacements, pas de rectangles gris) + deux traits de cartel en `motion-safe:animate-pulse`.
  - `ExpositionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void })` : client, `console.error('[Exposition]', error)` dans un `useEffect`, `RoomHead title="Exposition"` + `<div role="alert">` avec un `h2` `La salle n’a pas pu ouvrir`, le texte `Les cartes exposées ne se sont pas chargées. Vérifie ta connexion et réessaie.` et `Button` `Réessayer` (`onClick={reset}`). **Un seul `h1`** par page (celui de `RoomHead`).

- [ ] **Step 1: Tests rouges.** `air.test.ts` :
    - `airBudgetWarnings(EXPOSITION_AIR_MOBILE)` vaut `[]` ; `countVisibleZones(zones, 'phone', 'night') + 1 <= 3` et `countVisibleZones(zones, 'phone', 'day') + 1 <= 3` (le « + 1 » est la couronne de la carte courante) ; `countVisibleZones(zones, 'desktop', 'day') === 0` et `countVisibleZones(zones, 'desktop', 'night') === 0` (chaque zone a `desktop: null`)
    - couches dans `['leaves', 'lamp', 'motes']` ; `period > 0`, `delay <= 0`, `0 <= lo < hi <= 1`
    - toutes les longueurs se terminent par `%` ou commencent par `calc(` / `min(` (**aucun pixel absolu seul** : anti-but spec §3)
    `ExpositionLoading.test.tsx` : un `heading` `Exposition`, un `status` nommé par son texte, `aria-busy`, cinq `Emplacement libre`. `ExpositionError.test.tsx` : `role="alert"`, bouton `Réessayer` appelle `reset`, `console.error` appelé une fois (espion), exactement un `heading` de niveau 1.
- [ ] **Step 2: Lancer** `npx vitest run components/salle/exposition app/metadata.test.ts` — FAIL.
- [ ] **Step 3: Implémenter** ; `loading.tsx` et `error.tsx` deviennent des enveloppes minces de ces composants (`error.tsx` garde `'use client'`).
- [ ] **Step 4: Lancer** — PASS ; `npx tsc --noEmit`.
- [ ] **Step 5: Commit** — `feat: exposition air zones, free slots, loading and error states (#190)`.

---

### Task 8: Assemblage de la salle

**Files:**
- Modify: `components/card/ExpositionClient.tsx`, `app/exposition/page.tsx`, `components/card/ExpositionClient.test.tsx`, `.dormant.test.tsx`, `.nextQuests.test.tsx` (`.completed.test.tsx` **inchangé**)

**Interfaces:**
- Consumes: tout T1 à T7 ; `RoomShell`, `RoomHead`, `Air` (0b) ; `MAX_HAND`.
- Produces : `ExpositionClient` gagne la prop `reserveCount?: number` (cartes `DECK`, lue côté serveur **seulement si l'Exposition est vide** ; absente = on ne sait pas). Les autres props, `selectedCard` dérivé de `initialCards`, `snapshot`, `completed`, `markArchived`, `retained`, `handleRemiser`, `useDodojoReturn`, l'`CardInspector` et ses props sont **repris tels quels** (ne pas les réécrire).

- [ ] **Step 1: Tests rouges** (adapter, ne pas supprimer ; mocks des fichiers existants conservés).
  - `ExpositionClient.test.tsx` : **C-30** : texte `Ton exposition est vide.` en `<p>` (pas de titre) ; lien `Expose une carte depuis ta Réserve` → `/reserve` par défaut et avec `reserveCount={3}` ; `reserveCount={0}` → lien `Ouvrir l’Atelier` → `/atelier` et texte `La Réserve est vide elle aussi`, jamais l'ancien lien ; un groupe `Cinq emplacements libres` ; `getAllByRole('heading', { name: /exposition/i })` n'a qu'**un** élément (le `h1`). **C-31** : `2/5 cartes actives` (dans `RoomHead meta`). **C-33** : par carte, le déclencheur `Actions : Alpha` ; ouvert, `menuitem` `Remiser Alpha`. **#102** et **D2** : ouvrir le menu, cliquer le `menuitem` ; `pauseCard('c1')`, toast `Carte remisée en Réserve` ou le message d'erreur sans le succès. **#98**, **#110**, **C-32** : inchangés (clic sur `/^Alpha — Feu/`).
  - Structure : un `ul[role="list"]` dont les `li` directs = cartes + emplacements libres (`MAX_HAND - n`) ; les libres sont `aria-hidden` ; la carte est **dans** le biseau d'un `Mount` et **aucun** ancêtre `article` ne contient une lampe ; le wrapper de célébration garde `[class*="celebrateStage"]` / `[class*="celebrateComplete"]` ; `getByTestId('salle-air')` est le premier enfant du conteneur `[data-salle="exposition"]` de `RoomShell` et chacune de ses `span[data-air]` porte `data-desktop="off"`.
  - `.dormant.test.tsx` : `gridItem(name)` = `li` contenant `Actions : {name}` ; fiche `Assoupie · 21 j` **une seule fois** dans la grille et `[data-dormant="true"]` ; carte non assoupie sans l'un ni l'autre ; **aucune classe `saturate` ni `data-dormant` sur un wrapper de filtre** ; badge dans le **tiroir** ouvert (`within(dialog).getAllByText('Assoupie · 21 j')` de longueur 1) ; « Remiser la carte » de l'inspecteur inchangé ; sans map, aucune assoupie.
  - `.nextQuests.test.tsx` : helper `openSheet()` (clic sur le bouton `Prochaines quêtes`, puis `getByRole('dialog', { name: 'Prochaines quêtes' })` remplace `getByRole('region', …)`) ; les `it.skip` de la T5 redeviennent des `it` ; **nouveaux** : la case du **cartel** coche sans ouvrir l'inspecteur (`queryByRole('dialog', { name: /Inspecteur/ })` nul) et appelle `toggleQuest('a-q1', 'a', true)` ; même action cochée depuis le tiroir pendant que celle du cartel est `pending` → les deux cases `aria-disabled`, un seul appel (Review Focus 2) ; sur 5 cartes assoupies, aucune fiche dupliquée et `[data-crown]` absent (Review Focus 1) ; l'archivage de la dernière carte retient la carte **sans menu ni case** puis affiche l'état vide ; `CarouselNav` : `Carte suivante` appelle `scrollTo`.
- [ ] **Step 2: Lancer** `npx vitest run components/card` — FAIL.
- [ ] **Step 3: Implémenter** `ExpositionClient`.
  - Racine : `RoomShell salle="exposition" air={EXPOSITION_AIR_MOBILE}` (les zones portent `desktop: null` : `Air` les retire dès 768 px, sans enveloppe).
  - En-tête : `RoomHead title="Exposition" meta={...}` ; `NextQuestsOpener` en `children` seulement si des lignes existent.
  - Grille : `div.hangWrap > ul[role="list"][data-hydrated]` ; par carte de `checks.gridCards`, un `li.slot[data-current]` qui contient :
    - `Mount` (`rarity`, `type`, `index`, `current`, `dormantDays={dormantDaysById[card.id]}`, `pulseKey={checks.pulses[card.id] ?? 0}`)
    - dedans, le wrapper de célébration (`celebrationClass`, `--card-type-color`) puis `PendingCardArt` avec **les mêmes props qu'aujourd'hui** (`onClick` absent si `retained`)
    - puis `Cartel` : `projectTitle` = `projectLabel(card)` seulement si `card.origin_title?.trim()`, `row` = ligne de `rows` ou `null`, `dormant`, `pending = checks.pendingCardIds.has(card.id)`, `onCheck={row => checks.check(row.cardId, row.action)}`, `onRemiser={() => handleRemiser(card.id)}`, `onOpen={() => setSelectedId(card.id)}`
  - Après les cartes : `Math.max(0, MAX_HAND - gridCards.length)` `FreeSlot` dans des `li aria-hidden hidden md:block` ; puis `CarouselNav` ; puis `NextQuestsSheet` (`open = sheetOpen && rows.length > 0`, `onOpenCard = id => { setSheetOpen(false); setSelectedId(id); }`).
  - Le hook reçoit `dormantDaysById` ; `useDodojoReturn`, `rows`, `selectedCard` et l'inspecteur ne bougent pas.
  - Vide : cinq `FreeSlot` dans un groupe `Cinq emplacements libres`, le `<p>` et le lien selon `reserveCount` (`reserveCount === 0` → `/atelier`, sinon `/reserve`).
  - **Disparaissent** : `saturate-50`, la transition `filter`, le badge `rounded-full` sous la carte, le bouton `Remiser` en grille, la grille `grid-cols-*` et la tuile `bg-surface p-2`.
  - `app/exposition/page.tsx` : si `cards` est vide, une requête de compte (`supabase.from('cards').select('id', { count: 'exact', head: true }).eq('status', 'DECK')`) ; erreur → `console.error('[exposition] compte de la Réserve illisible', …)` et `reserveCount` **absent** (Review Focus 4) ; passer `reserveCount` à `ExpositionClient`. **Conserver `export const maxDuration = 300`** et son commentaire.
- [ ] **Step 4: Lancer** `npx vitest run components lib app` puis `npx tsc --noEmit` et `npm run lint` — PASS.
- [ ] **Step 5: Commit** — `feat: exposition room with mounts, cartels, carousel and drawer (#190)`.
- [ ] **Step 6: Mesure d'idle BLOQUANTE sur ce commit (première salle mesurée, décision du propriétaire 2026-10-21).** L'air est posé **sous** le contenu (spec §6) : seule une mesure réelle prouve qu'il vit encore. Ne pas passer à la Tâche 9 sans résultat.
  - Prérequis : `.env.local` copié depuis la racine du dépôt principal (jamais commité) et un compte e2e garni de 5 cartes en Exposition dont une assoupie, préparé **par le lead** (seed d'audit, voir Tâche 10 étape 4 ; l'exécutant n'écrit rien en base). Prérequis absent : s'arrêter et demander au lead de lancer la mesure ; ne pas continuer.
  - `npm run build && npm run start`, puis `node scripts/salles/measure-idle.mjs` (arguments : en-tête du script, 0a) sur `/exposition` : bureau de jour (1440 et 1920), bureau de nuit, téléphone 390 de jour et de nuit, CPU 4×, témoin figé dans la même passe.
  - Seuils : **écart d'images ≥ 1,5 sur 255 entre les fenêtres 0–5 s et 5–10 s** dans chaque configuration qui porte une lumière animée ; **60 images/s au bureau de jour** (égal au témoin figé) ; couches animées ≤ 6 bureau, ≤ 3 téléphone.
  - **Échec (idle mort ou images/s en chute) : s'ARRÊTER et le signaler au lead** avec la sortie brute de la mesure. Le repli (air au-dessus du contenu avec masque `clip-path` sur téléphone, comme la boucle 11) est décidé par le lead seul : **ne pas le coder sans ordre**, ne pas retirer de couronne ni toucher à `Air`/`RoomShell` de sa propre initiative.
  - Succès : coller la sortie dans le compte rendu (elle servira à la description de PR) ; aucun commit pour cette étape ; la Tâche 9 commence seulement maintenant.

---

### Task 9: Contrats e2e

**Files:**
- Create: `e2e/helpers/exposition.ts`, `e2e/exposition-salle.spec.ts`
- Modify: `e2e/next-quests.spec.ts`, `dormant-cards.spec.ts`, `card-lifecycle.spec.ts`, `core-loop.spec.ts`, `quest-steps.spec.ts`, `responsive.spec.ts`, `touch-targets.spec.ts` ; relire sans modifier : `card-rarity-visuals.spec.ts`, `pending-card-art.spec.ts`, `isolation.spec.ts`, `smoke.spec.ts`

**Interfaces:**
- Produces : `waitForHydratedExposition(page: Page): Promise<void>` (attend `main [role="list"][data-hydrated="true"]`) ; `openNextQuestsSheet(page: Page): Promise<Locator>` (clique `Prochaines quêtes`, attend `aria-expanded="true"`, renvoie `getByRole('dialog', { name: 'Prochaines quêtes' })`).

- [ ] **Step 1: Adapter les specs existantes** selon le tableau « Contrats e2e » : `next-quests.spec.ts` (mobile : `openNextQuestsSheet`, `panel` = le dialogue ; le bouton `Annuler` du toast inchangé ; test bureau remplacé par celui de l'étape 2 ci-dessous) ; `dormant-cards.spec.ts` (`grid.getByText('Assoupie · 20 j')` visible dans la grille, puis le tiroir, puis `Actions : Projet ressorti`) ; `card-lifecycle.spec.ts` E-07 (`getByRole('button', { name: 'Actions : Bascule' }).click()` puis `getByRole('menuitem', { name: 'Remiser Bascule' }).click()`) ; `core-loop.spec.ts` ligne 52 et `quest-steps.spec.ts` ligne 48 (`main [role="list"]` à la place de `ul.grid`) ; `responsive.spec.ts` (test « petite carte (mode compact) » réécrit : à 375 px la carte fait **≥ 220 px** de large, la seconde attaque reste dans la carte ; renommer en « carte non compacte, seconde attaque entière (#190) ») ; `touch-targets.spec.ts` (test Remiser : `Actions : Cible tactile HAND` ≥ 44 × 44, une fois ouvert `menuitem` `Remiser Cible tactile HAND` ≥ 44 de haut, case `Cocher « Étape 1 » — …` ≥ 44 × 44, `Carte suivante` et pastilles ≥ 44 × 44 à 390 px).
- [ ] **Step 2: `e2e/exposition-salle.spec.ts`.**
  - (a) bureau 1920 × 1080, 5 cartes : un cartel par carte affiche `Étape 1` ; cliquer la case du premier **n'ouvre aucun dialogue** ; toast `Cochée : Étape 1` dans `getByRole('status', { name: 'Notifications' })` ; le cartel passe à `Étape 2` ; `Annuler` rétablit `Étape 1`
  - (b) **règle des 220 px** : pour les largeurs `[768, 1024, 1280, 1440, 1536, 1920]`, chaque `getByRole('button', { name: /^Carte .* — / })` fait **≥ 220 px** de large et la page n'a pas de défilement horizontal
  - (c) téléphone 390 × 844, 3 cartes : la première carte est **entièrement dans le viewport au-dessus de la barre d'onglets** sans défiler ; `Carte suivante` → pastille 2 `aria-current="true"` et la deuxième carte dans le viewport (`expect.poll`) ; `Carte précédente` inerte au départ
  - (d) vide, Réserve vide → lien `Ouvrir l’Atelier` vers `/atelier` ; vide avec une carte `DECK` → `Expose une carte depuis ta Réserve` vers `/reserve`
  - (e) budget : animations infinies **hors `main article`** dans `main` : ≤ 6 à 1920, ≤ 3 à 390
  - (f) mouvement réduit (`page.emulateMedia({ reducedMotion: 'reduce' })`) : aucune animation infinie hors `article`
  - Nettoyage `cleanupUserCards` avant et après comme les autres specs ; attendre `waitForHydratedExposition` avant tout clic.
- [ ] **Step 3: Vérifier statiquement** (pas de Playwright en local) : `npx tsc --noEmit`, `npm run lint`, `npx playwright test --list` liste tous les fichiers sans erreur de compilation.
- [ ] **Step 4: Commit** — `test: adapt exposition e2e contracts and add room spec (#190)`.

---

### Task 10: Docs, vérification manuelle

**Files:**
- Modify: `docs/features/prochaines-quetes.md`, `docs/features/cartes-assoupies.md`, `SPECS_FONCTIONNELLES.md` (RG-21, RG-22), `CLAUDE.md`, `components/card/CLAUDE.md`, `DESIGN.md`, et `docs/INVENTAIRE_FONCTIONNEL.md` si la ligne Exposition décrit le bandeau ou le bouton Remiser

- [ ] **Step 1: Fiches et specs.**
  - `prochaines-quetes.md` : parcours (cartel sous chaque carte, case ronde 44 px, tiroir mobile), **RG-21** : « le bandeau repliable est remplacé par les cartels (bureau) et un tiroir mobile fermé par défaut ; plus de mémorisation `localStorage` » ; critères d'acceptation mis à jour (cartel, tiroir, toast qui nomme la quête) ; section « Décisions d'implémentation (#190) » ; le critère « Revue à J+14 » reste ouvert.
  - `cartes-assoupies.md` et RG-22 : « rendu : projecteur éteint, fiche « Assoupie · N j » ; jamais de désaturation ».
  - `SPECS_FONCTIONNELLES.md` : réécrire la ligne RG-21 (même sens) et RG-22 (« désaturation légère » → « projecteur éteint »).
- [ ] **Step 2: `CLAUDE.md` racine** : date de mise à jour ; puce **RG-21** (« tiroir mobile + cartels, #190 ») ; nouveau paragraphe **« Exposition = salle (issue #190) »** : montages sous `components/salle/exposition/`, lampes **frères** de `CardBase` (jamais dans un `article`), carte ≥ 220 px (colonnes 2/3/5 aux seuils de conteneur 600 / 904 / 1448 px, donc 3 + 2 à 1440 px d'écran), budget d'air (téléphone 2 zones + 1 couronne, zones en `desktop: null` ; bureau : couronnes seules ; mesure d'idle bloquante passée), `--air-day|night` (display par thème, 0b), cartel sans titre quand `origin_title` est vide (anti-doublon `getByText`), « Assoupie · N j » écrit une fois, aucun titre contenant « exposition », `data-hydrated` sur la grille (signal e2e), `useNextQuestsOpen` supprimé. **`components/card/CLAUDE.md`** : mettre à jour les entrées « Bandeau Prochaines quêtes (RG-21) » (composant, hook de repli supprimés, `NextQuestRow` ré-exporté par `NextQuestsSheet`) et « Cartes assoupies (RG-22) » (fiche et lampe éteinte, plus de `saturate-50`) ; « Remiser » = `menuitem` du cartel nommé `Remiser {nom}` par l'`ariaLabel` d'entrée de `QuestActionsMenu` (interface documentée par 0c). **`DESIGN.md`** : paragraphe Exposition (passe-partout par rareté, lampe jour/nuit, cartel au crayon, pulsation de coche, fiche assoupie).
- [ ] **Step 3: Tests, lint, types, build.** `npx vitest run`, `npm run lint`, `npx tsc --noEmit`, `npm run build` ; `grep -oE "'url':'[^']*'" public/sw.js` : aucun fichier de `public/salles/` ajouté. Confirmer `grep -n "maxDuration" app/exposition/page.tsx` → `300`.
- [ ] **Step 4: Vérification manuelle — à exécuter par le propriétaire ou la session principale** (le worktree n'a ni `.env.local` ni session ; le sous-agent écrit ces consignes dans son compte rendu et **ne les exécute pas**). Seed : `node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs` (12 cartes réalistes, compte e2e) ; ne garder que 5 cartes en Exposition (les autres en Réserve) et rendre l'une assoupie en reculant son `last_activity_at` de 20 jours (requête du propriétaire, le plan n'écrit rien en base) ; **nettoyage ensuite** (`cleanup-audit-cards.mjs`, les e2e vident le compte).
  1. Mesure d'idle : reprendre la sortie de l'étape bloquante (Tâche 8, étape 6) ; ne relancer `node scripts/salles/measure-idle.mjs` (mêmes configurations et seuils : écart ≥ 1,5 sur 255 entre 0–5 s et 5–10 s, **bureau de jour à 60 images/s sous CPU 4×**, couches ≤ 6 bureau, ≤ 3 téléphone) que si les lampes, les couronnes ou l'air ont changé depuis. Échec : arrêt et signalement au lead, aucun repli codé sans ordre.
  2. Captures **jour/nuit × bureau 1440 / 1920 × téléphone 390** : nominal, assoupie, cochée (toast nommé), vide, vide + Réserve vide, chargement (`loading.tsx` via `?`/throttling réseau), erreur (forcer en renommant la table), tiroir ouvert, menu ⋯ ouvert ; à 320 px (cartel, ticks à 15 quêtes), 200 % de zoom, mouvement réduit (lumière figée, pas éteinte).
  3. Contrôles : la lumière ne passe jamais sur un recto ni sur le titre de salle ; la voisine se devine à 375 px ; le focus d'une carte hors écran fait défiler le carrousel ; contraste du contour de la case (≥ 3:1 sur le cartel) en jour et en nuit ; `Remiser` ≤ 2 gestes ; le toast ne passe pas sous la barre d'onglets.
- [ ] **Step 5: Commit** — `docs: exposition room rules and decisions (#190)`. **Ne pas pousser.**

---

## Auto-revue

- **Couverture de l'issue #190 :** cinq emplacements sous projecteur et cartel (T2, T3, T8) ; carrousel, flèches, pastilles, une carte visible sans défiler, tiroir (T5, T6, T9c) ; assoupie sans `saturate` (T2, T8) ; coche visible, pulsation, toast nommé (T3, T4) ; « Remiser » secondaire à ≤ 2 gestes (T3, T8) ; vide et lien Atelier (T8) ; e2e `next-quests`, `dormant-cards`, `responsive` adaptés (T9) ; `docs/features/prochaines-quetes.md` (T10) ; budget d'air et mesure (T7, T10).
- **Contrats :** chaque contrat de l'énoncé figure dans le tableau « Contrats e2e et unitaires » avec son sort et sa tâche (dont `maxDuration = 300`, `selectedCard` dérivé, les trois états UI).
- **Cohérence des noms :** `lampStyle`, `breathFor` (T1) → `Lamp`, `Mount` (T2) ; `checkAriaLabel`, `checkedToastMessage` (T1) → `Cartel`, `NextQuestsSheet`, `useExpositionChecks` (T3 à T5) ; `NextQuestRow` ré-exporté par `NextQuestsSheet` et importé par `Cartel` (T3 corrige l'import en T5) ; `clampSlot` & co (T1) → `useCarousel` (T6) ; `EXPOSITION_AIR_MOBILE` (T7) → `ExpositionClient` (T8) ; `pulses` (T4) → `pulseKey` de `Mount` et `Cartel` (T8) ; `data-hydrated` (T8) → `waitForHydratedExposition` (T9).
- **Pas de corps de fonction écrit** hors valeurs fixées par le prototype ou les contrats (périodes, délais, seuils, textes exacts).
- **Décisions du propriétaire (2026-10-21) appliquées, à ne pas rouvrir :** zones d'air retirées du bureau par `desktop: null` (0b) au lieu d'une enveloppe (T7, T8) ; air sous le contenu prouvé par la mesure bloquante (T8, étape 6) ; suppression de `useNextQuestsOpen` et de sa clé `localStorage`, RG-21 réécrite (T5, T10) ; 3 + 2 colonnes à 1440 px d'écran, seuils 600 / 904 / 1448 px (T6) ; pastilles de progression en rond coloré par type (T6) ; `QuestActionsMenu` consommé tel que 0c le livre (T3).
