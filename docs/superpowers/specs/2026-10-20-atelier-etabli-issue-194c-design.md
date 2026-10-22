# L'Atelier en établi du graveur : « la plaque témoin » (issue #194, PR c)

> Date : 2026-10-20. Suite de la PR a (#219) et de la PR b (#220, `2026-10-20-atelier-inauguration-issue-194b-design.md`).
> Cette PR ferme #194.
> Source visuelle (fait foi) : le prototype retenu par le propriétaire, e3 du mini-concours de l'établi au tour 8,
> `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/194-etabli-plaque-temoin/`
> (checkout principal, non versionné : `artists/e3/index.html`, planches `planches/r8/`, brief, notes). Artefact de
> comparaison : https://claude.ai/artifact/FTP7kaea6QuenvSRpSrPsa (onglet « tour 8 »).

## 1. Objectif

Remplacer le formulaire actuel de `/atelier` (`AtelierForm`, « Invocation », champs empilés, « Options avancées »
en `<details>`) par **l'établi du graveur** : dans le même cabinet sombre que le reveal, un bon de gravure assumé
comme formulaire et une **plaque témoin** où chaque réponse se grave aussitôt (titre, pastille de type, PV,
rareté au biseau, poinçons de la créature). À la soumission, la plaque témoin prend la place exacte de la plaque du
graveur : le reveal de la PR b commence sans coupure. Les indices dont on dispose (type, rareté forcée) s'inscrivent
au cartel dès la soumission.

## 2. Décisions du propriétaire (grilling du 2026-10-20, ne pas rouvrir)

| # | Décision |
|---|---|
| Q1 | La page Atelier devient l'établi du graveur, dans le cabinet du reveal (rien de romain, pas de forge). |
| Q2/Q10 | Maquette B rejetée, A = repli. Mini-concours ; **e3 « la plaque témoin »** retenue, musclée sur 3 tours (tour 8 : 7/10 strict, aucun défaut majeur). |
| Q3 | Le type est annoncé dès le choix de la catégorie : pastille aplat `type-X` + `type-X-ink` avec son nom (« Feu »), bien visible. |
| Q5 | Recette sur la preview avec le vrai LLM, en SR forcée et en LR forcée. |
| Q6 | Cartel dès la soumission : type, et rareté si elle est forcée. La **matière** (couleur du cartel, cachet) n'arrive qu'avec la carte. |
| Q7 | Pas de streaming de `/api/generate` (JSON validé d'un bloc, cascade de repli). Décision documentée. |
| Q8 | Le nom de la carte entre dans le statut (« L’illustration de {nom} est peinte… ») ; les PV ne sont pas annoncés. |
| Q9 | Titre de salle « Atelier », sous-titre « Décris ton projet : le graveur en tirera ta carte. ». |
| Q11 | Aucune coupure : la plaque de l'établi devient celle du graveur. |
| Q12 | Une seule PR c : spec, plan, exécution en sous-agents, recette. |
| Q13 | Accessibilité, pas de romain, jetons seuls, assets existants. |
| Q14 | Prop optionnelle `hint?: { typeLabel: string; rarity?: CardRarity }` sur `RevealOverlay` et `RevealScene`, invisible pour le moteur. |
| (a) | Les marques de la plaque témoin (pastille, PV, rareté, poinçons, titre) **s'effacent quand la gravure commence** : la plaque du moteur grave le vrai dos, sans surimpression. |

## 3. Le récit

1. **Arrivée** (`/atelier`) : le cabinet (mur d'enduit, image floue de l'atelier, vignette, feston de la lampe) ;
   le titre de salle en texte mural ; la plaque témoin sous la lampe ; à côté (bureau) ou dessous (téléphone),
   le bon de gravure. Sur la plaque, en attente : pastille pointillée « type à venir », « — PV », la fenêtre en arche
   « créature au choix de l’Atelier », le champ du titre (cadre plein doré, placeholder « ex : Monter une cuisine
   IKEA »). Sous la plaque (bureau) : « le cartel dira — le type, dès la catégorie choisie ». Au pied du bon :
   « Requis : le titre, la catégorie » (losange pointillé), bouton « Graver la carte ».
2. **Titre** : il s'écrit dans le cartouche de la plaque (vrai `<textarea>`, Cinzel, centré). Entrée = soumettre.
   En-tête du bon : « Titre : sur la plaque ← / ↑ », puis « Titre gravé ✓ ».
3. **Catégorie** : liste de radios en deux colonnes (nom + point de la couleur du type + nom du type), un seul signe
   de choix pour tout le bon, **le losange d'or**. Au choix : la pastille du type est frappée sur la plaque (coin haut
   gauche) et à côté de la légende « Catégorie » (« Type [FEU] ») ; le cartel annoncé passe à « Feu ».
4. **Consignes au graveur** (bouton dépliant, « Facultatif : rareté, durée, créature ») :
   - la liste des catégories se replie en une rangée « Cuisine · Feu · Changer » ;
   - **Rareté** : cinq échantillons de matière (Libre en pointillé, SR pierre, SSR acier brossé, UR argent,
     LR or), sigle frappé dessus ; le biseau de la plaque prend la matière et « ◇ LR ◇ » se grave dans la fenêtre ;
     l'intitulé dit « LR — Maîtrise rare » ;
   - **Durée** : règle graduée de laiton (0 à 40 h, « libre » à 0) et champ exact en heures (0,5 à 200, pas 0,5) ;
     « 6 h = 60 PV » ; « 60 PV » frappé au coin de la plaque ;
   - **Créature** (Libre, Bête, Chimère, Automate, Élément) et **Registre** (Libre, Attachant, Grossier,
     Impassible) : des poinçons (disque d'acier au glyphe ; choisi, cuivre doré) ; les glyphes se frappent dans la
     fenêtre de la plaque ;
   - **Un mot au graveur** : billet de papier réglé (500 caractères, compteur).
5. **Erreurs** : soumission sans titre ou sans catégorie → « Il manque : le titre, la catégorie » (alerte au pied),
   message sur la plaque (« Donne un titre au projet. ») ou sous la liste (« Choisis une catégorie : elle donne son
   type à la carte. »), focus sur le premier champ fautif. Échec de `/api/generate` : retour à l'établi, saisie
   intacte, message d'erreur au pied du bon (`role="alert"`).
6. **Soumission** : le bon, le titre de salle, l'annonce du cartel et la navigation s'effacent (~200-380 ms) ; la
   plaque témoin glisse et grandit jusqu'à la place exacte de la plaque du graveur (≤ 950 ms ; en mobile depuis la
   vignette) ; le cartel s'inscrit dessous (réglure, puis « LR — Maîtrise rare · Feu » ou « Feu »), puis le statut
   « L’Atelier compose ta carte… ». Le reveal de la PR b prend la suite : quand la pointe sèche commence, les marques
   de la plaque témoin s'effacent (décision (a)).
7. **Carte connue** : le cartel prend la matière de la rareté réelle (texte final, cachet sauf SR), le statut
   devient « L’illustration de {nom} est peinte… ». La suite (dévoilement, état final, « Continuer ») est celle
   de la PR b, inchangée.

Mobile (< 768 px) : la plaque est grande quand on écrit le titre ; dès qu'on travaille dans le bon (focus, choix,
tape), elle se réduit en **vignette** en haut à droite (la pastille, les PV, la rareté et le titre restent lisibles)
et le bon remonte ; toucher la vignette (bouton « Agrandir la plaque pour modifier le titre ») la rend grande et
focalise le titre. Avec les consignes ouvertes, le bon entier tient à l'écran (390 × 844), commentaire compris.

