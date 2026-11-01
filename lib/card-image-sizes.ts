// Presets de `sizes` et dimensions d'origine des images de carte (issue #154, PR 2).
// `sizes` dit au navigateur quelle largeur CSS l'image aura, pour qu'il choisisse la bonne variante du
// `srcset` ; trop petit = image floue sur écran 2x, trop grand = octets gaspillés. Chaque valeur
// ci-dessous est la LARGEUR CSS MAXIMALE de la carte dans son contexte (l'art et le décor remplissent
// la carte), dérivée du CSS réel et vérifiée par lib/card-image-sizes.test.ts (qui rejoue la
// géométrie de l'Exposition pour toute largeur de fenêtre). Une carte fait toujours 5:7.
// Module pur : aucun import applicatif (chargé aussi par next.config.ts, via lib/image-config.ts :
// imports RELATIFS seulement, jamais d'alias `@/`).

/** Qualité demandée à l'optimiseur : le défaut de Next ; doit figurer dans `images.qualities`. */
export const CARD_IMAGE_QUALITY = 75;

/** Illustrations et détourages (webp avec alpha) : 1024 x 720 à l'origine. */
export const CARD_ART_SIZE = { width: 1024, height: 720 } as const;

/** Décors de type (public/decors/*.webp) : 720 x 1008 à l'origine. */
export const CARD_DECOR_SIZE = { width: 720, height: 1008 } as const;

export const CARD_IMAGE_SIZES = {
  // Exposition. Carte = emplacement du passe-partout moins 44 px de chrome (Mount.module.css).
  //  - < 768 px : carrousel, emplacement = clamp(17.5rem, 78cqw, 19rem) (Hang.module.css), donc
  //    carte <= 304 - 44 = 260 px (264 avec une marge d'arrondi).
  //  - 768 à 1023 px : conteneur = fenêtre - 48 px (RoomShell, sm:px-6) ; 2 colonnes jusqu'à 903 px
  //    de conteneur, soit une carte de 371,5 px au plus (à 951 px de fenêtre) ; 3 colonnes ensuite,
  //    plus étroites. Valeur : 376 px.
  //  - 1024 à 1527 px : conteneur = fenêtre - 80 px (lg:px-10) ; 3 colonnes jusqu'à 1447 px de
  //    conteneur (seuil des 5 colonnes à 1448), emplacement 445 px, carte 401 px au plus. Valeur : 404 px.
  //  - >= 1544 px : 5 colonnes ; le conteneur plafonne à 1800 - 80 = 1720 px (max-w-page), emplacement
  //    (1720 - 32 - 4 x 24) / 5 = 318,4 px, carte 274,4 px au plus. Valeur : 276 px. Le seuil théorique est
  //    1528 px (conteneur de 1448 px), mais `min-width` compte la barre de défilement (15 px) que le
  //    conteneur ne compte pas : entre 1528 et 1542 px elle garde 3 colonnes (carte de 396 px), que la
  //    ligne précédente (404 px) couvre. D'où 1544 px.
  exposition: '(min-width: 1544px) 276px, (min-width: 1024px) 404px, (min-width: 768px) 376px, 264px',

  // Réserve : pochette de 14,375rem = 230 px (flex-basis de .sleeve, Sleeve.module.css), carte de 220 px
  // dedans (5 px de papier cristal de chaque côté). Taille fixe à toutes les largeurs : 230 px couvre
  // aussi un rem agrandi par l'utilisateur.
  reserve: '230px',

  // Panthéon : la carte est dans `w-full max-w-[268px] md:max-w-[290px]` (Planche.tsx), donc 268 px
  // sous 768 px (une colonne, plus étroite sur un téléphone de moins de 340 px) et 290 px dès md
  // (colonnes de 2, 3 puis 4 : la carte plafonne à 290 px, 288 px à 768 px de fenêtre).
  pantheon: '(min-width: 768px) 290px, 268px',

  // Inspecteur (fiche de conservation) : colonne de la carte de 206 px sous 768 px (mode compact) et de
  // 272 px dès 768 px (`grid-template-columns` de .sheet, CardInspector.module.css).
  inspector: '(min-width: 768px) 272px, 206px',

  // Plein écran : largeur = min(100cqw, 100cqh x 5/7) (.flipScene, CardFullscreen.module.css).
  // Fenêtre plus large que 5/7 : la hauteur commande, la carte fait 5/7 de la scène (haute de la
  // fenêtre moins barre et pied), soit moins de 71,5 vh ; arrondi à 72vh. Sinon la largeur
  // commande : moins de 100vw.
  fullscreen: '(min-aspect-ratio: 5/7) 72vh, 100vw',

  // Reveal de l'Atelier : colonne de min(320px, 90vw) (--reveal-cw, RevealScene.module.css), agrandie
  // par `scale` de 1,06 (défaut) à 1,36 (dès 900 px de large et 860 px de haut) : 320 x 1,06 = 339,2 px
  // au plus sous 900 px (340), 320 x 1,36 = 435,2 px au plus ensuite (436). Les échelles réduites des
  // écrans bas ne dépassent jamais ces valeurs.
  reveal: '(min-width: 900px) 436px, 340px',

  // Repli : appelant sans contexte connu (cartes de test, /dev/card-lab).
  default: '300px',
} as const;

