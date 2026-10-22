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
const norm = (text: string) => text.replace(/\s+/g, ' ').trim();
// Corps des règles dont la liste de sélecteurs contient exactement `selector` (espaces normalisés).
const bodiesOf = (selector: string, source = css): string[] => {
  const out: string[] = [];
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
};
// Fin (exclue) du bloc dont l'accolade ouvrante est juste avant `start` (comptage d'accolades).
const endOfBlock = (source: string, start: number): number => {
  let depth = 1;
  let i = start;
  while (i < source.length && depth > 0) {
    const ch = source[i++];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return i;
};
// Contenu d'un bloc @container/@media/@supports dont l'en-tête contient `header` (comptage d'accolades).
const blockOf = (header: string, source = css): string => {
  let out = '';
  for (const m of source.matchAll(/@(?:container|media|supports)[^{]*\{/g)) {
    if (!m[0].includes(header)) continue;
    const start = m.index + m[0].length;
    out += source.slice(start, endOfBlock(source, start) - 1);
  }
  return out;
};
// Arguments de chaque appel `fn(` du source (parenthèses équilibrées).
const callsOf = (fn: string, source = css): string[] => {
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const at = source.indexOf(`${fn}(`, from);
    if (at === -1) return out;
    const start = at + fn.length + 1;
    let depth = 1;
    let i = start;
    while (i < source.length && depth > 0) {
      const ch = source[i++];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    out.push(source.slice(start, i - 1));
    from = i;
  }
};
// Le source sans aucun bloc @container/@media/@supports (règles de premier niveau seulement).
const topLevel: string = (() => {
  let rest = css;
  for (;;) {
    const m = /@(?:container|media|supports)[^{]*\{/.exec(rest);
    if (!m) return rest;
    rest = rest.slice(0, m.index) + rest.slice(endOfBlock(rest, m.index + m[0].length));
  }
})();
// Les indicateurs de chargement (.artPending, .skeleton) sont les seuls autorisés à pulser en boucle.
const withoutLoaders = css.replace(/\.(artPending|skeleton)\s*\{[^}]*\}/g, '');

// Normalise une valeur : espaces repliés, pas d'espace après « ( » ni avant « ) ».
const normValue = (s: string) => s.replace(/\s+/g, ' ').replace(/\(\s/g, '(').replace(/\s\)/g, ')').trim();
const leafRules = (text: string) =>
  [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ selectors: m[1].split(',').map(normValue), body: m[2] }));
// Valeurs normalisées de `prop` dans les règles dont la liste de sélecteurs contient exactement `selector`.
const declOf = (text: string, selector: string, prop: string) =>
  leafRules(text)
    .filter(r => r.selectors.includes(selector))
    .flatMap(r => [...r.body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))].map(m => normValue(m[1])));
