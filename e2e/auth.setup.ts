import { test as setup, expect } from "@playwright/test";

const authFile = "e2e/.auth/user.json";

setup("authenticate", async ({ page }) => {
  const email = process.env.E2E_USER_EMAIL;
  const password = process.env.E2E_USER_PASSWORD;
  if (!email || !password)
    throw new Error("E2E_USER_EMAIL / E2E_USER_PASSWORD manquants");

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();

  await page.waitForURL("**/exposition");
  await expect(page.getByRole("heading", { name: "Exposition" })).toBeVisible();

  await page.context().storageState({ path: authFile });
});
