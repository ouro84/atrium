# Les salles d'Atrium : « Le Cabinet des feuilles » — design d'implémentation

> Date : 2026-10-21. Issues : #190 (Exposition), #191 + #192 (Réserve, inspecteur en lecture seule), #193 (Panthéon), #195 (Inspecteur), #196 (Profil, forme), #197 (Entrée). Exclues volontairement : #194 (Atelier), #198 (logo).
> Ce document décrit ce qui est décidé et le contrat entre les PR. Les plans (un par PR) sont dans `docs/superpowers/plans/2026-10-21-salles-*.md`.

## 1. Intention

Faire d'Atrium un **musée de cartes** qui a une scène, plus un jeu de tuiles posées sur une photo d'atrium. Après deux concours de design (neuf artistes-boucles, quatre jurys), le propriétaire a retenu le portfolio **D, « Le Cabinet des feuilles »** : un cabinet d'arts graphiques où les cartes sont des feuilles rares, montées en passe-partout sous leur projecteur (Exposition), rangées à plat en chemises (Réserve), tirées en planches au catalogue (Panthéon), saluées par un billet d'entrée perforé (Entrée), ouvertes en fiche de conservation (Inspecteur), consignées dans un carnet (Profil). Le jour a des carreaux de soleil et un feuillage qui ne bouge que dans la lumière ; la nuit, des festons de projecteur. L'idle (lumière qui respire, poussière, nuage) est visible, lent, jamais agité.

Le jury final a noté la boucle 11 à **4,0 pondéré (4·4·4·4·4)**. C'est le point de départ à reproduire, pas à dépasser.

## 2. Source de vérité visuelle (non suivie par git : lire par chemin absolu)

- Prototype retenu : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/` (`salles.css` = socle commun, 858 lignes ; le CSS propre à chaque salle est dans le `<style>` de sa page HTML ; `common.js` ; `NOTES.md` ; `assets/`).
- Verdict du jury sur cette boucle : `…/concours-salles-2/jury/boucle-11/verdict-d.md` (10 défauts connus, section 6).
- Gain de la boucle 12 à reprendre (« soleil du tilleul », bureau de jour seulement) : `…/concours-salles-2/d/boucle-12/` (`NOTES.md`, `assets/tex/soleil-tilleul*.webp`, `tools/soleil-tilleul.cjs`, règles de `salles.css:430-441`).
- Maquettes à la main de la direction : `…/concours-salles-2/d/boucle-11/idle.html` (les six salles vivantes).
- Cartes : toujours le vrai `CardBase`. Le prototype montre des captures PNG, l'application rend le composant.

## 3. Buts, non-buts, anti-buts

**Buts.** Reproduire la direction de la boucle 11 dans l'application, sans toucher aux règles métier (RG-01 à RG-26) ; respecter le budget d'idle mesurable (§6) ; tout en jetons, jour et nuit ; garder tous les noms accessibles et sélecteurs que les e2e lisent.

**Non-buts.** L'Atelier (#194) et le logo (#198). Aucune nouvelle fonctionnalité au-delà de ce que décrivent les issues. Les données de démo du prototype (créatures répétées, projets inventés), les photos de journal générées, la barre « régie », le sélecteur d'état, `idle.html`, `tools/` ne sont pas portés.

**Anti-buts (un échec même si tout compile).**
- Une fausse lumière : projecteur ou rai en polygone ou en dégradé linéaire. La lumière est une image pré-rendue floue à canal alpha, ou une lueur radiale douce.
- Une ombre de feuillage sans source de lumière dans son voisinage.
- Une couche animée sur un recto de carte ou sur du texte ; plus de 3 couches animées sur téléphone (6 sur bureau) ; `filter`, `backdrop-filter` ou `mix-blend-mode` sur une couche animée ; autre chose que `opacity`, `translate`, `rotate`, `scale` animé.
- Un nouvel idle qui coûte des images/s : Entrée au téléphone de nuit et Exposition de jour sur bureau doivent rester à 60 images/s (CPU 4×).
- Reprendre les positions d'air en pixels absolus par page et par largeur du prototype.

## 4. Contraintes du projet (extraites de `CLAUDE.md`, à relire dans chaque plan)

Tout est jeton (`@theme static`, pas de hex ni d'`oklch()` en littéral dans un composant, pas de `dark:`) ; les deux blocs nuit de `app/globals.css` restent textuellement identiques et hors `@layer` ; ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*` ; `body` garde `background-color: var(--color-void)` ; `public/` n'est pas précaché sauf liste blanche (`PRECACHED_PUBLIC_FILES` de `next.config.ts`) ; tout modal passe par `Dialog`, tout nouveau bouton par `Button`, tout champ par `Field` ; cibles ≥ 44 px ; trois états UI (loading, error, empty) ; sélecteurs de comptage scopés à `main [role="list"] > li` ; un seul `Button` primaire par section du Profil ; les PNG/WebP générés ne s'éditent jamais à la main (script à graine fixe) ; Tailwind v4 (vérifier la doc avant une classe douteuse) ; `app/layout.tsx` : `ToastProvider` enveloppe tout.
Tests gardes à ne pas casser : `lib/__tests__/design-contrast.test.ts` (chaque surcharge nuit remplace un jeton jour existant, paires de texte ≥ 4,5:1), `lib/__tests__/atrium-decor.test.ts` (à remplacer en 0b), `lib/theme.test.ts`, `lib/__tests__/app-bottom-inset.test.ts`, `components/card/CardBase.module.css.test.ts`, e2e `responsive`, `touch-targets`, `card-lifecycle`, `next-quests`, `dormant-cards`, `core-loop`, `quest-steps`, `journal`, `quest-edit`, `card-fullscreen`, `pantheon-*`, `theme`, `profil-stats`, `dodojo`, `auth`, `pwa`.

