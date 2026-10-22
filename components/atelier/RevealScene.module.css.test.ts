// components/atelier/RevealScene.module.css.test.ts
// Garde-fous du CSS de la scène du reveal (issue #194) : jetons de couleur
// uniquement, animations de transform/opacity seules, aucune boucle infinie,
// respirations d'ambiance finies et coupées en mouvement réduit et à l'état final.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Retirer les commentaires : un « #194 » passerait pour une couleur hexadécimale.
function load(file: string): string {
  return readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}
const css = load('RevealScene.module.css');
// Le mur du cabinet (enduits, atelier, vignette) vit dans CabinetWall, partagé avec l'établi.
const wall = load('CabinetWall.module.css');
const both = `${css}\n${wall}`;

function keyframeBlocks(source: string): string[] {
  const blocks: string[] = [];
  const re = /@keyframes\s+[\w-]+\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (depth > 0 && i < source.length) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    blocks.push(source.slice(m.index + m[0].length, i - 1));
  }
  return blocks;
}

describe('RevealScene.module.css', () => {
  it('aucune couleur littérale (jetons uniquement)', () => {
    for (const source of [css, wall]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/oklch\(/);
      expect(source).not.toMatch(/rgba?\(/);
      expect(source).not.toMatch(/\b(white|black)\b(?!-)/);
    }
  });

  it('les @keyframes n’animent que opacity et transform', () => {
    const blocks = keyframeBlocks(both);
    expect(keyframeBlocks(wall).length).toBeGreaterThan(0);
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      const props = [...block.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
      for (const prop of props) expect(['opacity', 'transform']).toContain(prop);
    }
  });

  it('l’indice de cartel est masqué à tout data-step posé hors composing, sans transition en mouvement réduit', () => {
    expect(css).toMatch(/\.scene\[data-step\]:not\(\[data-step='composing'\]\) \.iHint \{\s*opacity: 0;/);
    expect(css).not.toMatch(/\.scene\[data-step='(painting|final)'\] \.iHint/);
    expect(css).toMatch(/\.scene\[data-reduced\] \.iHint \{\s*transition: none;/);
    expect(css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\r?\n\}/)?.[1]).toMatch(/\.iHint \{\s*transition: none;/);
  });

  it('dévoilement : l’indice part d’un coup, comme le moteur pose le vrai cartel (aucun chevauchement)', () => {
    // unveil() termine le fondu d'entrée du vrai cartel (engine.ts) : un indice encore en fondu
    // se superposait à lui quand la carte se dévoile aussitôt connue.
    expect(css).toMatch(/\.scene\[data-step='unveiling'\] \.iHint \{\s*transition: none;/);
  });

  it('aucune animation infinie', () => {
    expect(css).not.toMatch(/infinite/);
    expect(wall).not.toMatch(/infinite/);
  });

  it('mouvement réduit : le bloc prefers-reduced-motion coupe les animations d’ambiance', () => {
    const reduce = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/;
    const sceneBlock = css.match(reduce);
    expect(sceneBlock?.[1]).toMatch(/\.festonIn::after/);
    expect(sceneBlock?.[1]).toMatch(/animation:\s*none/);
    const wallBlock = wall.match(reduce);
    expect(wallBlock?.[1]).toMatch(/\.room\b/);
    expect(wallBlock?.[1]).toMatch(/animation:\s*none/);
  });

  it('respirations d’ambiance : un nombre d’itérations fini couvrant au moins 45 s', () => {
    const decls = [...both.matchAll(/animation:\s*(\w+)\s+([\d.]+)(ms|s)\s+[\w-]+\s+(\d+)\s+alternate/g)];
    const names = decls.map(m => m[1]);
    expect(names).toEqual(expect.arrayContaining(['roomBreathe', 'festonBreath']));
    for (const [, , dur, unit, count] of decls) {
      const seconds = Number(dur) * (unit === 'ms' ? 0.001 : 1);
      expect(seconds * Number(count)).toBeGreaterThanOrEqual(45);
    }
  });

  it('état final et mouvement forcé : les respirations s’arrêtent', () => {
    expect(css).toMatch(/\[data-step='final'\][^{]*\.festonIn::after\s*\{[^}]*animation:\s*none/);
    expect(wall).toMatch(/\[data-step='final'\][^{]*\.room\s*\{[^}]*animation-play-state:\s*paused/);
    expect(wall).toMatch(/\[data-reduced\][^{]*\.room[^{]*\{[^}]*animation:\s*none/);
    // Ces états viennent d'un ancêtre (la racine de la scène ou de l'établi) : sélecteur global.
    expect(wall).toMatch(/:global\(\[data-step='final'\]\)\s*\.room/);
    expect(wall).toMatch(/:global\(\[data-step='unveiling'\]\)\s*\.room/);
    expect(wall).toMatch(/:global\(\[data-step='unveiling'\]\[data-rar='LR'\]\)\s*\.room/);
    expect(wall).toMatch(/:global\(\[data-step='final'\]\[data-rar='LR'\]\)\s*\.room/);
    expect(wall).toMatch(/:global\(\[data-reduced\]\)\s*\.room/);
  });

  it('images servies depuis public/reveal (aucune data URI)', () => {
    expect(both).not.toMatch(/data:image/);
    for (const name of ['atelier', 'plaster-hi', 'plaster-lo']) {
      expect(wall).toContain(`url('/reveal/${name}.webp')`);
    }
    expect(css).toContain(`url('/reveal/feston.webp')`);
  });

  it('géométrie de la colonne identique à celle de RevealOverlay.module.css (placement du bouton)', () => {
    expect(geometry(css).length).toBeGreaterThanOrEqual(8);
    expect(geometry(overlay)).toEqual(geometry(css));
  });

  it('paliers d’échelle : mêmes conditions @media dans la scène et l’overlay', () => {
    expect(scaleSteps(css).length).toBeGreaterThanOrEqual(5);
    expect(scaleSteps(overlay)).toEqual(scaleSteps(css));
  });

  it('passation de l’établi : le fantôme porte la géométrie et les paliers de la scène', () => {
    // La plaque témoin glisse jusqu'au rectangle du fantôme : il doit tomber sur la plaque du graveur.
    expect(geometry(handoff)).toEqual(geometry(css));
    expect(scaleSteps(handoff)).toEqual(scaleSteps(css));
  });

  it('passation de l’établi : le calque prend les clics pendant le trajet (barres comprises)', () => {
    // Un clic sur la navigation démonterait l'établi pendant que /api/generate continue.
    const layer = handoff.match(/\.layer\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(layer).toMatch(/pointer-events:\s*auto/);
    expect(layer).toMatch(/z-index:\s*calc\(var\(--z-modal\) \+ 1\)/);
  });

  it('petits écrans : carte entière et bouton visible à chaque palier de hauteur', () => {
    // Colonne au plus large (--reveal-cw = 320px) : 320 × 1,4 + 14 + 72 = 534 px, centrée à
    // H/2 − 28 px ; le bouton (44 px) est posé 12 px sous le cartel. Pour une hauteur H :
    // haut de colonne = H/2 − 28 − 267·s ≥ 0, bas du bouton = H/2 + 28 + 267·s ≤ H − 8.
    const base = Number(css.match(/\.scene\s*\{[^}]*--reveal-scale:\s*([\d.]+)/)?.[1]);
    const steps = scaleSteps(css)
      .map(s => s.match(/^\(max-height:\s*(\d+)px\) => --reveal-scale: ([\d.]+)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map(m => ({ max: Number(m[1]), scale: Number(m[2]) }))
      .sort((a, b) => b.max - a.max);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    // Chaque plage [palier suivant + 1, palier] est vérifiée à sa hauteur la plus basse ; la
    // dernière jusqu'au paysage de téléphone (844 × 390).
    const ranges = [{ min: steps[0].max + 1, scale: base }, ...steps.map((s, i) => ({ min: i + 1 < steps.length ? steps[i + 1].max + 1 : 390, scale: s.scale }))];
    for (const { min: H, scale } of ranges) {
      expect(H / 2 - 28 - 267 * scale, `haut de colonne à H = ${H}`).toBeGreaterThanOrEqual(0);
      expect(H / 2 + 28 + 267 * scale, `bas du bouton à H = ${H}`).toBeLessThanOrEqual(H - 8);
    }
  });

  it('le bouton reste dans l’écran : top borné à 100 % − 3,5rem', () => {
    const rule = overlay.match(/\.actionButton\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/top:\s*min\(\s*calc\(var\(--reveal-top\)[^;]*,\s*calc\(100% - 3\.5rem\)\s*\)\s*;/);
  });

  it('attente : le recto (composité, holo) est masqué sous la plaque, pas seulement par backface-visibility', () => {
    const rule = css.match(/((?:\.scene\[data-step='[a-z]+'\]\s*\.front\s*,?\s*)+)\{([^}]*)\}/g) ?? [];
    const hiding = rule.find(r => /opacity:\s*0\s*;/.test(r) && /composing/.test(r));
    expect(hiding).toBeDefined();
    expect(hiding).toMatch(/\.scene\[data-step='composing'\]\s*\.front/);
    expect(hiding).toMatch(/\.scene\[data-step='painting'\]\s*\.front/);
    expect(hiding).not.toMatch(/unveiling|final/);
  });
});

const overlay = readFileSync(join(__dirname, 'RevealOverlay.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const handoff = readFileSync(join(__dirname, 'etabli', 'EtabliHandoff.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function geometry(source: string): string[] {
  return [...source.matchAll(/(--reveal-(?:cw|scale|gap|insc-h|col-h|top)):\s*([^;]+);/g)].map(m => `${m[1]}: ${m[2].trim()}`);
}

// Les paliers d'échelle : « condition @media => déclarations », dans l'ordre du fichier.
function scaleSteps(source: string): string[] {
  return [...source.matchAll(/@media\s*([^{]+)\{\s*\.(?:scene|overlay|ghost)\s*\{([^}]*)\}\s*\}/g)]
    .filter(m => /--reveal-scale/.test(m[2]))
    .map(m => `${m[1].trim().replace(/\s+/g, ' ')} => ${m[2].trim().replace(/;$/, '')}`);
}