## 4. Architecture

### 4.1 Logique pure : `lib/atelier/etabli.ts`

- Options : `ETABLI_FAMILIES` (valeur, libellé court, libellé complet, clé de glyphe : `animal-reel` Bête / Animal
  réel, `animal-fantastique` Chimère / Animal fantastique, `objet-mecanique` Automate / Objet ou machine animé,
  `mineral-elemental` Élément / Minéral ou élémental), `ETABLI_REGISTERS` (`mignon` Attachant, `brut` Grossier,
  `noble` Impassible). Les valeurs sont celles de l'API (inchangées).
- `pvForHours(hours: number | null): number | null` (`round(h × 10)`, RG-05 ; `null` hors (0 ; 200]).
- `missingFields(title: string, category: string | null): ('title' | 'category')[]` et le texte de la ligne
  « Requis : … » / « Il manque : … ».
- `buildGeneratePayload(fields)` : le corps de `POST /api/generate`, n'envoie que les champs renseignés (contrat
  actuel d'`AtelierForm`, à l'identique).
- `etabliHint(category: Category | null, rarity: CardRarity | null): RevealHint | null` →
  `{ typeLabel: TYPE_LABELS[category.element], rarity? }`.
- Les glyphes (SVG inline des poinçons) vivent dans le composant, pas dans `lib/`.

