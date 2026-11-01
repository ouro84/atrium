// e2e/helpers/exposition.ts
// Aides communes aux specs de l'Exposition (#190).
import { expect, type Locator, type Page } from '@playwright/test';
import { waitForHydratedGrid } from './page';

/**
 * Attend l'hydratation de la salle : la grille pose `data-hydrated="true"` seulement une fois React
 * monté. Un clic avant ce signal part dans le vide (le HTML serveur n'a aucun gestionnaire). Attend
 * d'abord la révélation du contenu streamé (`waitForStreamedPage`, #155).
 */
export async function waitForHydratedExposition(page: Page): Promise<void> {
  await waitForHydratedGrid(page);
}

/**
 * Ouvre le tiroir « Prochaines quêtes » (téléphone) : `aria-expanded` n'apparaît qu'après hydratation,
 * puis passe à `true` à l'ouverture. Renvoie le dialogue.
 */
export async function openNextQuestsSheet(page: Page): Promise<Locator> {
  const opener = page.getByRole('button', { name: 'Prochaines quêtes' });
  await expect(opener).toHaveAttribute('aria-expanded', 'false');
  await opener.click();
  await expect(opener).toHaveAttribute('aria-expanded', 'true');
  return page.getByRole('dialog', { name: 'Prochaines quêtes' });
}
