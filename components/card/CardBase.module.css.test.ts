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

  it('PR a : .shine et .glare masqués (la PR b les active)', () => {
    expect(rulesOf('shine').some(body => /display:\s*none/.test(body))).toBe(true);
    expect(rulesOf('glare').some(body => /display:\s*none/.test(body))).toBe(true);
  });

  it('ARCHIVED : piste de progression masquée visuellement mais gardée pour l’accessibilité', () => {
    const body = rulesOf('srOnlyTrack').join('\n');
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/clip/);
    expect(body).not.toMatch(/display:\s*none/);
  });

  it('pas de transform 3D sur .face (un calque GPU par carte en grille)', () => {
    expect(rulesOf('face').join('\n')).not.toMatch(/transform|will-change|preserve-3d/);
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

  it('emblème LR : contour fin (stroke-width 6) pour ne pas manger les bandes or', () => {
    expect(rulesOf('emblemPath').join('\n')).toMatch(/stroke-width:\s*6\s*;/);
  });

  it('classes importées par RevealOverlay conservées', () => {
    for (const cls of ['skeleton', 'skeletonArt', 'skeletonContent', 'skeletonLine']) {
      expect(css).toMatch(new RegExp(`\\.${cls}\\s*\\{`));
    }
  });
});
