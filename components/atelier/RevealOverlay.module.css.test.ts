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