## 5. Découpage en PR et dépendances

| PR | Contenu | Dépend de | Issue(s) |
|---|---|---|---|
| **0a Matières** | jetons `--color-mat-*` / `--mat-*`, assets et scripts de génération, `lib/salle-grain.ts`, `<Grain>`, garde d'idle | `main` | socle |
| **0b Cadre** | `<Wall>` (remplace `AtriumBackdrop`), `<Air>`, `<RoomShell>`, `<RoomHead>`, restyle de `AppNav`, `TabBar`, `RoomTitle`, `Button` (état indisponible dessiné), `ToastProvider`, retrait de la condition « décor seulement connecté », `AirZone.desktop?: null`, variable `--mat-crown-img` | 0a | socle, #197 (décor) |
| **0c Inspecteur, actions en lecture seule** | l'inspecteur s'ouvre depuis la Réserve et le Panthéon avec « Exposer » (principal) et « Supprimer » (menu ⋯, confirmation) ; seul auteur des ajouts à `QuestActionsMenu` (`ariaLabel`, `triggerClassName`, item `tone` et `ariaLabel`) ; seul propriétaire de `app/reserve/page.tsx` (type `ReserveCard`, quêtes avec sous-étapes, matériel, photos, `expositionFull`) et de l'ouverture de `CardInspector` depuis `ReserveClient` | 0b | #192, début de #191/#193 |
| **1 Exposition** | socles/montages sous projecteur, cartel, carrousel mobile, tiroir, assoupie, coche, Remiser (menu ⋯ du cartel) | 0c | #190 |
| **2 Réserve** | mise en page seule : chemises par catégorie, pochettes, filtres compacts, plus de boutons dans la grille (données et inspecteur livrés par 0c) | 0c | #191 |
| **3 Panthéon** | planches avec plaque (n° de catalogue, date, durée), cachet, hors-texte UR/LR ; « Supprimer » vit seulement dans l'inspecteur (0c) | 0c | #193 |
| **4 Entrée** | login, reset, offline « Le musée est fermé » (billet) | 0b (branche après la fusion de 0c) | #197 |
| **5 Profil** | carnet à six sections | 0b (branche après la fusion de 0c) | #196 |
| **6 Inspecteur** | fiche de conservation : en-tête lapidaire, carte plus grande, stades, journal, visionneuse, plein écran | 0c, 2, 3 | #195 |

**Ordre de fusion définitif** : 0a, 0b, 0c, puis 1, 4 et 5 en parallèle, puis 2 et 3 en parallèle, puis 6. Chaque PR met à jour `CLAUDE.md` (et `DESIGN.md` quand il change une règle) dans le même commit. Branches : `feat/salles-0a-matieres`, `feat/salles-0b-cadre`, `feat/salles-0c-inspecteur-lecture-seule`, `feat/salles-1-exposition`, `feat/salles-2-reserve`, `feat/salles-3-pantheon`, `feat/salles-4-entree`, `feat/salles-5-profil`, `feat/salles-6-inspecteur`.

