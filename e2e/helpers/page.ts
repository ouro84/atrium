// e2e/helpers/page.ts
// Aides communes de chargement des salles (issue #155 : tests instables en CI).
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Attend que React ait révélé le contenu streamé de la page. Une salle qui a un `loading.tsx` est
 * rendue en streaming : le squelette arrive d'abord, le contenu ensuite dans un `<div hidden id="S:n">`
 * en fin de `body`, que le script de React (`$RC` puis `$RV`) déplace à la place du squelette, à
 * l'image suivante puis jusqu'à 300 ms après la première peinture (révélations groupées de React 19.2).
 * Tant que ce segment caché existe, le contenu n'est pas encore dans `main` ; et si React a rendu la
 * page côté client entre-temps, chaque texte existe DEUX fois dans le DOM : un `getByText` ou un
 * `getByLabel` en mode strict échoue aussitôt (« resolved to 2 elements »), sans réessayer.
 * Si le format interne de React change, le sélecteur ne trouve plus rien et l'aide n'attend plus :
 * jamais de faux rouge, seulement une garde en moins.
 */
export async function waitForStreamedPage(page: Page): Promise<void> {
  await expect(page.locator('body > [hidden][id^="S:"]')).toHaveCount(0);
}

/** `page.goto` puis attente de la révélation du contenu streamé (voir `waitForStreamedPage`). */
export async function gotoRoom(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForStreamedPage(page);
}

/**
 * Attend l'hydratation d'une salle à grille de cartes (Exposition, Panthéon) : la grille pose
 * `data-hydrated="true"` seulement une fois React monté. Un clic avant ce signal part dans le vide.
 * `first()` : au Panthéon trié par rareté, chaque section a sa grille.
 */
export async function waitForHydratedGrid(page: Page): Promise<void> {
  await waitForStreamedPage(page);
  await expect(page.locator('main [role="list"][data-hydrated="true"]').first()).toBeVisible();
}

/**
 * Attend que React ait hydraté l'élément (ses props sont attachées au nœud DOM) : pour les salles sans
 * signal `data-hydrated` (Atelier, Profil). Un clic ou un envoi avant l'hydratation part dans le vide
 * (ou en GET natif pour un formulaire).
 */
export async function waitForReact(locator: Locator): Promise<void> {
  await expect
    .poll(() => locator.evaluate(el => Object.keys(el).some(key => key.startsWith('__reactProps'))))
    .toBe(true);
}
