// scripts/salles/idle-metrics.mjs
//
// Fonctions PURES de l'outil de mesure d'idle des salles (measure-idle.mjs, PR 0a), testées par
// idle-metrics.test.ts. Aucune dépendance (ni navigateur, ni sharp).

/** @typedef {'mob' | 'desk'} Viewport */
/** @typedef {'light' | 'dark'} Theme */
/**
 * @typedef {object} IdleArgs
 * @property {string} base URL de base de l'appli (défaut http://localhost:3000).
 * @property {string[]} pages Chemins (`/reserve`) ou URL complètes (`http(s):`, `file:`).
 * @property {Viewport[]} viewports
 * @property {Theme[]} themes
 * @property {string | null} auth Fichier storageState Playwright, `null` sans session.
 */

const VIEWPORTS = /** @type {const} */ (['mob', 'desk']);
const THEMES = /** @type {const} */ (['light', 'dark']);
const DEFAULT_PAGES = ['/exposition', '/reserve', '/pantheon', '/profil', '/login'];

/**
 * Écart moyen absolu entre deux images brutes (tous octets, échelle 0-255).
 * @param {Uint8Array} a
 * @param {Uint8Array} b
 * @returns {number}
 */
export function meanAbsDiff(a, b) {
  if (a.length !== b.length) throw new Error(`images de tailles différentes : ${a.length} et ${b.length} octets`);
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
}

/**
 * Médiane (moyenne des deux valeurs du milieu si le nombre est pair). Ne modifie pas `xs`.
 * @param {number[]} xs
 * @returns {number}
 */
export function median(xs) {
  if (xs.length === 0) throw new Error('médiane d’un tableau vide');
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Budget de couches animées visibles (spec §3) : 3 sur téléphone, 6 sur bureau.
 * @param {Viewport} vp
 * @returns {number}
 */
export function layerBudget(vp) {
  return vp === 'mob' ? 3 : 6;
}

/**
 * Lit les arguments de la ligne de commande.
 * @param {string[]} argv Arguments après `node measure-idle.mjs`.
 * @returns {IdleArgs}
 */
export function parseArgs(argv) {
  /** @type {IdleArgs} */
  const out = {
    base: 'http://localhost:3000',
    pages: [...DEFAULT_PAGES],
    viewports: [...VIEWPORTS],
    themes: [...THEMES],
    auth: 'e2e/.auth/user.json',
  };
  for (let i = 0; i < argv.length; i++) {
    const opt = argv[i];
    if (opt === '--no-auth') { out.auth = null; continue; }
    const value = argv[i + 1];
    if (!['--base', '--pages', '--vp', '--theme', '--auth'].includes(opt)) throw new Error(`option inconnue : ${opt}`);
    if (value === undefined || value.startsWith('--')) throw new Error(`valeur manquante pour ${opt}`);
    i++;
    if (opt === '--base') out.base = value;
    else if (opt === '--auth') out.auth = value;
    else if (opt === '--pages') out.pages = value.split(',').map(p => p.trim()).filter(Boolean);
    else if (opt === '--vp') {
      if (!VIEWPORTS.includes(/** @type {Viewport} */ (value))) throw new Error(`viewport inconnu : ${value} (mob|desk)`);
      out.viewports = [/** @type {Viewport} */ (value)];
    } else {
      if (!THEMES.includes(/** @type {Theme} */ (value))) throw new Error(`thème inconnu : ${value} (light|dark)`);
      out.themes = [/** @type {Theme} */ (value)];
    }
  }
  return out;
}
