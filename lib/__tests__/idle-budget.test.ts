import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from './css-blocks';

// Garde du budget d'idle des salles (Cabinet des feuilles, PR 0a ; spec §3 et §6). Audit TEXTUEL
// de chaque CSS Module de components/salle/** (jsdom n'applique pas le CSS) :
//   1. un @keyframes (ou @-webkit-keyframes) n'anime que opacity, translate, rotate, scale ;
//   2. une règle qui porte une animation (autre que `none`) ne déclare ni filter, ni backdrop-filter,
//      ni mix-blend-mode, y compris dans un @media, un @supports, un @container ou du CSS imbriqué
//      (`&:hover { … }`) : le CSS est lu en arbre (comptage d'accolades), pas par blocs feuilles ;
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

interface CssLevel {
  /** Déclarations directes du bloc (hors blocs imbriqués). */
  decls: Array<[prop: string, value: string]>;
  /** Blocs enfants : règles imbriquées (nesting CSS) et at-rules. */
  children: Array<{ prelude: string; body: string }>;
}

/**
 * Découpe un corps de bloc en déclarations directes et blocs enfants, par comptage d'accolades :
 * le CSS imbriqué (`.a { animation: …; filter: …; &:hover { … } }`) garde ainsi ses déclarations.
 */
function parseLevel(src: string): CssLevel {
  let decls = '';
  let buf = '';
  const children: CssLevel['children'] = [];
  for (let i = 0; i < src.length; ) {
    if (src[i] === '{') {
      const end = blockEnd(src, i);
      const cut = Math.max(buf.lastIndexOf(';'), buf.lastIndexOf('}')) + 1;
      decls += buf.slice(0, cut) + ';';
      children.push({ prelude: buf.slice(cut).trim(), body: src.slice(i + 1, end - 1) });
      buf = '';
      i = end;
    } else {
      buf += src[i++];
    }
  }
  return { decls: declarations(decls + buf), children };
}

const animates = (decls: CssLevel['decls']): boolean =>
  decls.some(([prop, value]) => ANIMATION_PROPS.has(prop) && value.toLowerCase() !== 'none');
const stopsAnimation = (decls: CssLevel['decls']): boolean =>
  decls.some(([prop, value]) => ANIMATION_PROPS.has(prop) && value.toLowerCase() === 'none');

/** Violations du budget d'idle dans un CSS (vide si conforme). */
function auditIdleCss(source: string): string[] {
  const css = stripComments(source);
  const violations: string[] = [];
  let moving = 0;

  // (2) @keyframes et @-webkit-keyframes, où qu'ils soient : propriétés animées autorisées seulement.
  const auditKeyframes = (name: string, body: string): void => {
    moving++;
    for (const step of parseLevel(body).children) {
      for (const [prop] of parseLevel(step.body).decls) {
        if (!KEYFRAME_PROPS.has(prop)) violations.push(`@keyframes ${name} anime ${prop}`);
      }
    }
  };

  // (3) règles animées : aucun filtre ni fusion. Prudence sur le CSS imbriqué : un bloc imbriqué
  // (état `&:hover`, `@media`, `@supports`, `@container`, descendant) sous une règle animée hérite de
  // son statut, et une animation imbriquée sous une règle qui porte un filtre est refusée aussi.
  const walk = (body: string, label: string, inherited: boolean, parentForbidden: string[]): void => {
    const { decls, children } = parseLevel(body);
    const own = animates(decls);
    const isAnimated = own || (inherited && !stopsAnimation(decls));
    if (own) moving++;
    const forbidden = decls.map(([prop]) => prop).filter(prop => FORBIDDEN_ON_ANIMATED.has(prop));
    if (isAnimated) {
      for (const prop of [...forbidden, ...(own ? parentForbidden : [])]) {
        violations.push(`${label || '(racine)'} : ${prop} sur une règle animée`);
      }
    }
    for (const child of children) {
      const kf = /^@(?:-webkit-)?keyframes\s+(\S+)/.exec(child.prelude);
      if (kf) auditKeyframes(kf[1], child.body);
      else walk(child.body, label ? `${label} ${child.prelude}` : child.prelude, isAnimated, [...parentForbidden, ...forbidden]);
    }
  };
  walk(css, '', false, []);

  // (4) mouvement réduit obligatoire dès qu'il y a du mouvement.
  if (moving > 0 && !/@media[^{]*prefers-reduced-motion\s*:\s*reduce/.test(css)) {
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
    ['nesting + filter (déclarations à côté d’un bloc imbriqué)', `@keyframes k { to { opacity: 1; } } .a { animation: k 9s; filter: blur(2px); &:hover { opacity: 1; } } ${RM}`],
    ['filter dans un @media imbriqué sous une règle animée', `@keyframes k { to { opacity: 1; } } .a { animation: k 9s; @media (width >= 48rem) { filter: blur(2px); } } ${RM}`],
    ['animation imbriquée sous une règle qui porte un filter', `@keyframes k { to { opacity: 1; } } .a { filter: blur(2px); &:hover { animation: k 9s; } } ${RM}`],
    ['@keyframes dans un @media qui anime transform', `@media (width >= 48rem) { @keyframes k { to { transform: scale(2); } } } ${RM}`],
  ])('%s : violation', (_label, css) => expect(auditIdleCss(css).length).toBeGreaterThan(0));
  it('nesting conforme : règle animée avec un état imbriqué sans filtre', () =>
    expect(auditIdleCss(`@keyframes k { to { opacity: 1; } } .a { animation: k 9s; opacity: 0.9; &:hover { scale: 1.02; } } ${RM}`)).toEqual([]));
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

// Règle globale de pause (spec §6) : hors onglet, IdlePause pose html[data-idle="paused"] et toutes
// les animations d'une salle (descendants du RoomShell, marqueur [data-salle], et leurs
// pseudo-éléments) se figent, y compris celles d'un module de salle qui oublierait sa propre règle.
// Hors `@layer` : une règle superposée perdrait face aux `animation` des CSS Modules.
describe('globals.css : pause d’idle des salles', () => {
  const globals = stripComments(readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8'));
  const SELECTORS = [
    'html[data-idle="paused"] [data-salle] *',
    'html[data-idle="paused"] [data-salle] *::before',
    'html[data-idle="paused"] [data-salle] *::after',
  ];
  /** CSS de premier niveau, blocs `@layer` et `@theme` retirés. */
  function unlayered(css: string): string {
    let out = '';
    for (let i = 0; i < css.length; ) {
      const at = css.slice(i).search(/@(layer|theme)\b/);
      if (at === -1) return out + css.slice(i);
      out += css.slice(i, i + at);
      const open = css.indexOf('{', i + at);
      let depth = 0;
      let j = open;
      for (; j < css.length; j++) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}' && --depth === 0) break;
      }
      i = j + 1;
    }
    return out;
  }
  it('une règle hors @layer met en pause tout le contenu d’un RoomShell', () => {
    const top = unlayered(globals);
    const rule = /([^{}]+)\{([^{}]*)\}/g;
    const match = [...top.matchAll(rule)].find(m => /animation-play-state:\s*paused/.test(m[2]));
    expect(match, 'règle animation-play-state: paused introuvable hors @layer').toBeDefined();
    const selectors = match![1].split(',').map(s => s.trim().replace(/'/g, '"'));
    for (const sel of SELECTORS) expect(selectors, sel).toContain(sel);
  });
});
