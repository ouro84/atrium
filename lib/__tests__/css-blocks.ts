// Helpers de test partagés : lecture textuelle de blocs CSS (app/globals.css, CSS Modules).
// Fichier hors `*.test.ts` exprès : Vitest le chargerait sinon comme une suite vide
// (patron lib/__tests__/supabase-mock.ts). Algorithme repris de l'ancien test du décor de l'atrium (#186).

/** Retire les commentaires CSS. */
export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Corps (accolades exclues) du premier bloc dont l'ouverture est `opener` ; lève s'il est introuvable. */
export function blockBody(source: string, opener: string): string {
  const start = source.indexOf(opener);
  if (start === -1) throw new Error(`Bloc CSS introuvable : ${opener}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error(`Bloc CSS non fermé : ${opener}`);
}

/** Commentaires retirés, espaces réduits : pour comparer deux blocs. */
export function normalize(text: string): string {
  return stripComments(text).replace(/\s+/g, ' ').trim();
}

/**
 * Blocs `:root` de app/globals.css : jour (premier `:root {`), nuit explicite
 * (`:root[data-theme="dark"]`) et nuit Auto (`prefers-color-scheme: dark`). Mêmes ouvreurs
 * que l'ancien test du décor de l'atrium (#186) ; corps bruts (commentaires compris).
 */
export function nightBlocks(css: string): { day: string; nightExplicit: string; nightAuto: string } {
  return {
    day: blockBody(css, ':root {'),
    nightExplicit: blockBody(css, ':root[data-theme="dark"] {'),
    nightAuto: blockBody(blockBody(css, '@media (prefers-color-scheme: dark) {'), ':root:not([data-theme="light"]) {'),
  };
}