### 4.2 Le cabinet partagé : `components/atelier/CabinetWall.tsx`

Le mur du reveal (enduit bas et haut, atelier flou et sa respiration finie, vignette) est extrait de `RevealScene`
dans un composant `CabinetWall` (CSS déplacée de `RevealScene.module.css` vers `CabinetWall.module.css`, sans
changement visuel). `RevealScene` et l'établi le rendent tous deux : à la soumission, le décor ne bouge pas.

### 4.3 Le reveal : `hint`, statut nommé, entrée continue

- `RevealOverlay` et `RevealScene` reçoivent `hint?: RevealHint` (`type RevealHint = { typeLabel: string; rarity?:
  CardRarity }`, exporté de `lib/reveal.ts`). **Le moteur ne le voit pas** (Q14).
  - Carte inconnue + `hint` : le cartel affiche `hint.rarity ? cartelText(hint.rarity, hint.typeLabel) :
    hint.typeLabel`, à l'encre neutre (`on-scrim`), sans cachet.
  - Carte connue : le texte de la carte remplace celui de l'indice par un fondu croisé piloté en CSS sur
    `data-step='painting'` (posé par le moteur) ; la matière arrive avec la carte (Q6).
- Statut : `STATUS_COPY.painting` devient `paintingStatus(name: string): string` → « L’illustration de {name} est
  peinte… » (Q8 ; aucun PV annoncé). `/dev/reveal-lab` suit.
- Entrée : `RevealScene` reçoit `entrance?: 'fade' | 'continuous'` (défaut `'fade'`, comportement de la PR b).
  `'continuous'` est passé au moteur en option de constructeur (`{ reduced, continuous }`) : la colonne, les traits
  de coupe, l'ombre, le feston et la réglure du cartel sont posés à leur état visible sans fondu d'entrée, parce que
  l'établi les montrait déjà. C'est une option de mise en scène, pas un indice : Q14 tient (le moteur ignore le type
  et la rareté forcée). `RevealOverlay` transmet `entrance`.

### 4.4 L'établi : `components/atelier/etabli/`

- `Etabli.tsx` (client, remplace `AtelierForm`) : état contrôlé du bon (titre, catégorie, rareté, heures,
  famille, registre, commentaire), mode vignette mobile, ligne « requis », erreurs, puis soumission : promesse de
  `/api/generate` (même `fetch` et mêmes messages qu'aujourd'hui), passation (§4.5), puis `RevealOverlay`
  avec `hint` et `entrance="continuous"`. Le bon reste **monté et masqué** sous l'overlay : un échec rend la saisie
  intacte. Redirections inchangées (`HAND` → `/exposition`, `DECK` → `/reserve`).
- `EtabliPlate.tsx` : la plaque témoin (présentationnelle ; reçoit les valeurs et le `textarea` du titre) ; biseau
  de matière par `data-rar`, pastille, PV, fenêtre (glyphes, « ◇ LR ◇ »), cartouche du titre, traits de coupe ;
  bouton miroir de la vignette mobile.
- `EtabliSheet.tsx` : le bon de gravure (`<form>` : légendes, `fieldset` + vrais `input type="radio"` pour la
  catégorie, la rareté, la famille et le registre ; `input type="range"` et `input type="number"` pour la durée ;
  `textarea` du commentaire ; ligne « requis » ; erreur ; `Button type="submit"` « Graver la carte »).
- Styles : `Etabli.module.css` (et modules par composant si utile). Jetons seuls : `--color-reveal-*`, `card-*`,
  `type-*`, `scrim`, `on-scrim`, `primary`, `on-primary`. Les teintes de l'écritoire (fond du bon, fond de champ,
  filet, encre secondaire, marque d'or) deviennent des jetons `--color-reveal-desk*` dans `@theme static`, fixes
  jour et nuit comme les autres `reveal-*`, avec leurs paires de contraste dans `design-contrast.test.ts`.
