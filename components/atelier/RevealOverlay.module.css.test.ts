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
  // RevealOverlay.tsx combine toujours .cardSlotAura et .cardSlotImpact avec
  // .cardSlot sur le même élément (className={[styles.cardSlot, ...]}).
  // `animation` ne fusionne jamais entre classes : la classe combinée doit
  // donc reprendre skeletonFadeIn elle-même, sinon elle écrase entièrement
  // l'animation d'apparition de .cardSlot et l'opacité reste bloquée à 0.
  it.each(['cardSlotAura', 'cardSlotImpact'])(
    '.%s reprend skeletonFadeIn dans sa propre déclaration animation',
    className => {
      const body = ruleBody(className);
      expect(body).toMatch(/animation:[^;]*skeletonFadeIn/);
    }
  );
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
