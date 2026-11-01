// e2e/helpers/reserve.ts
// Aides communes aux specs qui passent par la Réserve (#191, #192). Depuis #192 la Réserve n'a plus de
// bouton d'action : « Consulter {nom} » (bouton étiré de la pochette) ouvre la fiche en lecture seule, où
// vivent « Exposer » et le menu « Actions de la carte ». Les noms accessibles sont définis UNE fois ici.
import { expect, type Locator, type Page } from '@playwright/test';
import { waitForStreamedPage } from './page';

/** Noms accessibles de la fiche (contrat de la PR 0c, `INSPECTOR_MESSAGES` de lib/inspector-rules.ts). */
export const INSPECTOR_NAMES = {
  open: (name: string) => `Consulter ${name}`,
  dialog: (name: string) => `Inspecteur : ${name}`,
  expose: (name: string) => `Exposer ${name}`,
  exposeFull: (name: string) => `Exposer ${name} · complet`,
  menu: 'Actions de la carte',
  deleteEntry: 'Supprimer…',
  deleteConfirm: 'Supprimer définitivement',
} as const;

/** Réponse 200 d'une Server Action postée vers `path` (la page qui l'invoque). */
function serverAction(page: Page, path: string) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes(path) && resp.status() === 200,
  );
}

/**
 * Attend l'hydratation de la salle : le conteneur des chemises pose `data-hydrated="true"` seulement une fois
 * React monté. Un clic avant ce signal part dans le vide (le HTML serveur n'a aucun gestionnaire). Attend
 * d'abord la révélation du contenu streamé (`waitForStreamedPage`, #155).
 */
export async function waitForHydratedReserve(page: Page): Promise<void> {
  await waitForStreamedPage(page);
  await expect(page.locator('main [data-reserve-body][data-hydrated="true"]')).toBeVisible();
}

/** Ouvre la fiche d'une carte de la Réserve (clic sur « Consulter {nom} ») et renvoie le dialogue. */
export async function openReserveCard(page: Page, name: string): Promise<Locator> {
  await waitForHydratedReserve(page);
  await page.getByRole('button', { name: INSPECTOR_NAMES.open(name) }).click();
  const inspector = page.getByRole('dialog', { name: INSPECTOR_NAMES.dialog(name) });
  await expect(inspector).toBeVisible();
  return inspector;
}

/** Expose une carte depuis sa fiche ; la fiche se démonte avec la carte, qui quitte la Réserve. */
export async function exposeFromReserve(page: Page, name: string): Promise<void> {
  const inspector = await openReserveCard(page, name);
  await Promise.all([
    serverAction(page, '/reserve'),
    inspector.getByRole('button', { name: INSPECTOR_NAMES.expose(name) }).click(),
  ]);
  await expect(page.getByRole('dialog', { name: INSPECTOR_NAMES.dialog(name) })).toHaveCount(0);
}

/** Supprime une carte depuis le menu « Actions de la carte » de sa fiche, après confirmation. */
export async function deleteFromReserve(page: Page, name: string): Promise<void> {
  const inspector = await openReserveCard(page, name);
  await inspector.getByRole('button', { name: INSPECTOR_NAMES.menu }).click();
  await page.getByRole('menuitem', { name: INSPECTOR_NAMES.deleteEntry }).click();
  await Promise.all([
    serverAction(page, '/reserve'),
    page.getByRole('alertdialog').getByRole('button', { name: INSPECTOR_NAMES.deleteConfirm }).click(),
  ]);
  await expect(page.getByRole('dialog', { name: INSPECTOR_NAMES.dialog(name) })).toHaveCount(0);
}