- Titre de salle : un `<h1>` « Atelier » + `<p>` sous-titre, en texte mural sur le cabinet (`on-scrim`). **Pas
  `RoomTitle`** : il est stylé en jetons de thème (encre sombre sur fond clair le jour) alors que le cabinet est
  sombre jour et nuit, et la PR 0b des salles le redessine. Écart à Q9 sur le composant seulement ; le texte de Q9
  est respecté.

### 4.5 La passation

À la soumission valide, l'établi pose un calque fixe plein écran (`CabinetWall` + plaque + cartel + statut, au-dessus
de la barre du haut et de la barre d'onglets : couche `--z-modal`, sans `Dialog`) qui :
1. mesure la place de la plaque du graveur par un fantôme invisible qui porte la **même géométrie** que la scène
   (`--reveal-cw`, `--reveal-scale` et ses paliers, `--reveal-top` ; bloc comparé à `RevealScene.module.css` par le
   test existant, étendu) ;
2. anime la plaque témoin de sa place actuelle à celle-là (FLIP en `transform`, `cubic-bezier(.4, 0, .2, 1)`,
   920 ms en mobile, 950 ms au bureau), pendant que tout le reste s'efface ;
3. inscrit le cartel de l'indice et le statut « L’Atelier compose ta carte… » à la place exacte de ceux de la scène ;
4. monte `RevealOverlay` à l'arrivée (`entrance="continuous"`), puis se retire ; la plaque du moteur apparaît par
   son propre fondu de 360 ms, pendant lequel les marques de la plaque témoin s'effacent (décision (a)).
Mouvement réduit : pas de trajet, fondu de 200 ms, overlay monté aussitôt. Pendant la passation, aucun nouveau
clic ni Entrée ne relance une soumission.

### 4.6 La page

`app/atelier/page.tsx` charge les catégories actives (inchangé) et rend `Etabli`. États :
- **chargement** : `app/atelier/loading.tsx` (inchangé) ;
- **erreur de lecture des catégories** : `app/atelier/error.tsx` (inchangé) ;
- **aucune catégorie active** : l'établi s'affiche, la liste est remplacée par « Aucune catégorie active. Active-en
  une dans ton Profil. » et un lien vers `/profil` ; « Graver la carte » reste visible, la soumission affiche
  l'erreur de catégorie ;
- plus de 10 catégories : la liste s'allonge dans le bon, qui défile (indice « ↓ n catégories » au pied).

## 5. Accessibilité (non négociable)

Chaque champ est un vrai contrôle natif avec un nom accessible : « Titre du projet » (`textarea`), groupe
« Catégorie » (radios nommés par la catégorie), groupe « Rareté » (radios « Libre », « SR », « SSR », « UR », « LR »),
« Durée » (`range`, `aria-valuetext` « 6 heures, 60 PV » ou « libre, l’Atelier décide ») et « Durée exacte, en
heures » (`number`), groupes « Créature » et « Registre » (radios ; noms complets en `aria-label`, ex. « Chimère :
Animal fantastique »), « Un mot au graveur » (`textarea`, compteur en `aria-describedby`). La pastille de type est
annoncée (`aria-live="polite"`). Cibles ≥ 44 px, texte des champs ≥ 16 px sur mobile, contraste ≥ 4,5:1, focus
visible, clavier complet (Tab, flèches dans les groupes, Entrée dans le titre), `prefers-reduced-motion`. Les
contrôles de l'établi sont hors périmètre des primitives `Field` (comme l'interrupteur des catégories du Profil) :
ce sont des contrôles natifs habillés ; le bouton de soumission est un `Button`.

## 6. Contrats e2e à mettre à jour dans la même PR

`e2e/smoke.spec.ts` (tourne en prod après chaque déploiement) et `e2e/reveal-overlay.spec.ts` :
- `getByLabel('Titre du projet')` reste valable ;
- `getByLabel('Catégorie').selectOption(…)` → `getByRole('radio', { name: 'Tech' })` dans le groupe « Catégorie » ;
- `getByRole('button', { name: 'Invoquer la carte' })` → `{ name: 'Graver la carte' }` ;
- `getByText('Options avancées')` → `getByRole('button', { name: /Consignes au graveur/ })` ;
- `getByLabel('Rareté (forcée)').selectOption('UR')` → radio « UR » du groupe « Rareté » ;
- `getByLabel('Durée estimée (heures)')` → `getByLabel('Durée exacte, en heures')`.
Le dialogue « Révélation de ta carte » et son `status` ne changent pas.

