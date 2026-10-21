import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from './css-blocks';

// Garde du budget d'idle des salles (Cabinet des feuilles, PR 0a ; spec §3 et §6). Audit TEXTUEL
// de chaque CSS Module de components/salle/** (jsdom n'applique pas le CSS) :
//   1. un @keyframes (ou @-webkit-keyframes) n'anime que opacity, translate, rotate, scale ;
//   2. une règle qui porte une animation (autre que `none`) ne déclare ni filter, ni backdrop-filter,
//      ni mix-blend-mode, y compris dans un @media, un @supports ou un @container ;
//   3. un module qui anime contient un bloc @media (prefers-reduced-motion: reduce).
// La mesure réelle (couches, écarts, images/s) se fait à la main : scripts/salles/measure-idle.mjs.

const KEYFRAME_PROPS = new Set(['opacity', 'translate', 'rotate', 'scale', 'animation-timing-function']);
const FORBIDDEN_ON_ANIMATED = new Set(['filter', 'backdrop-filter', '-webkit-backdrop-filter', 'mix-blend-mode']);
const ANIMATION_PROPS = new Set(['animation', 'animation-name', '-webkit-animation', '-webkit-animation-name']);

/** Déclarations `propriété: valeur` d'un corps de règle sans accolade. */
function declarations(body: string): Array<[prop: string, value: string]> {
  return body
    .split(';')
    .map(d => d.trim())
    .filter(d => d.includes(':'))
    .map(d => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()] as [string, string];
    });
}

/** Fin (exclue) du bloc dont l'accolade ouvrante est à `open`. */
function blockEnd(css: string, open: number): number {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return i + 1;
  }
  throw new Error('bloc CSS non fermé');
}

/** Violations du budget d'idle dans un CSS (vide si conforme). */
function auditIdleCss(source: string): string[] {
  const violations: string[] = [];
  let css = stripComments(source);

  // (2) @keyframes et @-webkit-keyframes : propriétés animées autorisées seulement, puis retrait.
  let keyframes = 0;
  const kfRe = /@(?:-webkit-)?keyframes\s+([^\s{]+)\s*\{/g;
  let rest = '';
  let cursor = 0;
  for (let m = kfRe.exec(css); m; m = kfRe.exec(css)) {
    const open = m.index + m[0].length - 1;
    const end = blockEnd(css, open);
    keyframes++;
    for (const leaf of css.slice(open + 1, end - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const [prop] of declarations(leaf[2])) {
        if (!KEYFRAME_PROPS.has(prop)) violations.push(`@keyframes ${m[1]} anime ${prop}`);
      }
    }
    rest += css.slice(cursor, m.index);
    cursor = end;
    kfRe.lastIndex = end;
  }
  css = rest + css.slice(cursor);

  // (3) règles animées : aucun filtre ni fusion, même imbriquées dans un @media / @supports / @container.
  let animated = 0;
  for (const leaf of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = declarations(leaf[2]);
    const isAnimated = decls.some(([prop, value]) => ANIMATION_PROPS.has(prop) && value.toLowerCase() !== 'none');
    if (!isAnimated) continue;
    animated++;
    for (const [prop] of decls) {
      if (FORBIDDEN_ON_ANIMATED.has(prop)) violations.push(`${leaf[1].trim()} : ${prop} sur une règle animée`);
    }
  }

  // (4) mouvement réduit obligatoire dès qu'il y a du mouvement.
  if ((keyframes > 0 || animated > 0) && !/@media[^{]*prefers-reduced-motion\s*:\s*reduce/.test(css)) {
    violations.push('module animé sans bloc @media (prefers-reduced-motion: reduce)');
  }
  return violations;
}

const RM = '@media (prefers-reduced-motion: reduce) { .a { animation: none; } }';

describe('auditIdleCss (fixtures)', () => {
  it('module statique : conforme', () => expect(auditIdleCss('.a { opacity: 0.5; }')).toEqual([]));
  it('opacity / translate / rotate / scale animés avec bloc réduit : conforme', () =>
    expect(auditIdleCss(`@keyframes k { from { opacity: 0; translate: 0 0; } to { opacity: 1; rotate: 2deg; scale: 1.02; } } .a { animation: k 9s infinite; } ${RM}`)).toEqual([]));
  it('commentaire qui parle de filter : ignoré', () =>
    expect(auditIdleCss(`/* pas de filter: blur ici */ @keyframes k { to { opacity: 1; } } .a { animation: k 9s; } ${RM}`)).toEqual([]));
  it.each([
    ['background-position animé', `@keyframes k { to { background-position: 10px 0; } } .a { animation: k 9s; } ${RM}`],
    ['transform animé', `@keyframes k { to { transform: translateX(2px); } } .a { animation: k 9s; } ${RM}`],
    ['-webkit-keyframes', `@-webkit-keyframes k { to { width: 2px; } } ${RM}`],
    ['filter sur une règle animée dans un @media', `@keyframes k { to { opacity: 1; } } @media (width >= 48rem) { .a { animation: k 9s; filter: blur(2px); } } ${RM}`],
    ['animation-name + mix-blend-mode dans un @supports', `@keyframes k { to { opacity: 1; } } @supports (scale: 1) { .a { animation-name: k; mix-blend-mode: screen; } } ${RM}`],
    ['backdrop-filter sur une règle animée', `@keyframes k { to { opacity: 1; } } .a { animation: k 9s; backdrop-filter: blur(4px); } ${RM}`],
    ['animation sans bloc prefers-reduced-motion', '@keyframes k { to { opacity: 1; } } .a { animation: k 9s; }'],
  ])('%s : violation', (_label, css) => expect(auditIdleCss(css).length).toBeGreaterThan(0));
  it('animation: none à côté d’un filter : conforme', () =>
    expect(auditIdleCss('.a { animation: none; filter: blur(1px); }')).toEqual([]));
});

describe('CSS Modules des salles', () => {
  const dir = join(process.cwd(), 'components', 'salle');
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.module.css'))
    .map(f => join(dir, f))
    .sort();
  it('au moins un module scanné (la garde n’est pas vide)', () => expect(files.length).toBeGreaterThan(0));
  it.each(files)('%s respecte le budget d’idle', file => expect(auditIdleCss(readFileSync(file, 'utf8'))).toEqual([]));
});
