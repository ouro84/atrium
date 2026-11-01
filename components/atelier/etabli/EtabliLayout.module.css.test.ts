// components/atelier/etabli/EtabliLayout.module.css.test.ts
// Garde-fous de la salle de l'établi (issue #194, PR c) : jetons de couleur uniquement, rien
// d'animé, mobile d'abord, la piste du bon et la barre d'onglets (--app-bottom-inset), le calque
// du cabinet sous le contenu, et `hidden` qui masque vraiment le bon pendant le reveal.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(__dirname, 'EtabliLayout.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));
const rule = (sel: string) => rules.filter(r => r.sel === sel).map(r => r.body).join('\n');

describe('EtabliLayout.module.css', () => {
  it('aucune couleur littérale (jetons uniquement)', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/oklch\(/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/hsla?\(/);
    expect(css).not.toMatch(/\b(white|black)\b(?!-)/);
  });

  it('rien ne s’anime dans la mise en page', () => {
    expect(css).not.toMatch(/animation\s*:/);
    expect(css).not.toMatch(/transition\s*:/);
    expect(css).not.toMatch(/@keyframes/);
  });

  it('mobile d’abord : paliers en min-width seulement', () => {
    expect(css).toMatch(/@media \(min-width: 768px\)/);
    expect(css).not.toMatch(/max-width:\s*\d+px\)/);
  });

  it('le cabinet est un calque fixe sous le contenu, dans un contexte isolé', () => {
    expect(rule('.root')).toMatch(/isolation:\s*isolate/);
    expect(rule('.cabinet')).toMatch(/position:\s*fixed/);
    expect(rule('.cabinet')).toMatch(/z-index:\s*-1/);
  });

  it('le cabinet commence sous la barre du haut, son mur garde la géométrie de l’écran entier', () => {
    // Plein écran, le cabinet (dans la racine positionnée et isolée) masquait l'en-tête d'AppNav.
    expect(rule('.cabinet')).toMatch(/inset:\s*var\(--etabli-nav-h\) 0 0/);
    expect(rule('.cabinet')).toMatch(/overflow:\s*hidden/);
    expect(rule('.cabinet .cabinetWall')).toMatch(/top:\s*calc\(-1 \* var\(--etabli-nav-h\)\)/);
    expect(rule('.root')).toMatch(/--etabli-nav-h:\s*0px/);
  });

  it('la salle tient dans l’écran moins la barre d’onglets, et le bon a une piste définie', () => {
    expect(rule('.room')).toMatch(/var\(--app-bottom-inset, 0px\)/);
    expect(rule('.room')).toMatch(/minmax\(0, 1fr\)/);
    expect(rule('.sheetSlot')).toMatch(/min-height:\s*0/);
  });

  it('vignette (téléphone) : l’entrée agrandie de la plaque ne fait pas défiler la page à l’horizontale', () => {
    // vignetteIn part de scale(1.12) : l'ombre et les traits de coupe dépassaient le bord droit (#155).
    expect(rule('.root[data-compact] .room')).toMatch(/overflow-x:\s*clip/);
  });

  it('`hidden` masque la salle malgré son display: grid', () => {
    expect(rule('.room[hidden]')).toMatch(/display:\s*none/);
  });
});
