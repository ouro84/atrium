// e2e/reduced-motion.spec.ts
// Garde de #154 : sous `prefers-reduced-motion: reduce`, aucune animation ni
// transition ne tourne sur les salles ni sur l'Entrée (jour et nuit). Sans seed ni
// écriture en base : la session vient du storageState du projet Playwright, le
// thème d'un cookie posé dans le contexte du test. Une animation « en cours »
// = `document.getAnimations()` avec `playState === 'running'` (CSS animations,
// transitions et Web Animations ; une animation figée par le CSS est `paused`
// ou `finished`, donc ne compte pas).
import { test, expect, type Page } from '@playwright/test';

const THEME_COOKIE = 'atrium-theme';
const SETTLE_MS = 1500;

type Running = { name: string; target: string };

async function runningAnimations(page: Page): Promise<Running[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter(a => a.playState === 'running')
      .map(a => {
        const el = (a.effect as KeyframeEffect | null)?.target as Element | null;
        const target = el
          ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${
              typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/)[0] : ''
            }`
          : '?';
        return { name: (a as CSSAnimation).animationName || a.constructor.name, target };
      }),
  );
}

async function settled(page: Page, path: string, reducedMotion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion });
  await page.goto(path);
  // La page attendue est bien rendue (ni redirection vers /login, ni page d'erreur :
  // une page vide n'a aucune animation et ferait passer le test à vide).
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('h1').first()).toBeVisible();
  // Laisse finir les transitions d'entrée (fondus de chargement, focus initial).
  await page.waitForTimeout(SETTLE_MS);
  return runningAnimations(page);
}

async function expectNoMotion(page: Page, path: string) {
  expect(await settled(page, path, 'reduce'), `animations en cours sur ${path}`).toEqual([]);
}

// Téléphone : c'est là que l'air des salles est le plus présent (Exposition, Réserve).
test.use({ viewport: { width: 390, height: 844 } });

const SALLES = ['/exposition', '/reserve', '/pantheon'] as const;
const THEMES = ['light', 'dark'] as const;

test.describe('mouvement réduit : aucune animation en cours', () => {
  for (const theme of THEMES) {
    for (const path of SALLES) {
      test(`${path}, thème ${theme}`, async ({ page, context, baseURL }) => {
        await context.addCookies([{ name: THEME_COOKIE, value: theme, url: baseURL! }]);
        await expectNoMotion(page, path);
      });
    }
  }
});

test.describe('témoin de la sonde', () => {
  // Sans ce témoin, un compte vide ou un viewport sans air feraient passer les
  // tests ci-dessus sans rien vérifier : la nuit, l'Exposition pose lampe et
  // poussière sur téléphone, la sonde doit les voir quand le mouvement n'est pas réduit.
  test('/exposition de nuit sans préférence : la sonde voit des animations', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: THEME_COOKIE, value: 'dark', url: baseURL! }]);
    expect((await settled(page, '/exposition', 'no-preference')).length).toBeGreaterThan(0);
  });
});

test.describe('mouvement réduit : Entrée sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const theme of THEMES) {
    test(`/login, thème ${theme}`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: THEME_COOKIE, value: theme, url: baseURL! }]);
      await expectNoMotion(page, '/login');
    });
  }
});
