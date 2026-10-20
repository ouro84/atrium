# Reveal de l'Atelier : « l'Atelier du graveur » (issue #194, PR b)

> Date : 2026-10-20. Suite de la PR a (#219, `2026-10-18-atelier-inauguration-issue-194a-design.md`).
> Source : prototype retenu au concours, `docs/superpowers/prototypes/194-reveal-graveur/` (checkout principal,
> non versionné), noté 9/10 par le DA au tour 18, sillons réduits de 30 % ensuite à la demande du propriétaire.

## Objectif

Remplacer le fondu provisoire de `RevealScene` par la mise en scène du graveur, **sans changer ses props**
(`card`, `phase`, `reducedMotion`, `onUnveilEnd`, `onSkipToEnd`) ni le conteneur `RevealOverlay`
(attente de l'illustration décodée, plafond 45 s, Échap selon la phase).

## Le récit (fait foi : le prototype)

1. **Attente, rareté inconnue** (`phase = 'waiting'`, `card = null`) : un cabinet sombre (enduit, feston d'une
   lampe, image floue de l'atelier de taille-douce), une plaque de cuivre brossé vernie ; un poncif en pointillé
   reporte le dessin du dos ; la pointe sèche creuse l'épure (sillons en V, barbes) ; reflet de lampe anisotrope.
   Statut : « L’Atelier compose ta carte… ».
2. **Rareté connue** (`phase = 'waiting'`, `card` non nul) : le vernis devient transparent d'un fondu d'environ
   400 ms (décalque du dessin d'abord, matière du dos ensuite, aucun front) ; le burin grave le vrai dos de la
   rareté (cartouche, lettrage, arche, logo, clef de voûte LR) ; encrage, essuyage, lumière rasante ; la plaque se
   balance sous la lampe. Statut : « L’illustration est peinte… ». Le cartel (rareté · type) s'inscrit.
3. **Dévoilement** (`phase = 'unveiling'`) : la gravure en cours se termine, la plaque (le dos) se retourne, le
   recto prend exactement sa place. Durées par rareté (table `PLAN` du prototype) : SR 1,64 s, SSR 1,62 s,
   UR et LR selon la table. Clic, tape ou Échap : état final immédiat (`onSkipToEnd`).
4. **État final** (`phase = 'revealed'`) : la carte seule, à plat, holo `demo` lancé ; cartel + « Entrée au
   musée le {date} » ; contexte WebGL libéré, aucune boucle ni animation infinie.

## Décisions

- **Moteur impératif porté en TypeScript strict**, piloté par `RevealScene` : le DOM statique (mur, colonne,
  plaque, faces, cartel) est rendu par React ; le moteur ne fait qu'animer (Web Animations API, `transform` et
  `opacity` seulement, hors plaque WebGL) et dessiner la plaque (canvas WebGL écrit à la main, sans bibliothèque).
  Le moteur pose l'état sur la racine par attributs (`data-step`, `data-rar`, `data-static`, `data-reduced`,
  `data-turning`), jamais par noms de classes (CSS Modules hachés).
- **Logique pure dans `lib/engraving/`** (géométrie du dos, polylignes, table des durées, textes du cartel et de
  la date) ; le reste (canvas, WebGL) dans `components/atelier/engraving/`.
- **Le vrai dos** : `CardBack` rendu par React dans la face arrière dès que la carte est connue ; le moteur le
  mesure par des attributs `data-part` ajoutés à `CardBack` (non visibles, sans effet sur ses autres usages).
  Les ids SVG sont déjà uniques (`useId`) : pas d'`isolateIds`.
- **Le recto** : `CardBase` rendu par React dans la face avant (`holo="demo"`, `holoPaused={phase !== 'revealed'}`).
- **Repli** : sans WebGL, ou en mouvement réduit, `cpuRender` calcule une image fixe (même lumière) et la scène
  enchaîne des fondus ; sans canvas 2D (jsdom), la scène reste fonctionnelle sans plaque dessinée. Une
  `Element.animate` absente (jsdom) termine les animations immédiatement.
- **Couleurs** : jetons `--color-reveal-*` dans `app/globals.css` (`@theme static`), dérivés des jetons
  existants comme dans le prototype (`--color-gv-*` renommés), **fixes jour et nuit** (la scène est toujours
  dans la pénombre, comme `scrim`). Paires de contraste du texte (statut, date, cartel) dans
  `design-contrast.test.ts`.
- **Images** : `public/reveal/atelier.webp`, `plaster-hi.webp`, `plaster-lo.webp`, `feston.webp` (plus de data
  URI : elles n'existaient que pour `file://`), hors précache comme tout `public/` ; l'enduit et le feston sont
  générés par `scripts/gen-reveal-wall.mjs` (graine fixe), l'atelier est une image Cloudflare figée du concours.
- **Animations d'ambiance** (respiration du feston et de l'image de l'atelier) : finies (nombre d'itérations
  borné couvrant le plafond de 45 s), jamais `infinite` ; coupées en mouvement réduit et à l'état final.
- **Sillons** : `SILLON_W = 0.7` (retour du propriétaire après le tour 18).

## Hors périmètre

La forge et les indices (PR c, qui ferme #194). Aucun changement de `RevealOverlay` hors mise en page du bouton.