// TOUS les blocs dont l'en-tête correspond (le fichier a plusieurs blocs `prefers-reduced-motion`).
// Blocs fermés par « } » en colonne 0, convention du fichier.
const BLOCKS = /(@(?:media|supports|container)[^{]*)\{([\s\S]*?)\n\}/g;
const blocksOf = (head: RegExp) => [...css.matchAll(BLOCKS)].filter(m => head.test(m[1])).map(m => m[2]);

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

  it('pas de chevauchement lore / sceau entre 220 et 320 px : pied resserré et lore ARCHIVED à 1 ligne sous 300 px', () => {
    const block = css.match(/@container\s*\(max-width:\s*299\.98px\)\s*\{([\s\S]*?)\n\}/);
    expect(block?.[1]).toMatch(/\.foot[^{]*\{[^}]*gap:\s*max\(3px,\s*2cqi\)/);
    expect(block?.[1]).toMatch(/\.statusArchived\s+\.lore[^{]*\{[^}]*-webkit-line-clamp:\s*1/);
  });

  it('classes du squelette (CardBaseSkeleton) conservées', () => {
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
    expect(css).toMatch(/url\(['"]?\/textures\/hatch\.webp/);
    expect(css).not.toMatch(/textures\/holo\//);
  });

  it('grille statique : en holoStatic, pas de glare', () => {
    expect(css).toMatch(/\.holoStatic\s+\.glare\s*\{[^}]*display:\s*none/);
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
    expect(body).toMatch(/hatch\.webp/);
    expect(body).toMatch(/mask-composite:\s*exclude/);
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

  it('jetons holo : arc-en-ciel du reverse holo SSR via --color-card-holo-*', () => {
    expect(css).toMatch(/var\(--color-card-holo-red\)/);
    expect(css).toMatch(/var\(--color-card-holo-blue\)/);
    // Orphelins de #153 retirés avec les holos UR/LR (#215).
    const globals = readFileSync(path.resolve(__dirname, '../../app/globals.css'), 'utf-8');
    expect(globals).not.toMatch(/--color-card-holo-(violet|deep|steel)/);
  });
});

describe('CardBase.module.css — famille de niches (#215, PR a)', () => {
  it('dégradés radiaux en % de l’élément, jamais en cqi (taille ni position)', () => {
    const calls = callsOf('radial-gradient');
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) expect(args).not.toMatch(/cqi/);
  });

  it('emblème de coin, frameGlint, voile haut et holos UR/LR de #153 supprimés', () => {
    expect(css).not.toMatch(/emblem|frameGlint|plaqueTop|etch\.png|stars\.png/);
  });

  it('LR : titre et origine reviennent à gauche (7cqi)', () => {
    expect(bodiesOf('.rarLR.layoutFull .title').join()).toMatch(/left:\s*7cqi[\s\S]*top:\s*6\.5cqi/);
    expect(bodiesOf('.rarLR.layoutFull .origin').join()).toMatch(/left:\s*7cqi[\s\S]*top:\s*14cqi/);
  });

  it('UR et LR : glare neutre en soft-light (n’éclaircit que), UR 0,5 × op, LR 0,26 × op', () => {
    expect(bodiesOf('.rarUR .glare').join()).toMatch(/opacity:\s*calc\(var\(--op\)\s*\*\s*0\.5\)/);
    expect(bodiesOf('.rarLR .glare').join()).toMatch(/opacity:\s*calc\(var\(--op\)\s*\*\s*0\.26\)/);
    expect(css).not.toMatch(/\.rarLR\s+\.glare\s*\{[^}]*hard-light/);
  });

  it('nom entier à 306 px : 5,7cqi, interlettrage 0,05em, interligne 1,2 sans rogner accents ni hampes', () => {
    const name = bodiesOf('.name', topLevel).join();
    expect(name).toMatch(/font-size:\s*max\(13px,\s*5\.7cqi\)/);
    expect(name).toMatch(/letter-spacing:\s*0\.05em/);
    expect(name).toMatch(/line-height:\s*1\.2/);
    expect(name).toMatch(/padding-block:\s*0\.08em/);
    expect(name).toMatch(/margin-block:\s*-0\.08em/);
    expect(bodiesOf('.pv', topLevel).join()).toMatch(/font-size:\s*max\(13px,\s*5\.7cqi\)/);
  });

  it('compact (< 220 px) : nom à max(10px, 4,4cqi), interlettrage 0,01em', () => {
    expect(bodiesOf('.name', blockOf('max-width: 219.98px')).join()).toMatch(/max\(10px,\s*4\.4cqi\)[\s\S]*0\.01em/);
  });

  it('sous 170 px : nom à 9 px sans interlettrage, PV à 10 px, écart nom/PV de 4 px', () => {
    const small = blockOf('max-width: 169.98px');
    expect(bodiesOf('.name', small).join()).toMatch(/font-size:\s*9px[\s\S]*letter-spacing:\s*0/);
    expect(bodiesOf('.pv', small).join()).toMatch(/font-size:\s*10px/);
    expect(bodiesOf('.title', small).join()).toMatch(/gap:\s*4px/);
  });

  it('SR/SSR : fenêtre cintrée, sans liseré couleur de type (le type reste lisible : puce, losanges, barre)', () => {
    const win = bodiesOf('.layoutStd .win', topLevel).join();
    expect(win).toMatch(/border-radius:\s*43\.5cqi 43\.5cqi 1\.2cqi 1\.2cqi \/ 43\.5cqi 43\.5cqi 1\.2cqi 1\.2cqi/);
    expect(win).not.toMatch(/outline/);
  });

  it('niche : mêmes cotes que la fenêtre (14cqi, 6,5cqi, 66cqi), tablette en ::after', () => {
    expect(bodiesOf('.niche', topLevel).join()).toMatch(/top:\s*14cqi[\s\S]*left:\s*6\.5cqi[\s\S]*height:\s*66cqi/);
    expect(bodiesOf('.niche::after', topLevel).join()).toMatch(/height:\s*2\.3cqi/);
  });

  it('SSR : chambranle gravé jusqu’au pied (::before de 126cqi) et tablette filetée', () => {
    expect(bodiesOf('.rarSSR .niche::before').join()).toMatch(/height:\s*126cqi/);
    expect(bodiesOf('.rarSSR .niche::after').join()).toMatch(/height:\s*2\.5cqi/);
  });

  it('grille 220-320 px : alcôve à 69cqi, origine 85,4cqi, pied 91,4cqi, masque du reverse holo SSR à 69cqi', () => {
    const b = blockOf('(min-width: 220px) and (max-width: 319.98px)');
    expect(bodiesOf('.layoutStd .win', b).join()).toMatch(/height:\s*69cqi/);
    expect(bodiesOf('.niche', b).join()).toMatch(/height:\s*69cqi/);
    expect(bodiesOf('.layoutStd .origin', b).join()).toMatch(/top:\s*85\.4cqi/);
    expect(bodiesOf('.layoutStd .foot', b).join()).toMatch(/top:\s*91\.4cqi/);
    expect(bodiesOf('.rarSSR .shine', b).join()).toMatch(/69cqi/);
  });

  it('compact : alcôve à 72cqi comme la fenêtre', () => {
    expect(bodiesOf('.niche', blockOf('max-width: 219.98px')).join()).toMatch(/height:\s*72cqi/);
  });

  it('ombre interne de la fenêtre portée par l’arête haut-gauche (même oculus), rayon hérité', () => {
    const after = bodiesOf('.win::after', topLevel).join();
    expect(after).toMatch(/border-radius:\s*inherit/);
    expect(after).toMatch(/inset 1\.2cqi 2\.2cqi 3\.6cqi/);
  });

  it('UR : mur d’argent soleillé (guilloché de 2° centré sur la porte), sans brossage', () => {
    expect(bodiesOf('.rarUR .mat::before').join()).toMatch(/repeating-conic-gradient\(\s*from 0deg at 50% 48\.6%/);
    expect(bodiesOf('.rarUR .mat').join()).not.toMatch(/brushed\.webp/);
    expect(bodiesOf('.urRays').join()).toMatch(/mask-image:\s*repeating-conic-gradient/);
    expect(bodiesOf('.urRays').join()).toMatch(/opacity:\s*calc\(0\.35 \+ var\(--ur-e\) \* 0\.65\)/);
    expect(bodiesOf('.urSun').join()).toMatch(/opacity:\s*calc\(0\.6 \+ var\(--ur-e\) \* 0\.4\)/);
  });

  it('éclat de moulure : calque fixe masqué par --niche-mask, seul le carré de 180cqi tourne (--lit-turn)', () => {
    expect(bodiesOf('.nicheLit').join()).toMatch(/mask:\s*var\(--niche-mask\) 0 0 \/ 100% 100% no-repeat/);
    expect(bodiesOf('.nicheLit::before').join()).toMatch(/width:\s*180cqi[\s\S]*rotate:\s*var\(--lit-turn\)/);
  });

  it('full art : porte pleine hauteur (inset 24 / 6 / 0 / 6, rayon 44cqi), plaque dans la niche, pied à 10cqi', () => {
    const win = bodiesOf('.layoutFull .win', topLevel).join();
    expect(win).toMatch(/inset:\s*24cqi 6cqi 0 6cqi/);
    expect(win).toMatch(/border-radius:\s*44cqi 44cqi 0 0 \/ 44cqi 44cqi 0 0/);
    const plaque = bodiesOf('.plaque', topLevel).join();
    expect(plaque).toMatch(/left:\s*6cqi/);
    expect(plaque).toMatch(/bottom:\s*0\s*;/);
    expect(plaque).toMatch(/height:\s*46%/);
    const foot = bodiesOf('.layoutFull .foot', topLevel).join();
    expect(foot).toMatch(/left:\s*10cqi/);
    expect(foot).toMatch(/bottom:\s*5\.5cqi/);
  });

  it('UR : titre et origine gravés en encre d’acier ; le pied (lore compris) reste en full-ink / full-muted', () => {
    const head = [...bodiesOf('.rarUR.layoutFull .title'), ...bodiesOf('.rarUR.layoutFull .origin')].join();
    expect(head).toMatch(/--face-ink:\s*var\(--color-card-steel-ink\)/);
    expect(head).toMatch(/--face-muted:\s*var\(--color-card-steel-ink\)/);
    expect(bodiesOf('.rarUR.layoutFull .foot').join()).toMatch(/--face-muted:\s*var\(--color-card-full-muted\)/);
    expect(bodiesOf('.lore', topLevel).join()).toMatch(/color:\s*var\(--face-muted\)/);
    expect(css).not.toMatch(/\.rarUR\s+\.face\s+\.lore/); // règle « BANC SEULEMENT » non reportée
  });

  it('compact : filets à 0,7 (≥ 1 px), extrados masqués, plaque à 64 %', () => {
    const b = blockOf('max-width: 219.98px');
    expect(bodiesOf('.urFillet', b).join()).toMatch(/stroke-width:\s*0\.7/);
    expect(bodiesOf('.urExtrados', b).join()).toMatch(/display:\s*none/);
    expect(bodiesOf('.plaque', b).join()).toMatch(/height:\s*64%/);
  });

  it('les calques de niche restent sous les textes', () => {
    for (const sel of ['.niche', '.nicheLit', '.urNiche']) expect(zOf(sel)).toBeLessThan(zOf('.title'));
  });

  it('LR : géométrie du rai dérivée des pilotes (--lr-rot, --lr-sx, --lr-floor-x)', () => {
    const lr = bodiesOf('.rarLR', topLevel).join();
    for (const re of [/--lr-rot:\s*calc\(var\(--lr-a\) - 165deg\)/, /--lr-sx:\s*calc\(1 \+ var\(--lr-e\) \* 0\.7\)/, /--lr-floor-x:\s*clamp\(18%/]) {
      expect(lr).toMatch(re);
    }
  });

  it('LR : laque polie à liseré clair, plus de filet or ni de brossage', () => {
    const mat = bodiesOf('.rarLR .mat').join();
    expect(mat).toMatch(/radial-gradient\(130% 90% at 25% 0%/);
    expect(mat).toMatch(/inset 0 0 0 1px/);
    expect(bodiesOf('.rarLR .mat::before')).toHaveLength(0);
    expect(css).not.toMatch(/\.rarLR\s+\.mat::after\s*\{[^}]*--color-card-gold/);
  });

  it('LR : niche d’ombre (card-niche), vignette et voile statiques, voile allégé sans statue (RG-10)', () => {
    expect(bodiesOf('.rarLR .win').join()).toMatch(/background:\s*var\(--color-card-niche\)/);
    expect(bodiesOf('.rarLR .win::after').join()).toMatch(/box-shadow:\s*none[\s\S]*var\(--lr-shade, 42%\)/);
    expect(bodiesOf('.rarLR:not(.lrHasStatue) .win::after').join()).toMatch(/--lr-shade:\s*16%/);
  });

  it('LR : or MAT (stops gold/gold-lo), éclat de grille pâle sur l’arc haut-gauche', () => {
    expect(bodiesOf('.lrStop0').join()).toMatch(/--color-card-gold\)\s*60%/);
    expect(bodiesOf('.rarLR .nicheLit::before').join()).toMatch(/opacity:\s*calc\(0\.6 - var\(--lr-e\) \* 0\.6\)/);
  });

  it('clef de voûte : masquée par --lr-key-mask, éteinte en grille (0,15)', () => {
    const key = bodiesOf('.lrKeyLit').join();
    expect(key).toMatch(/mask:\s*var\(--lr-key-mask\) 0 0 \/ 100% 100% no-repeat/);
    expect(key).toMatch(/opacity:\s*calc\(0\.15 \+ var\(--lr-e\) \* 0\.5\)/);
  });

  it('compact : filet or à 0,7, extrados masqué', () => {
    const b = blockOf('max-width: 219.98px');
    expect(bodiesOf('.lrFillet', b).join()).toMatch(/stroke-width:\s*0\.7/);
    expect(bodiesOf('.lrExtrados', b).join()).toMatch(/display:\s*none/);
  });

  it('LR : plus de fenêtre ni de plaque propres (la porte et la plaque du full art valent pour la LR)', () => {
    expect(css).not.toMatch(/\.rarLR\.layoutFull\s+\.(win|plaque)\s*\{/);
  });

  it('rai de grille : cône fixe dessiné une fois (.lrRay::before), translate/rotate/scale seulement', () => {
    const ray = bodiesOf('.lrRay').join();
    expect(ray).toMatch(/translate:\s*var\(--lr-ox\) 0/);
    const cone = bodiesOf('.lrRay::before').join();
    expect(cone).toMatch(/width:\s*300cqi[\s\S]*rotate:\s*var\(--lr-rot\)[\s\S]*scale:\s*var\(--lr-sx\) 1/);
    expect(bodiesOf('.lrBeam .lrRay::before').join()).toMatch(/opacity:\s*calc\(0\.6 \+ var\(--lr-e\) \* 0\.4\)/);
    expect(bodiesOf('.lrBeam').join()).toMatch(/clip-path:\s*inset\(24cqi 6cqi 0 6cqi round 44cqi 44cqi 0 0\)/);
  });

  it('relighting du décor : .shine LR en soft-light découpé à la niche, flaque au sol en ::after', () => {
    const shine = bodiesOf('.rarLR .shine').join();
    expect(shine).toMatch(/mix-blend-mode:\s*soft-light/);
    expect(shine).toMatch(/clip-path:\s*inset\(24cqi 6cqi 0 6cqi round 44cqi 44cqi 0 0\)/);
    expect(bodiesOf('.rarLR .shine .lrRay::before').join()).toMatch(/opacity:\s*calc\(1 - var\(--lr-e\)\)/);
    expect(bodiesOf('.rarLR .shine::after').join()).toMatch(/translate:\s*var\(--lr-floor-x\) 0/);
    expect(bodiesOf('.lrBeam::after').join()).toMatch(/translate:\s*var\(--lr-floor-x\) 0/);
  });

  it('sans statue (RG-10) : le rai reste un accent (0,4)', () => {
    expect(bodiesOf('.rarLR:not(.lrHasStatue) .lrBeam').join()).toMatch(/opacity:\s*0\.4/);
  });

  it('statue : cadre fixe (z 4, fondus en dégradés, trou de la clef en %), plancher brightness 0,75', () => {
    const frame = bodiesOf('.lrStatueFrame', topLevel).join();
    expect(frame).toMatch(/z-index:\s*4/);
    expect(frame).toMatch(/clip-path:\s*inset\(15cqi 5cqi 0 5cqi\)/);
    expect(frame).toMatch(/radial-gradient\(5\.4% 3\.4286% at 50% 16\.4286%/);
    expect(frame).toMatch(/mask-composite:\s*intersect, intersect/);
    expect(bodiesOf('.lrStatue', topLevel).join()).toMatch(/padding:\s*0 0 37cqi 0[\s\S]*object-fit:\s*contain/);
    expect(bodiesOf('.lrStatue', topLevel).join()).toMatch(/brightness\(0\.75\)/);
  });

  it('petite LR : créature entière dans une boîte de 17 à 83cqi, tête devant l’arche, clef par le trou du masque', () => {
    const b = blockOf('max-width: 219.98px');
    expect(bodiesOf('.lrStatue', b).join()).toMatch(/padding:\s*17cqi 4cqi 57cqi/);
    expect(bodiesOf('.lrStatueFrame', b).join()).toMatch(/inset\(13\.5cqi 5cqi 0 5cqi\)[\s\S]*radial-gradient\(5\.4% 3\.4286% at 50% 16\.4286%/);
    expect(blockOf('max-width: 169.98px')).not.toMatch(/lrStatue|lrNiche|nicheLit|lrKeyLit/);
  });

  it('aucun dégradé ne lit le pointeur ; seuls les pilotes et les translate/transform le lisent', () => {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/var\(--(px|py|rx|ry|op|bx|by|fc)\)/.test(m[2])) {
        expect(m[1]).toMatch(/\.glare|\.rarSSR \.shine|\.holoLive \.face|^\s*\.rar(UR|LR)\s*$|\.lrStatueWrap|\.lrLitMover|\.lrStatueLit|\.rarLR \.art(Decor|Image)/);
      }
    }
  });
});

describe('CardBase.module.css — prise en main LR et UR (#215, PR b)', () => {
  it('pilotes : --lr-e et --ur-e valent 0 au repos (op 0,28) et 1 en main', () => {
    expect(declOf(topLevel, '.rarLR', '--lr-e')).toEqual(['clamp(0, calc((var(--op) - 0.28) / 0.72), 1)']);
    expect(declOf(topLevel, '.rarUR', '--ur-e')).toEqual(['clamp(0, calc((var(--op) - 0.28) / 0.72), 1)']);
  });

  it('--lit-turn LR borné à −58° / +55°, gain 1,4 à gauche et 3,5 à droite', () => {
    expect(declOf(topLevel, '.rarLR', '--lit-turn')).toEqual([
      'clamp(-58deg, calc(-30deg + min(0deg, (var(--rx) - var(--ry)) * 1.4) + max(0deg, (var(--rx) - var(--ry)) * 3.5)), 55deg)',
    ]);
  });

  it('--lit-turn UR borné à −64° / +40°, gain 2', () => {
    expect(declOf(topLevel, '.rarUR', '--lit-turn')).toEqual(['clamp(-64deg, calc(-30deg + (var(--rx) - var(--ry)) * 2), 40deg)']);
  });

  it('aucune autre déclaration de --lit-turn hors mouvement réduit (la règle commune × 3,5 du prototype n’est pas reportée)', () => {
    expect(topLevel.match(/--lit-turn\s*:/g)?.length).toBe(2);
  });

  it('géométrie du rai : apex et axe bornés, impact au sol, rotation et ouverture du cône', () => {
    expect(declOf(topLevel, '.rarLR', '--lr-ox')).toEqual(['max(2%, calc(var(--px) * 0.9 - 20%))']);
    expect(declOf(topLevel, '.rarLR', '--lr-a')).toEqual(['clamp(120deg, calc(132deg + var(--rx) * 2.5), 145deg)']);
    expect(declOf(topLevel, '.rarLR', '--lr-floor-x')).toEqual([
      'clamp(18%, calc(var(--lr-ox) + 64% * 1.4 * tan(165deg - var(--lr-a))), 82%)',
    ]);
    expect(declOf(topLevel, '.rarLR', '--lr-rot')).toEqual(['calc(var(--lr-a) - 165deg)']);
    expect(declOf(topLevel, '.rarLR', '--lr-sx')).toEqual(['calc(1 + var(--lr-e) * 0.7)']);
  });

  it('les trois images de la statue partagent la même boîte, en grand et sous 220 px', () => {
    const shared = (text: string) =>
      leafRules(text).find(r => ['.lrStatue', '.lrStatueShade', '.lrStatueLit'].every(sel => r.selectors.includes(sel)));
    expect(shared(topLevel)?.body).toMatch(/padding:\s*0 0 37cqi 0/);
    expect(shared(blockOf('max-width: 219.98px'))?.body).toMatch(/padding:\s*17cqi 4cqi 57cqi/);
  });

  it('ombre de la statue : brightness 0,58, opacité --lr-e', () => {
    expect(declOf(topLevel, '.lrStatueShade', 'filter')).toEqual(['brightness(0.58) saturate(0.95)']);
    expect(declOf(topLevel, '.lrStatueShade', 'opacity')).toEqual(['var(--lr-e)']);
  });

  it('statue : parallaxe proche et pas en avant de 5 % en main', () => {
    expect(declOf(topLevel, '.lrStatueWrap', 'translate')).toEqual([
      'calc((50% - var(--px)) * 0.045) calc((50% - var(--py)) * 0.035)',
    ]);
    expect(declOf(topLevel, '.lrStatueWrap', 'scale')).toEqual(['calc(1 + var(--lr-e) * 0.05)']);
    expect(declOf(topLevel, '.lrStatueWrap', 'transform-origin')).toEqual(['50% 74%']);
  });

  it('copie éclairée : cône fixe sur le pivot, transformation inverse exacte sur l’image', () => {
    expect(declOf(topLevel, '.lrLitMover', 'translate')).toEqual([
      'calc(var(--lr-ox) - (50% - var(--px)) * 0.045) calc((var(--py) - 50%) * 0.035)',
    ]);
    expect(declOf(topLevel, '.lrLitPivot', 'rotate')).toEqual(['var(--lr-rot)']);
    expect(declOf(topLevel, '.lrLitPivot', 'scale')).toEqual(['var(--lr-sx) 1']);
    const cone =
      'conic-gradient(from 172deg, transparent 0deg, var(--color-scrim) 2.5deg, var(--color-scrim) 13.5deg, transparent 16deg)';
    expect(declOf(topLevel, '.lrLitPivot', 'mask-image')).toEqual([cone]);
    expect(declOf(topLevel, '.lrLitPivot', '-webkit-mask-image')).toEqual([cone]);
    expect(declOf(topLevel, '.lrStatueLit', 'transform')).toEqual([
      'scale(calc(1 / var(--lr-sx)), 1) rotate(calc(-1 * var(--lr-rot))) translate(calc((50% - var(--px)) * 0.045 - var(--lr-ox)), calc((50% - var(--py)) * 0.035))',
    ]);
    expect(declOf(topLevel, '.lrStatueLit', 'transform-origin')).toEqual(['0 2.8cqi']);
    expect(declOf(topLevel, '.lrStatueLit', 'filter')).toEqual(['brightness(1.4) contrast(1.08) saturate(1.1)']);
    expect(declOf(topLevel, '.lrStatueLit', 'opacity')).toEqual(['calc(0.55 + var(--lr-e) * 0.45)']);
  });

  it('voile de la salle : sous la statue, opacité --lr-e, découpé en retrait de la moulure', () => {
    expect(declOf(topLevel, '.lrHaze', 'z-index')).toEqual(['4']);
    expect(declOf(topLevel, '.lrHaze', 'opacity')).toEqual(['var(--lr-e)']);
    expect(declOf(topLevel, '.lrHaze', 'clip-path')).toEqual(['inset(25cqi 6.9cqi 0 6.9cqi round 43cqi 43cqi 0 0)']);
    expect(declOf(topLevel, '.lrHaze .lrRay::after', 'content')).toEqual(['none']);
    expect(declOf(topLevel, '.lrHaze .lrRay::before', 'background').join()).toContain(
      'color-mix(in oklch, var(--color-scrim) 60%, transparent)',
    );
    expect(declOf(topLevel, '.rarLR:not(.lrHasStatue) .lrHaze', 'display')).toEqual(['none']);
  });

  it('will-change seulement sous .holoLive pour les calques de niche', () => {
    const rules = leafRules(css).filter(
      r => r.selectors.some(sel => /\.(lr|ur)[A-Z]|\.nicheLit/.test(sel)) && /will-change/.test(r.body),
    );
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) for (const sel of r.selectors) expect(sel).toMatch(/^\.holoLive/);
  });

  it('aucun dégradé des calques de niche ne lit le pointeur ni un pilote', () => {
    for (const r of leafRules(css)) {
      if (!r.selectors.some(sel => /\.(lr|ur)[A-Z]|\.nicheLit/.test(sel))) continue;
      expect(r.body).not.toMatch(/gradient\([^;]*var\(--(px|py|bx|by|fc|rx|ry|op|lr-|ur-e|lit-turn)/);
    }
  });

  it('éclat LR : fondu enchaîné grille / main, segment de 72° à cœur blanc', () => {
    expect(declOf(topLevel, '.rarLR .nicheLit::before', 'opacity')).toEqual(['calc(0.6 - var(--lr-e) * 0.6)']);
    expect(declOf(topLevel, '.rarLR .nicheLit::after', 'opacity')).toEqual(['var(--lr-e)']);
    expect(declOf(topLevel, '.rarLR .nicheLit::after', 'rotate')).toEqual(['var(--lit-turn)']);
    expect(declOf(topLevel, '.rarLR .nicheLit::after', 'width')).toEqual(['180cqi']);
    const bg = declOf(topLevel, '.rarLR .nicheLit::after', 'background').join();
    for (const part of ['from -36deg', 'var(--color-card-full-ink) 29deg', 'var(--color-card-full-ink) 43deg', 'transparent 72deg']) {
      expect(bg).toContain(part);
    }
  });

  it('halo de l’or poli : opacité --lr-e, masqué au-dessus de 18,5cqi, ellipse en %', () => {
    expect(declOf(topLevel, '.lrBloom', 'opacity')).toEqual(['var(--lr-e)']);
    expect(declOf(topLevel, '.lrBloom', 'mask-image')).toEqual([
      'linear-gradient(to bottom, transparent 18.5cqi, var(--color-scrim) 23cqi)',
    ]);
    expect(declOf(topLevel, '.lrBloom::before', 'background').join()).toContain('ellipse 7.7778% 2.5556% at 50% 25.6%');
    const squares = leafRules(topLevel).find(r => r.selectors.includes('.nicheLit::before') && r.selectors.includes('.lrBloom::before'));
    expect(squares?.body).toMatch(/rotate:\s*var\(--lit-turn\)/);
  });

  it('clef : 0,15 en grille, repli sans cos() à mi-feu, cos() sous @supports', () => {
    expect(declOf(topLevel, '.lrKeyLit', 'opacity')).toEqual(['calc(0.15 + var(--lr-e) * 0.5)']);
    const supports = blocksOf(/@supports\s*\(scale:\s*cos\(0deg\)\)/);
    expect(supports).toHaveLength(1);
    expect(declOf(supports[0], '.lrKeyLit', '--lr-k')).toEqual(['clamp(0, calc((cos(var(--lit-turn)) - 0.6) * 2.5), 1)']);
    expect(declOf(supports[0], '.lrKeyLit', 'opacity')).toEqual(['calc(0.15 + var(--lr-e) * (0.25 + 0.6 * var(--lr-k)))']);
    expect(css.indexOf('opacity: calc(0.15 + var(--lr-e) * 0.5)')).toBeLessThan(css.indexOf('@supports (scale: cos(0deg))'));
  });

  it('salle éteinte : laque hors de l’arc au scrim 34 % × --lr-e, jamais sous les textes ; or à 0,9', () => {
    expect(declOf(topLevel, '.rarLR .mat::after', 'opacity')).toEqual(['var(--lr-e)']);
    expect(declOf(topLevel, '.rarLR .mat::after', 'mask-image')).toEqual([
      'linear-gradient(to bottom, transparent 19cqi, var(--color-scrim) 24cqi)',
    ]);
    expect(declOf(topLevel, '.rarLR .mat::after', 'background')).toEqual(['color-mix(in oklch, var(--color-scrim) 34%, transparent)']);
    expect(declOf(topLevel, '.rarLR .lrNiche', 'opacity')).toEqual(['calc(1 - var(--lr-e) * 0.1)']);
  });

  it('aucune couleur hors des jetons déclarés', () => {
    const globals = readFileSync(path.resolve(__dirname, '../../app/globals.css'), 'utf-8');
    const names = new Set([...css.matchAll(/var\(--color-([a-z0-9-]+)\)/g)].map(m => m[1]));
    expect(names.size).toBeGreaterThan(0);
    for (const name of names) expect(globals).toMatch(new RegExp(`--color-${name}\s*:`));
  });

  it('rai : cônes fixes qui tournent et s’ouvrent, faisceau de 0,6 à 1', () => {
    const cone = leafRules(topLevel).find(r => r.selectors.includes('.lrRay::before') && r.selectors.includes('.lrRay::after'));
    expect(cone?.body).toMatch(/rotate:\s*var\(--lr-rot\)/);
    expect(cone?.body).toMatch(/scale:\s*var\(--lr-sx\) 1/);
    expect(declOf(topLevel, '.lrRay', 'translate')).toEqual(['var(--lr-ox) 0']);
    expect(declOf(topLevel, '.lrBeam .lrRay::before', 'opacity')).toEqual(['calc(0.6 + var(--lr-e) * 0.4)']);
    expect(declOf(topLevel, '.lrBeam .lrRay::after', 'content')).toEqual(['none']);
  });

  it('relighting : fondu enchaîné grille / main sur le même cône', () => {
    expect(declOf(topLevel, '.rarLR .shine .lrRay::before', 'opacity')).toEqual(['calc(1 - var(--lr-e))']);
    expect(declOf(topLevel, '.rarLR .shine .lrRay::after', 'opacity')).toEqual(['var(--lr-e)']);
    expect(declOf(topLevel, '.rarLR .shine .lrRay::after', 'background').join()).toContain(
      'color-mix(in oklch, var(--color-scrim) 75%, transparent) 0deg',
    );
  });

  it('flaques au sol : suivent l’impact, se resserrent en main', () => {
    expect(declOf(topLevel, '.lrBeam::after', 'translate')).toEqual(['var(--lr-floor-x) 0']);
    expect(declOf(topLevel, '.lrBeam::after', 'scale')).toEqual(['calc(1 - var(--lr-e) * 0.27) calc(1 - var(--lr-e) * 0.13)']);
    expect(declOf(topLevel, '.rarLR .shine::after', 'scale')).toEqual(['calc(1 - var(--lr-e) * 0.27) calc(1 - var(--lr-e) * 0.15)']);
  });

  it('décor LR en parallaxe lointaine', () => {
    expect(declOf(topLevel, '.rarLR .artDecor', 'scale')).toEqual(['1.14']);
    expect(declOf(topLevel, '.rarLR .artDecor', 'translate')).toEqual([
      'calc((var(--px) - 50%) * 0.1) calc((var(--py) - 50%) * 0.07)',
    ]);
    expect(declOf(topLevel, '.rarLR .artImage', 'translate')).toEqual([
      'calc((var(--px) - 50%) * 0.1) calc((var(--py) - 50%) * 0.07)',
    ]);
  });

  it('rais : will-change en mode vivant seulement', () => {
    const rule = leafRules(topLevel).find(
      r =>
        r.selectors.length === 3 &&
        ['.holoLive .lrRay', '.holoLive .lrRay::before', '.holoLive .lrRay::after'].every(sel => r.selectors.includes(sel)),
    );
    expect(rule?.body).toMatch(/will-change:\s*transform, opacity/);
  });

  it('UR : demi-jour, rayons, cœur blanc et éclat de moulure montent avec --ur-e', () => {
    expect(declOf(topLevel, '.urSun', 'opacity')).toEqual(['calc(0.6 + var(--ur-e) * 0.4)']);
    expect(declOf(topLevel, '.urRays', 'opacity')).toEqual(['calc(0.35 + var(--ur-e) * 0.65)']);
    expect(declOf(topLevel, '.rarUR .mat::after', 'opacity')).toEqual(['calc(0.55 + var(--ur-e) * 0.45)']);
    expect(declOf(topLevel, '.rarUR .nicheLit', 'opacity')).toEqual(['calc(0.55 + var(--ur-e) * 0.45)']);
  });

  it('UR : barre portée par des carrés de 180cqi qui tournent avec --lit-turn ; masques fixes', () => {
    const squares = leafRules(topLevel).find(
      r => ['.urSun::before', '.urRays::before', '.rarUR .mat::after'].every(sel => r.selectors.includes(sel)),
    );
    expect(squares?.body).toMatch(/rotate:\s*var\(--lit-turn\)/);
    for (const sel of ['.urSun', '.urRays']) {
      const body = bodiesOf(sel, topLevel).join();
      expect(body).not.toMatch(/rotate/);
      expect(body).not.toMatch(/var\(--lit-turn\)/);
    }
    expect(css).not.toContain('urBar');
  });

  describe('mouvement réduit', () => {
    const reduced = blocksOf(/prefers-reduced-motion:\s*reduce/).join('\n');

    it('pilotes figés aux valeurs de repos de la grille', () => {
      const rule = leafRules(reduced).find(r => r.selectors.includes('.rarUR') && r.selectors.includes('.rarLR'));
      expect(rule).toBeDefined();
      for (const re of [/--lit-turn:\s*-30deg/, /--lr-e:\s*0\s*(;|$)/, /--ur-e:\s*0\s*(;|$)/, /--lr-ox:\s*11\.5%/, /--lr-a:\s*132deg/]) {
        expect(rule!.body).toMatch(re);
      }
    });

    it('--lr-ox figé = apex calculé avec le --px par défaut de .card', () => {
      const px = Number(rulesOf('card').join('\n').match(/--px:\s*([\d.]+)%/)?.[1]);
      expect(px).toBe(35);
      const ox = Number(declOf(reduced, '.rarUR', '--lr-ox')[0]?.replace('%', ''));
      expect(px * 0.9 - 20).toBeCloseTo(ox, 5);
    });

    it('statue et décor sans parallaxe, copie éclairée calée sans compensation', () => {
      const still = leafRules(reduced).find(r => r.selectors.includes('.lrStatueWrap') && r.selectors.includes('.rarLR .artDecor'));
      expect(still?.selectors).toContain('.rarLR .artImage');
      expect(still?.body).toMatch(/translate:\s*none/);
      expect(declOf(reduced, '.lrStatueWrap', 'scale')).toEqual(['none']);
      expect(declOf(reduced, '.lrLitMover', 'translate')).toEqual(['var(--lr-ox) 0']);
      expect(declOf(reduced, '.lrStatueLit', 'transform')).toEqual(['rotate(calc(-1 * var(--lr-rot))) translate(calc(-1 * var(--lr-ox)), 0)']);
    });

    it('le bloc qui fige les pilotes vient après les règles qu’il surcharge (même spécificité : l’ordre du fichier décide)', () => {
      const block = blocksOf(/prefers-reduced-motion:\s*reduce/).find(b => b.includes('--lr-e'))!;
      const at = css.indexOf(block);
      expect(at).toBeGreaterThan(css.lastIndexOf('\n.lrStatueLit {'));
      expect(at).toBeGreaterThan(css.indexOf('\n.lrStatueWrap {'));
      expect(at).toBeGreaterThan(css.indexOf('\n.lrLitMover {'));
      expect(at).toBeGreaterThan(css.indexOf('\n.rarLR {'));
      expect(at).toBeGreaterThan(css.indexOf('\n.rarUR {'));
      expect(at).toBeGreaterThan(css.indexOf('\n.rarLR .artDecor,'));
    });
  });

  it('grille : les calques à --lr-e nul ne sont pas peints', () => {
    for (const sel of ['.holoStatic.rarLR .mat::after', '.holoStatic.rarLR .nicheLit::after', '.holoStatic.rarLR .shine .lrRay::after']) {
      expect(declOf(topLevel, sel, 'display')).toEqual(['none']);
    }
  });
});