## 6. Contrat de la brique commune (0a et 0b)

Les plans 1 à 6 s'appuient sur ces noms. Un plan qui a besoin d'un autre nom le demande à la PR 0a/0b, il ne l'invente pas dans sa PR.

### Jetons (PR 0a, `app/globals.css`)
- Couleurs de matière : `--color-mat-<nom>` dans `@theme static` (valeurs jour de `d/boucle-11/salles.css:14-116`), surchargées en nuit dans **les deux** blocs nuit (valeurs de `:179-233`). Familles : passe-partout (`board`, `board-core-lit`, `board-core-shade`, `board-backing`, `board-ur`, `board-ur-fillet`, `board-lr`, `board-lr-core`, `board-off`, `board-ur-off`, `board-lr-off`), mur (`cimaise`, `cimaise-line`, `rail`, `wall-edge`, `wall-floor`), lumière (`ambient`, `shadow-spot`, `shadow-sky`), chemise (`folder`, `folder-edge`), papier cristal (`tissue`, `tissue-fold`, `tissue-edge`), papiers du Panthéon (`sheet-1` à `sheet-4`), planche (`plate`, `plate-2`, `plate-ink`, `plate-muted`, `plate-rule`, `rake`), carnet (`cover`, `cover-ink`), tampon (`stamp`, `stamp-ht`), filets et ombres (`rule`, `rule-strong`, `shadow`, `shadow-deep`). **`--color-mat-ambient` existe** (reflet sous les passe-partout, lu par le prototype). Il n'existe **pas** de `--color-mat-ink`, `--color-mat-crown-hi` ni `--color-mat-plate-glow` : ces trois noms du prototype ne sont pas des couleurs (voir les variables non colorées). Le plan 0a produit la table exacte nom → valeur jour → valeur nuit (42 jetons).
- Variables non colorées : `--mat-plaster-opacity`, `--mat-badigeon-opacity`, `--mat-scallop-opacity`, `--mat-wash-opacity`, `--mat-daylight`, `--mat-grain-opacity`, `--mat-cloth-opacity`, `--mat-crown-hi` et `--mat-plate-glow` (des **nombres** : crête de la couronne, opacité du halo du hors-texte), `--mat-sky` (pile d'images de la verrière, `none` la nuit ; ses `var(--sky-pos|size|size3)` se résolvent **sur `:root`**, où `--mat-sky` est déclarée : une salle qui déplace la verrière pose ces variables sur `:root`, pas sur un descendant), `--mat-ink: url('/salles/tex/ink.webp')` (masque d'encre des tampons, **jour seulement**, fixe dans les deux thèmes). Valeur jour dans le `:root` jour, valeur nuit dans les deux blocs nuit (comme `--atrium-*` aujourd'hui). **PR 0b** ajoute `--mat-crown-img` (image de la couronne de la feuille accrochée de l'Entrée : jour `url('/salles/lumiere/verriere-tilleul.webp')`, carreau de soleil ; nuit `url('/salles/lumiere/crown.webp')`), jour dans `:root`, nuit dans les deux blocs nuit textuellement identiques.
- Paires de texte ajoutées à `design-contrast.test.ts` pour chaque couple encre/fond de matière (`plate-ink` sur `plate`, `cover-ink` sur `cover`, l'encre de thème `--color-ink` sur `board`, etc.), jour et nuit. Les tampons sont testés **composés** à leur opacité réelle (≈ 0,7 sous le masque d'encre) : `stamp` sur `board`, `folder`, `sheet-*` et `stamp-ht` sur `plate`, `plate-2`, ≥ 4,5:1 jour et nuit (0a fonce ou éclaircit ces deux jetons jusqu'à tenir le seuil).

### Assets et scripts (PR 0a)
- `public/salles/tex/` : `paper-1..6`, `cloth-1..5`, `plaster-1..5`, `badigeon-1..5` (WebP, 256 px pour papier et toile, 384 px pour enduit et badigeon). `public/salles/lumiere/` : `scallop`, `crown`, `halo`, `lamp`, `wash`, `motes`, `leaves`, `verriere`, `verriere-tilleul(-2)`, `soleil-tilleul(-2)` (WebP avec alpha). Hors précache.
- `scripts/salles/gen-textures.mjs` (papier, toile, enduit : portage de `d/boucle-11/tools/gen-tex.cjs`, `sharp`, graine fixe, tuilage parfait) et `scripts/salles/gen-lumieres.mjs` (scallop, crown, halo, lamp, wash, motes, leaves, soleil du tilleul : portage de `tools/assets.cjs`, `gen-matiere.cjs`, `gen-verriere.cjs`, `verriere-tilleul.cjs`, `teinte-tilleul.cjs` et de `d/boucle-12/tools/soleil-tilleul.cjs`). `verriere.webp` est **reproductible** (`gen-verriere.cjs` redonne les octets du prototype, porté dans `gen-lumieres.mjs`). **La seule entrée non reproductible**, commitée telle quelle, est la photo source du badigeon `scripts/salles/sources/badigeon-source.jpg` (sortie Cloudflare du concours) ; le badigeon est régénéré depuis elle à l'octet près. Le masque `public/salles/tex/ink.webp` est extrait tel quel de la data-URL du prototype (sha256 vérifié). Provenance dans `scripts/salles/README.md`. Aucun chemin absolu Windows dans les scripts.

### Modules (PR 0a et 0b)
- `lib/texture-placement.ts` : exporter `fnv1a(input: string): number` et `mulberry32(seed: number): () => number` (aujourd'hui privés). Rien d'autre ne change.
- `lib/salle-grain.ts` (0a) : `type GrainKind = 'paper' | 'cloth' | 'plaster' | 'badigeon'` ; `GRAIN_VARIANTS: Record<GrainKind, number>` (6, 5, 5, 5) ; `interface GrainPlacement { kind: GrainKind; variant: number; src: string; x: number; y: number; size: number; rotate: number; opacity: number }` ; `grainPlacement(id: string, kind: GrainKind): GrainPlacement` (déterministe : variante, décalage, échelle, rotation 0 à 360°, opacité ×0,8 à 1,15) ; `grainStyle(id: string, kind: GrainKind): Record<string, string>` (variables `--g-img`, `--g-x`, `--g-y`, `--g-size`, `--g-rot`, `--g-op`). Test : pour 200 identifiants, les quatre `kind` sortent tous (garde contre le bug `/s+/` du prototype, `common.js:239`), toutes les variantes de chaque `kind` sont atteintes, la sortie est stable pour un même `id`.
- `components/salle/Grain.tsx` (0a) : `Grain({ id, kind, className? })` rend un `<span aria-hidden="true" data-grain={kind}>` stylé par `grainStyle`. CSS Module `Grain.module.css`.
- `components/salle/Wall.tsx` (0b, composant serveur) : décor fixe `z-index: -1`, `aria-hidden`, qui remplace `AtriumBackdrop` : enduit et badigeon placés par `grainPlacement('wall', …)`, vignette (`wall-edge`, `wall-floor`), verrière statique le jour (`--mat-sky`). `IdlePause` est conservé. `AtriumBackdrop`, ses assets de décor (`public/atrium/*.webp`) et les variables `--atrium-*` sont retirés du précache, du CSS et des tests dans cette PR.
- `components/salle/Air.tsx` (0b) : `type AirLayer = 'leaves' | 'lamp' | 'motes' | 'sun'` ; `interface AirZone { layer: AirLayer; x: string; y: string; w: string; h: string; lo: number; hi: number; period: number; delay?: number; mobile?: Partial<AirZone> | null; desktop?: null }` (longueurs CSS relatives au conteneur `RoomShell`, jamais à la page ; `mobile: null` retire la zone sous 768 px, `desktop: null` la retire dès 768 px, symétrique) ; `Air({ zones }: { zones: AirZone[] })` rend des `<span data-air={layer}>` dans une racine `aria-hidden="true"` (`div[data-testid="salle-air"]`), posés sous le contenu (`z-index` de l'échelle `--z-*`, `--z-air`), animés en `opacity`, `translate`, `rotate` et `scale` seulement ; avertit en dev si plus de 3 zones visibles sur téléphone ou 6 sur bureau ; aucune zone ne recouvre un recto de carte ni du texte (les salles déclarent les zones dans les marges du mur). L'air reste **sous** le contenu ; la PR 1 (première salle mesurée) le vérifie par une étape de mesure bloquante (`measure-idle.mjs`) : idle mort ou images/s en chute → arrêt et signalement au lead, qui décide seul d'un repli (air au-dessus avec masque `clip-path` sur téléphone, comme la boucle 11).
- `components/salle/RoomShell.tsx` (0b) : `RoomShell({ salle, air, children })` avec `salle: 'exposition' | 'reserve' | 'pantheon' | 'entree' | 'profil' | 'inspecteur'` ; rend le wrapper des salles (`relative mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10`) : **la classe `max-w-page` reste** (`e2e/responsive.spec.ts:127`). Remplace les sept copies du wrapper (`ExpositionClient`, `ReserveClient`, `PantheonClient`, `app/pantheon/page.tsx`).
- `components/salle/RoomHead.tsx` (0b) : `RoomHead({ title, meta?, children? })` sur `RoomTitle` ; le `h1` garde le texte exact du titre (un seul `heading` de ce nom par page : `e2e/isolation.spec.ts`).
- Restyles (0b), sans changer les exports, les noms de landmarks (« Navigation principale », « Onglets »), `isActive`, ni le contrat `--app-bottom-inset` : `AppNav`, `TabBar`, `RoomTitle`, `Button` (l'état indisponible est dessiné : filet en tirets, cadenas, jamais l'opacité seule ; `aria-disabled` reste `aria-disabled`), `ToastProvider` (même zone `role="status"` « Notifications », même position).
- Idle (0a et 0b) : règle globale `html[data-idle="paused"]` qui met en pause toutes les animations de salle ; sous `prefers-reduced-motion`, la lumière est **figée à un bel instant** (≈ 85 % de la crête) et non éteinte ; garde `lib/__tests__/idle-budget.test.ts` (0a) : tout `@keyframes` des CSS Modules `components/salle/**` et des salles n'anime que `opacity`, `translate`, `rotate`, `scale`, aucun `filter`/`backdrop-filter`/`mix-blend-mode` sur une règle qui porte une `animation`, un bloc `prefers-reduced-motion` existe dans chaque module qui anime.
- Outil de mesure manuel (0a) : `scripts/salles/measure-idle.mjs` (Playwright + CDP, CPU 4×) : écart d'images sur 255 entre 0-5 s et 5-10 s, images/s avec témoin figé dans la même passe, nombre de couches animées. Port de `d/boucle-11/tools/idle.mjs` et `fps.mjs`. Sert aux PR de salle pour prouver le budget.

## 7. Ce que les plans de salle doivent chacun produire

Pour sa salle : la liste des fichiers créés/modifiés avec leur responsabilité ; les contrats e2e et unitaires à préserver (noms accessibles, sélecteurs, textes exacts) et les tests adaptés ; l'abandon explicite de ce qui est mock dans le prototype ; le traitement de chaque état (nominal, vide, chargement, erreur, plus les états propres à la salle) ; la zone d'air déclarée (≤ 3 couches sur téléphone) ; la vérification manuelle (`measure-idle.mjs` + captures jour/nuit, bureau/téléphone) ; la mise à jour de `CLAUDE.md`.

## 8. Mes choix (à relire, ce ne sont pas des décisions du propriétaire)

1. `Wall` remplace `AtriumBackdrop` pour **toutes** les pages, connectées ou non (le prototype n'a pas de photo d'atrium ; #197 voulait déjà le décor hors connexion). C'est un changement visible sur Atelier et Profil avant leurs PR : leurs tuiles `surface` restent lisibles sur le mur.
2. Le restyle de la nav, de `RoomTitle`, de `Button` et du toast est dans la PR 0b (le prototype les redessine, et chaque salle en dépend).
3. Le « soleil du tilleul » de la boucle 12 est repris sur bureau de jour pour Réserve, Panthéon, Profil et Inspecteur (l'Entrée porte le même carreau en couronne de la feuille accrochée, `--mat-crown-img`, pas en zone d'air `sun` ; le jury juge ses défauts 1 et 3 réglés, sans couche ajoutée). Le téléphone de jour reste celui de la boucle 11 (défaut connu : l'ombre passe derrière le titre) ; chaque plan de salle le traite en **retirant** la zone sur téléphone plutôt qu'en ajoutant du mouvement.
4. CSS Modules pour les couches de lumière et de texture (comme `CardBase`), Tailwind pour la mise en page, jetons partout.
5. L'offline (`/offline`) ne précache qu'un jeu minimal de textures (liste blanche étendue, ≤ 150 Ko) ; le reste de `public/salles/` est servi hors précache. Le plan 4 fixe la liste et bumpe la révision (`offline-v1` → `offline-v2`).
6. La PR 0c est séparée : l'inspecteur est modifié par #192 (Réserve), #193 (Panthéon) et #195 ; sans PR commune, deux salles en parallèle se heurtent dans `CardInspector.tsx`.
7. `idle.html` du prototype n'est pas porté ; la mesure se fait par `measure-idle.mjs`.
8. L'air reste posé **sous** le contenu (§6) ; le repli « air au-dessus avec masque `clip-path` sur téléphone » n'est codé que sur ordre du lead, après la mesure bloquante de la PR 1.

## 9. Laissé au constructeur

Noms internes des classes CSS, découpage fin des fichiers sous `components/salle/<salle>/`, valeurs numériques des zones d'air tant que la mesure d'idle (§3, §6) et les captures jour/nuit les valident, formulation des textes d'aide non fixés par une issue.

## 10. Décisions du propriétaire (2026-10-21)

Tranchées (« go sur tes recommandations ») ; les plans les appliquent et ne les rouvrent pas.

1. `QuestActionsMenu` : la PR 0c en est le seul auteur (props `ariaLabel`, `triggerClassName` ; item `tone`, `ariaLabel`) ; les PR 1 et 6 la consomment sans la modifier ; les PR 1 et 3 dépendent de 0c.
2. Réserve : 0c possède `app/reserve/page.tsx`, `ReserveCard`, le chargement complet, `expositionFull` et l'ouverture de l'inspecteur ; la PR 2 ne fait que la mise en page ; bouton d'ouverture `Consulter {name_base}` ; Exposition pleine : `Exposer {name_base} · complet` (texte de 0c).
3. `--mat-crown-img` livrée par 0b (jour `verriere-tilleul.webp`, nuit `crown.webp`, deux blocs nuit identiques), consommée par la PR 4.
4. Spec corrigée (§5 ordre de fusion, §6 verrière reproductible, `--mat-ink`, nombres `--mat-crown-hi`/`--mat-plate-glow`, `--color-mat-ambient`, `--mat-sky` sur `:root`, `--mat-crown-img`, `AirZone.desktop`) et cette liste ajoutée.
5. `AirZone.desktop?: null` implémenté en 0b ; la PR 1 l'utilise à la place d'une enveloppe `md:hidden`.
6. Air sous le contenu ; étape de mesure bloquante en PR 1 (idle ≥ 1,5/255, 60 images/s CPU 4× au bureau de jour) ; échec → arrêt et signalement, repli décidé par le lead.
7. Panthéon : « Supprimer » vit seulement dans l'inspecteur (menu ⋯ de 0c) ; la plaque ne propose que « Ouvrir la fiche » ; n° de catalogue = rang d'archivage, cachet « ATRIUM · CATALOGUE », aucune zone d'air sur téléphone.
8. Exposition à 1440 px d'écran : 3 + 2 colonnes (seuils de conteneur 600 / 904 / 1448 px, carte ≥ 220 px).
9. Réserve sans « Grouper par catégorie » ni tri par catégorie, chemises de la plus garnie à la moins garnie, 3 tris ; bandeau « Prochaines quêtes » retiré du bureau, tiroir fermé sur téléphone, plus de `localStorage`, RG-21 réécrite ; `/offline` : la barre de navigation dans le HTML précaché est documentée dans `CLAUDE.md`, sans PR dédiée.
10. Tampons : 0a renforce `--color-mat-stamp` et `--color-mat-stamp-ht` jusqu'à ≥ 4,5:1 composés à l'opacité réelle du tampon (≈ 0,7), jour et nuit, paires composées testées.
11. Entrées hors dépôt de 0a déplacées dans `docs/superpowers/prototypes/concours-salles-2/d/salles-0a-inputs/` (mêmes sha256).
12. Défauts gardés : barre du haut ni collante ni floutée ; toasts à `calc(var(--app-bottom-inset, 0px) + 1rem)` ; aucune lumière animée sur téléphone de jour (Panthéon, Inspecteur, Profil) ; air de salle en pause derrière tout dialogue (`data-modal-open`, PR 6) ; « Retourner » et région « Matériaux » inchangés ; stade inatteignable sans onglet, expliqué dans la note ; pastilles de l'Exposition = ronds de progression colorés par type ; exécution en sous-agents dans des worktrees isolés, le lead pousse, ouvre la PR et fusionne.