## 7. Hors périmètre

Le streaming de `/api/generate` (Q7) ; tout changement de `/api/generate`, du LLM, des règles métier ; la nav
(`AppNav`, `TabBar`, restylées par la PR 0b des salles) ; le moteur du graveur hors option `continuous` ; `RoomTitle`.

## 8. Vérification

Tests unitaires (logique pure, composants, reveal), e2e mis à jour, captures jour et nuit, bureau 1440 × 900 et
téléphone 390 × 844, comparées aux planches `planches/r8/` du prototype (même planche standard : vide, catégorie,
consignes avec LR + 6 h + Chimère/Impassible, puis 0,3 / 0,9 / 1,8 / 3 s après soumission ; raccord jugé sur GPU
réel, cf. piège (2) du reveal). Recette du propriétaire sur la preview avec le vrai LLM, une carte en SR forcée et
une en LR forcée (Q5).

## 9. Écarts à l'exécution

Décisions prises pendant l'exécution du plan (journal `.superpowers/sdd/…/progress.md`) et écarts déclarés à la spec ci-dessus.

**Arbitrages (rulings)**
- Titre de salle sans `RoomTitle` (§4.4) : cabinet sombre jour et nuit ; à reprendre avec `RoomTitle` si la PR 0b le rend utilisable sur fond sombre.
- Glyphes des poinçons indexés par la valeur API (`animal-reel`…) dans le composant, sans clé de glyphe dans `ETABLI_FAMILIES`.
- `etabliHint(…, '')` pour « pas de rareté » ; `pvForHours` reçoit toujours la sortie de `parseHours`.
- `--e-ink` du prototype = `on-scrim`, `--e-focus` = `reveal-mark-hi`.
- Le bouton « Graver la carte » est identique jour et nuit : jetons fixes `reveal-press` / `reveal-on-press` (valeurs jour de `primary` / `on-primary`).
- La passation garde verts les tests de la Task 6 : sous jsdom (pas d'`Element.animate`) elle résout aussitôt.
- Documentation regroupée en Task 9 (un commit de doc séparé plutôt que des mises à jour au fil des tâches ; seules les mentions d'`AtelierForm` devenues fausses ont été corrigées plus tôt).
- Merge en squash après recette du propriétaire (Q5).

**Écarts déclarés**
- **Couche de la passation** à `calc(var(--z-modal) + 1)` et non `--z-modal` (§4.5) : `RevealOverlay` est un `Dialog` en `--z-modal` et se monte pendant que la passation est encore à l'écran ; il doit rester dessous.
- **`onDone`** sur `EtabliHandoff` (non prévu) : la passation se retire après son propre fondu, distinct de `onArrived` (montage de l'overlay).
- **Jetons ajoutés** à la liste de §4.4 : `--color-reveal-desk-mid` et `--color-reveal-desk-dim` (dégradé du bon, `--e-paper-mid` / `--e-paper-dim` du prototype), `--color-reveal-press` et `--color-reveal-on-press` (bouton), chacun avec sa paire de contraste.
- **Palier tablette 768 à 1279 px** (absent du prototype) : titre au-dessus de la plaque et du bon, la plaque bornée à la largeur restante ; le titre à gauche de la plaque ne tenait pas.
- **`--etabli-nav-h` = 65 px** (69 px au départ, mesuré avant la PR 0b) : `h-16` + 1 px de filet d'`AppNav` restylée par 0b ; copie assumée plutôt qu'un contrat `--app-top-inset` qui aurait touché `AppNav` et `globals.css` en conflit avec 0b.
- Correctif de la Task 3 relevé en Task 7 : `.scene[data-step='unveiling'] .iHint` en `transition: none`.

**Restes connus** : WebKit non vérifié pour la passation ; gel du lien du shader à froid (~3,3 s sous D3D11, préexistant) ; smoke de prod validé seulement par une spec bouchonnée jusqu'au premier smoke après déploiement.
