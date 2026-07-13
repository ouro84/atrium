import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// jsdom n'applique jamais le vrai CSS Modules (pas de `css: true` dans
// vitest.config.ts) : un test RTL classique ne peut PAS détecter une
// collision de shorthand `animation` entre deux classes combinées sur le
// même élément (issue #125 — bug reproduit deux fois : .cardSlotImpact,
// puis .cardSlotAura). Seule une vérification textuelle du fichier source
// peut verrouiller cet invariant en dehors d'une capture d'écran Playwright.
const css = readFileSync(path.resolve(__dirname, './RevealOverlay.module.css'), 'utf-8');

function ruleBody(className: string): string {
  const match = css.match(new RegExp(`\\.${className}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`Règle .${className} introuvable dans RevealOverlay.module.css`);
  return match[1];
}

function keyframesBody(name: string): string {
  const match = css.match(new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!match) throw new Error(`@keyframes ${name} introuvable dans RevealOverlay.module.css`);
  return match[1];
}

describe('RevealOverlay.module.css — composition des classes .cardSlot*', () => {
  // RevealOverlay.tsx combine .cardSlotImpact avec .cardSlot sur le même
  // élément (className={[styles.cardSlot, ...]}). `animation` ne fusionne
  // jamais entre classes : .cardSlotImpact doit donc reprendre skeletonFadeIn
  // elle-même, sinon elle écrase entièrement l'animation d'apparition de
  // .cardSlot et l'opacité reste bloquée à 0.
  it('.cardSlotImpact reprend skeletonFadeIn dans sa propre déclaration animation', () => {
    const body = ruleBody('cardSlotImpact');
    expect(body).toMatch(/animation:[^;]*skeletonFadeIn/);
  });

  // .cardSlotAura, elle, ne doit JAMAIS redéclarer `animation` directement :
  // le pulse vit sur ::after (boîte à part, jamais de collision possible
  // avec skeletonFadeIn). Si `animation` réapparaît un jour sur la classe
  // elle-même, le piège de collision est de retour — ce test le détecte
  // avant que quelqu'un ne le redécouvre à l'oeil.
  it('.cardSlotAura ne déclare jamais animation directement (vit sur ::after)', () => {
    const match = css.match(/\.cardSlotAura\s*\{([^}]*)\}/);
    if (match) expect(match[1]).not.toMatch(/animation:/);
  });

  // Cadre noir entre la carte et le glow (feedback, 3e essai) : scaler la
  // même boîte qui touche exactement les bords de la carte l'en écarte dès
  // que scale < 1. ::before est le liseré FIXE en GÉOMÉTRIE (jamais de
  // transform) qui reste collé en permanence au bord de la carte. Un fondu
  // d'apparition (auraIntro) sur `opacity` SEULE est autorisé : l'opacity ne
  // déplace aucune géométrie, le liseré reste collé au bord à chaque frame.
  it('.cardSlotAura::before ne transforme jamais sa géométrie (toujours collé au bord), fondu opacity seul admis', () => {
    const body = ruleBody('cardSlotAura::before');
    expect(body).not.toMatch(/transform:/);
    // Si une animation est déclarée, elle ne doit toucher que l'opacity
    // (auraIntro) — jamais auraBreathe (scale) ni un pulse de géométrie.
    if (/animation:/.test(body)) {
      expect(body).toMatch(/auraIntro/);
      expect(body).not.toMatch(/auraBreathe/);
    }
  });

  it('.cardSlotAura::after porte bien le pulse (auraBreathe)', () => {
    const body = ruleBody('cardSlotAura::after');
    expect(body).toMatch(/animation:[^;]*auraBreathe/);
  });

  // Régression (feedback : "toujours du on/off avec un peu de lag") : animer
  // le blur-radius/spread d'un box-shadow force un recalcul du flou (rendu
  // logiciel, pas compositeur GPU) à chaque frame — repaint trop coûteux,
  // frames sautées, perçu comme un clignotement. auraBreathe ne doit animer
  // que de l'opacity ; le box-shadow du ::after doit rester une valeur fixe
  // posée hors keyframes.
  it('@keyframes auraBreathe n\'anime jamais box-shadow (coût de repaint, cause du lag)', () => {
    const body = keyframesBody('auraBreathe');
    expect(body).not.toMatch(/box-shadow/);
    expect(body).toMatch(/opacity/);
  });

  // Régression (feedback, 4e essai, capture d'écran annotée) : scaler ::after
  // déplace SA PROPRE géométrie de halo à chaque frame — à scale≠1, son point
  // de mi-lancement du flou ne coïncide plus avec celui du liseré fixe de
  // ::before, ouvrant un anneau sombre entre les deux zones de flou. Plus
  // aucune géométrie ne doit jamais être animée ici : auraBreathe ne doit
  // toucher QUE l'opacity, jamais transform — la respiration doit venir d'un
  // fondu entre 2 tailles de halo FIGÉES (::before petit, ::after grand),
  // jamais d'un déplacement de bord.
  it('@keyframes auraBreathe n\'anime jamais transform (toute géométrie doit rester figée — cause du cadre noir)', () => {
    const body = keyframesBody('auraBreathe');
    expect(body).not.toMatch(/transform/);
  });

  it('.cardSlotAura::after ne déclare jamais transform statiquement (aucune géométrie mouvante)', () => {
    const body = ruleBody('cardSlotAura::after');
    expect(body).not.toMatch(/transform:/);
  });

  // Fix du cadre noir (feedback, 4e essai) : un box-shadow flou n'atteint
  // jamais son alpha max au ras de la carte (le flou "mi-lance" son dégradé
  // depuis le bord du spread). Un calque SOLIDE (blur 0) dans ::before comble
  // ce contact carte/glow sans zone de mi-lancement possible.
  it('.cardSlotAura::before porte un calque solide (blur 0) collé au bord, en plus du halo flouté', () => {
    const body = ruleBody('cardSlotAura::before');
    expect(body).toMatch(/box-shadow:[\s\S]*0 0 0 2px var\(--card-type-color/);
  });
});

describe('RevealOverlay.module.css — bordure de la carte révélée toujours colorée par le type', () => {
  // Feedback : le bord de la carte pendant le reveal restait bleu (bordure par
  // défaut de .card, CardBase.module.css) au lieu de la couleur du type, pour
  // toute carte DECK (Exposition déjà pleine) — CardBase ne colore la bordure
  // que pour HAND/ARCHIVED/holo. La règle doit exclure explicitement les
  // cartes holo (déjà correctement dorées via .cardHolo/.cardHoloSupreme),
  // sinon elle écraserait cette couleur au lieu de ne s'appliquer qu'aux
  // cartes "plates" (DECK non-holo).
  it('.cardFace force border-color: var(--card-type-color) sur la carte non-holo', () => {
    expect(css).toMatch(/\.cardFace article:not\(\[data-shine='holo'\]\):not\(\[data-shine='holo-supreme'\]\)\s*\{[^}]*border-color:\s*var\(--card-type-color\)/);
  });
});

describe('RevealOverlay.module.css — glow néon statique du bandeau de rareté (feedback : "plus wow")', () => {
  // Le glow du texte doit être statique (jamais un pulse) — vérifié en 2
  // temps : (1) la déclaration de base porte bien plusieurs text-shadow dont
  // un référençant --card-type-color, (2) @keyframes bannerImpact (seule
  // animation du bandeau) n'anime jamais text-shadow.
  it('.rarityBanner porte un text-shadow néon référençant --card-type-color', () => {
    const body = ruleBody('rarityBanner');
    expect(body).toMatch(/text-shadow:[^;]*var\(--card-type-color/);
  });

  it('@keyframes bannerImpact n\'anime jamais text-shadow (glow doit rester statique, pas de pulse)', () => {
    const body = keyframesBody('bannerImpact');
    expect(body).not.toMatch(/text-shadow/);
  });
});

describe('RevealOverlay.module.css — amplitude du zoom @keyframes bannerImpact', () => {
  // Feedback : le zoom bandeau ("part du fond, envahit l'écran") laggait
  // sur du matériel modeste — un calque rasterisé (texte) scalé à x9 est
  // trop lourd à recomposer à chaque frame. Une capture d'écran/e2e ne peut
  // pas verrouiller ça de façon fiable (le jank dépend du hardware du
  // runner CI, un test basé sur le timing de frame serait flaky) — seule
  // une vérification textuelle de la magnitude du scale() est fiable ici.
  // Ramené de x9/x7.5 à x4.2/x3.6 : plafond fixé à 5 pour garder de la marge
  // sans réautoriser un scale aussi lourd.
  it('ne dépasse jamais scale(5) — au-delà, le rasterisé redevient trop lourd (feedback lag)', () => {
    const body = keyframesBody('bannerImpact');
    const scales = [...body.matchAll(/scale\(([\d.]+)\)/g)].map(m => parseFloat(m[1]));
    expect(scales.length).toBeGreaterThan(0);
    for (const scale of scales) {
      expect(scale).toBeLessThanOrEqual(5);
    }
  });
});
