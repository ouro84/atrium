import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// jsdom n'applique jamais le vrai CSS Modules : seule une vérification textuelle
// du fichier source peut verrouiller ces invariants du recto (issue #153).
const raw = readFileSync(path.resolve(__dirname, './CardBase.module.css'), 'utf-8');
// Commentaires retirés : « #109 », « #188 » ou « ne lit jamais data-theme » ne doivent pas faire échouer les regex.
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
// Corps de toutes les règles dont le sélecteur contient la classe donnée.
const rulesOf = (cls: string) =>
  [...css.matchAll(new RegExp(`\\.${cls}[^{,]*\\{([^}]*)\\}`, 'g'))].map(m => m[1]);
// Les indicateurs de chargement (.artPending, .skeleton) sont les seuls autorisés à pulser en boucle.
const withoutLoaders = css.replace(/\.(artPending|skeleton)\s*\{[^}]*\}/g, '');

describe('CardBase.module.css — recto fixe, matières en jetons (#153)', () => {
  it('aucune couleur littérale : jetons uniquement', () => {
    // `(?!-)` : `white-space` n'est pas la couleur « white ».
    expect(css).not.toMatch(/oklch\(|#[0-9a-f]{3,8}\b|rgba?\(|\bwhite\b(?!-)|\bblack\b(?!-)/i);
  });

  it('aucune animation infinie décorative (seuls les indicateurs de chargement pulsent)', () => {
    expect(withoutLoaders).not.toMatch(/infinite/);
  });

  it('recto fixe : aucune règle de thème', () => {
    expect(css).not.toMatch(/data-theme|prefers-color-scheme/);
  });

  it('plus de backdrop-filter sur le recto (badge de stade supprimé)', () => {
    expect(css).not.toMatch(/backdrop-filter/);
  });

  it('plus aucun reste de l’ancien holo', () => {
    expect(css).not.toMatch(/holoShimmer|richHolo|richSatin|lrStars|holo-mask|textures\/holo/);
  });
});

describe('CardBase.module.css — petites cartes et lisibilité (#153)', () => {
  it('mode compact sous 220 px : lore et origine masqués, attaques jamais masquées', () => {
    const block = css.match(/@container\s*\(max-width:\s*219\.98px\)\s*\{([\s\S]*?)\n\}/);
    expect(block?.[1]).toMatch(/\.lore/);
    expect(block?.[1]).toMatch(/\.origin/);
    expect(block?.[1]).not.toMatch(/\.attacks[^{]*\{[^}]*display:\s*none/);
  });

  it('plancher de lisibilité : les petits textes utilisent max(10px, …cqi)', () => {
    for (const cls of ['origin', 'lore', 'typeChip', 'attackName']) {
      expect(rulesOf(cls).some(body => /font-size:\s*max\(10px,/.test(body))).toBe(true);
    }
  });

  it('le nom s’ellipse et le PV ne passe jamais à la ligne', () => {
    expect(rulesOf('name').some(body => /text-overflow:\s*ellipsis/.test(body))).toBe(true);
    expect(rulesOf('pv').some(body => /white-space:\s*nowrap/.test(body))).toBe(true);
  });
});

describe('CardBase.module.css — statuts et contrat des calques (#153)', () => {
  it('DECK : calque de verre présent, carte non cliquable', () => {
    expect(css).toMatch(/\.statusDeck\s+\.glass|\.glass\s*\{/);
    expect(rulesOf('statusDeck').some(body => /cursor:\s*default/.test(body))).toBe(true);
  });

  it('SR : aucun reflet .shine ; le glare n’existe qu’en plein écran (holoInteractive)', () => {
    expect(css).toMatch(/\.rarSR\s+\.shine\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/\.rarSR:not\(\.holoInteractive\)\s+\.glare\s*\{[^}]*display:\s*none/);
  });

  it('ARCHIVED : piste de progression masquée visuellement mais gardée pour l’accessibilité', () => {
    const body = rulesOf('srOnlyTrack').join('\n');
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/clip/);
    expect(body).not.toMatch(/display:\s*none/);
  });

  it('pas de transform 3D sur .face hors mode vivant (un calque GPU par carte en grille)', () => {
    const faceRules = [...css.matchAll(/([^{}]*\.face\b[^{,]*)\{([^}]*)\}/g)]
      .filter(m => !/holoLive/.test(m[1]))
      .map(m => m[2]);
    expect(faceRules.length).toBeGreaterThan(0);
    expect(faceRules.join('\n')).not.toMatch(/transform|will-change|preserve-3d/);
  });

  it('l’emblème LR est piloté par trois variables', () => {
    const body = rulesOf('emblem').join('\n');
    expect(body).toMatch(/var\(--emblem-x/);
    expect(body).toMatch(/var\(--emblem-y/);
    expect(body).toMatch(/var\(--emblem-size/);
  });

  it('full art : voile haut sous les textes (z-index 5), dégradé de la plaque vers le transparent', () => {
    const body = rulesOf('plaqueTop').join('\n');
    expect(body).toMatch(/z-index:\s*5\b/);
    expect(body).toMatch(/linear-gradient\(\s*to bottom/);
    expect(body).toMatch(/var\(--color-card-plaque\)/);
  });

  it('pas de chevauchement lore / sceau entre 220 et 320 px : pied resserré et lore ARCHIVED à 1 ligne sous 300 px', () => {
    const block = css.match(/@container\s*\(max-width:\s*299\.98px\)\s*\{([\s\S]*?)\n\}/);
    expect(block?.[1]).toMatch(/\.foot[^{]*\{[^}]*gap:\s*max\(3px,\s*2cqi\)/);
    expect(block?.[1]).toMatch(/\.statusArchived\s+\.lore[^{]*\{[^}]*-webkit-line-clamp:\s*1/);
  });

  it('emblème LR « gravé en profondeur » : bandes à 34 unités, plaque avec filet or de 14, aucune ombre portée', () => {
    const emblemBody = css.match(/\.emblem\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(emblemBody).not.toMatch(/drop-shadow|filter/);
    for (const cls of ['emblemLip', 'emblemGroove', 'emblemGold', 'emblemMaskBand']) {
      expect(rulesOf(cls).join('\n')).toMatch(/stroke-width:\s*34\s*;/);
      expect(rulesOf(cls).join('\n')).toMatch(/stroke-linejoin:\s*round/);
    }
    const plate = rulesOf('emblemPlate').join('\n');
    expect(plate).toMatch(/fill:\s*var\(--color-card-lacquer-lo\)/);
    expect(plate).toMatch(/stroke:\s*var\(--color-card-gold\)/);
    expect(plate).toMatch(/stroke-width:\s*14\s*;/);
    expect(plate).toMatch(/stroke-linejoin:\s*round/);
    expect(rulesOf('emblemShade').join('\n')).toMatch(/stroke-width:\s*12\s*;/);
  });

  it('emblème LR : position -9 / -8 / 36 cqi, titre et origine à 25cqi', () => {
    const lr = css.match(/\.rarLR\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(lr).toMatch(/--emblem-x:\s*-9cqi/);
    expect(lr).toMatch(/--emblem-y:\s*-8cqi/);
    expect(lr).toMatch(/--emblem-size:\s*36cqi/);
    const body = css.match(/\.rarLR\.layoutFull\s+\.title,\s*\.rarLR\.layoutFull\s+\.origin\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(body).toMatch(/left:\s*25cqi/);
  });

  it('holo de l’emblème : mêmes fonds que le shine LR, color-dodge à 35 % de --op, même boîte que l’emblème', () => {
    const body = rulesOf('emblemHolo').join('\n');
    expect(body).toMatch(/stars\.png/);
    expect(body).toMatch(/conic-gradient/);
    expect(body).toMatch(/mix-blend-mode:\s*color-dodge/);
    expect(body).toMatch(/opacity:\s*calc\(var\(--op\)\s*\*\s*0\.35\)/);
    expect(body).toMatch(/var\(--emblem-x/);
    expect(body).toMatch(/var\(--emblem-size/);
    // Masque de FORME (le logo tracé) posé en style inline par CardBase : jamais une texture en masque.
    expect(css).not.toMatch(/mask-image:\s*url/);
  });

  it('classes importées par RevealOverlay conservées', () => {
    for (const cls of ['skeleton', 'skeletonArt', 'skeletonContent', 'skeletonLine']) {
      expect(css).toMatch(new RegExp(`\\.${cls}\\s*\\{`));
    }
  });
});

// z-index de la première règle dont le sélecteur se termine par la classe donnée.
const zOf = (sel: string) => Number(css.match(new RegExp(`\\${sel}\\s*\\{[^}]*z-index:\\s*(\\d+)`))?.[1]);

describe('CardBase.module.css — holo dynamique (#153, PR b)', () => {
  it('textures holo en luminance dans les fusions, jamais en masque', () => {
    expect(css).not.toMatch(/mask-image:\s*url/);
    expect(css).not.toMatch(/mask:[^;]*url\(/);
    expect(css).toMatch(/url\(['"]?\/textures\/etch\.png/);
    expect(css).toMatch(/url\(['"]?\/textures\/hatch\.png/);
    expect(css).toMatch(/url\(['"]?\/textures\/stars\.png/);
    expect(css).not.toMatch(/textures\/holo\//);
  });

  it('grille statique : en holoStatic, ni ::after de shine ni glare', () => {
    expect(css).toMatch(/\.holoStatic\s+\.glare\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/\.holoStatic\s+\.shine::after\s*\{[^}]*display:\s*none/);
  });

  it('texte au-dessus des effets : z-index des textes > z-index de .shine', () => {
    // .foot porte les attaques, le lore et la progression.
    for (const text of ['.title', '.origin', '.foot']) {
      expect(zOf(text)).toBeGreaterThan(zOf('.shine'));
    }
  });

  it('seul le glare passe au-dessus des textes, en fusion douce', () => {
    expect(zOf('.glare')).toBeGreaterThan(zOf('.foot'));
    const blends = rulesOf('glare').filter(b => /mix-blend-mode/.test(b));
    expect(blends.length).toBeGreaterThan(0);
    for (const body of blends) {
      expect(body).toMatch(/mix-blend-mode:\s*(overlay|soft-light|hard-light)/);
    }
  });

  it('SSR : hachures sur le cadre seulement (la fenêtre est exclue par un masque)', () => {
    const body = css.match(/\.rarSSR\s+\.shine\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(body).toMatch(/hatch\.png/);
    expect(body).toMatch(/mask-composite:\s*exclude/);
  });

  it('UR : deux couches en sens opposés (shine et shine::after)', () => {
    expect(css).toMatch(/\.rarUR\s+\.shine\s*\{/);
    expect(css).toMatch(/\.rarUR\s+\.shine::after\s*\{[^}]*calc\(100%\s*-\s*var\(--by\)\)/);
  });

  it('LR : deux champs d’étoiles décalés, conic-gradient et glare doré', () => {
    const shine = css.match(/\.rarLR\s+\.shine\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(shine.match(/stars\.png/g)?.length).toBe(2);
    expect(shine).toMatch(/conic-gradient/);
    expect(css).toMatch(/\.rarLR\s+\.glare\s*\{[^}]*hard-light/);
  });

  it('variables du holo : valeurs par défaut sur .card', () => {
    const body = rulesOf('card').find(b => /--px:/.test(b)) ?? '';
    for (const v of ['--px', '--py', '--bx', '--by', '--fc', '--op', '--rx', '--ry']) {
      expect(body).toContain(`${v}:`);
    }
  });

  it('tilt 3D seulement en mode vivant, jamais animé en CSS', () => {
    expect(css).toMatch(/\.holoLive\s+\.face\s*\{[^}]*rotateY\(var\(--rx\)\)\s*rotateX\(var\(--ry\)\)/);
    expect(css).not.toMatch(/@keyframes\s+\w*(holo|shine|glare)/i);
  });

  it('plein écran : touch-action none, curseur grab, pas de sélection', () => {
    const body = css.match(/\.holoInteractive\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(body).toMatch(/touch-action:\s*none/);
    expect(body).toMatch(/cursor:\s*grab/);
    expect(body).toMatch(/user-select:\s*none/);
  });

  it('prefers-reduced-motion : pas d’inclinaison', () => {
    const blocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/g)].map(m => m[1]);
    expect(blocks.some(b => /\.holoLive\s+\.face\s*\{[^}]*transform:\s*none/.test(b))).toBe(true);
  });

  it('plus de pulse au clic ni de @property du pointeur', () => {
    expect(css).not.toMatch(/\.pulse|clickFlash|@property|--pointer-[xy]/);
  });

  it('jetons holo : arc-en-ciel et sombres via --color-card-holo-*', () => {
    expect(css).toMatch(/var\(--color-card-holo-red\)/);
    expect(css).toMatch(/var\(--color-card-holo-violet\)/);
    expect(css).toMatch(/var\(--color-card-holo-deep\)/);
  });
});