// `sizes` inconnus déjà signalés (un avertissement par valeur, pas par rendu).
const warnedSizes = new Set<string>();

/**
 * Multiplie la longueur (`px`, `vw`, `vh`) de chaque entrée d'une liste `sizes`, arrondie à l'entier
 * supérieur ; les conditions de média restent intactes. Sert aux images plus larges que la carte
 * (illustration brute en full art, voir ci-dessous). Facteur 1 : liste rendue telle quelle.
 * Ne lève JAMAIS (elle est sur le chemin de rendu de CardBase) : une entrée sans longueur reconnue
 * (`calc()`, `rem`, `%`…) rend la liste d'entrée inchangée, avec un `console.warn` par valeur.
 */
export function scaleSizes(sizes: string, factor: number): string {
  if (factor === 1) return sizes;
  const scaled: string[] = [];
  for (const entry of sizes.split(',')) {
    const m = /^(.*?)(\d+(?:\.\d+)?)(px|vw|vh)$/.exec(entry.trim());
    if (!m) {
      if (!warnedSizes.has(sizes)) {
        warnedSizes.add(sizes);
        console.warn(`[card-image-sizes] sizes non reconnu, laissé tel quel : ${sizes}`);
      }
      return sizes;
    }
    const [, head, value, unit] = m;
    // toFixed écarte le bruit de virgule flottante (200 x 1,1 = 220,00000000000003).
    scaled.push(`${head}${Math.ceil(Number((parseFloat(value) * factor).toFixed(6)))}${unit}`);
  }
  return scaled.join(', ');
}

// Illustration BRUTE en full art (UR, LR) : l'image n'a pas la largeur de la carte. Le navigateur choisit
// son candidat `srcset` d'après `sizes` et ignore `object-fit`, donc `sizes` doit dire la largeur que l'image
// occupe réellement. Dans `.layoutFull .win` (`inset: 24cqi 6cqi 0 6cqi`, CardBase.module.css), la fenêtre
// fait 0,88 w de large et (1,4 - 0,24) = 1,16 w de haut (carte 5:7), en portrait. `.artImage` est en
// `object-fit: cover` : l'image 1024 x 720 est calée sur la hauteur, soit 1,16 w x 1024/720 de large.
/** UR : 1,16 x 1024 / 720 = 1,65. */
export const UR_RAW_ART_FACTOR = (1.16 * CARD_ART_SIZE.width) / CARD_ART_SIZE.height;
/** LR : celui de l'UR x 1,14 (`scale: 1.14` de `.rarLR .artImage`) = 1,88. */
export const LR_RAW_ART_FACTOR = UR_RAW_ART_FACTOR * 1.14;

export type CardImageSizesKey = keyof typeof CARD_IMAGE_SIZES;
