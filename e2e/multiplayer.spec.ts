import { expect, test, type Page } from '@playwright/test';

async function enterCode(page: Page, code: string) {
  await page.goto('/');
  await page.locator('input[maxlength="1"]').first().waitFor();
  await page.keyboard.type(code, { delay: 50 });
}

async function adminCreatesGame(admin: Page, code: string) {
  await enterCode(admin, 'ADMIN');
  await admin.getByPlaceholder(/Dr\. Jones/).fill('admin2026');
  await admin.getByPlaceholder('••••••••').fill('admin2026');
  await admin.getByRole('button', { name: /partir à l'aventure/i }).click();
  await admin.getByPlaceholder('Ex: 2026NY').fill(code);
  await admin.getByRole('button', { name: /créer la partie/i }).click();
  await expect(admin.getByRole('button', { name: /lancer la partie/i })).toBeVisible();
}

async function playerJoins(player: Page, code: string, username: string) {
  await enterCode(player, code);
  await player.getByPlaceholder(/Dr\. Jones/).fill(username);
  await player.getByRole('button', { name: /partir à l'aventure/i }).click();
  await expect(player.getByText(username).first()).toBeVisible();
}

test('admin crée une partie, un joueur la rejoint, la synchro suit le lancement et le reset', async ({ browser }) => {
  const adminCtx = await browser.newContext();
  const playerCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const player = await playerCtx.newPage();

  // Admin : code ADMIN → identifiants → création d'une partie
  await enterCode(admin, 'ADMIN');
  await admin.getByPlaceholder(/Dr\. Jones/).fill('admin2026');
  await admin.getByPlaceholder('••••••••').fill('admin2026');
  await admin.getByRole('button', { name: /partir à l'aventure/i }).click();
  await admin.getByPlaceholder('Ex: 2026NY').fill('E2E001');
  await admin.getByRole('button', { name: /créer la partie/i }).click();
  await expect(admin.getByRole('button', { name: /lancer la partie/i })).toBeVisible();

  // Joueur : code de la partie → pseudo → salle d'attente
  await enterCode(player, 'E2E001');
  await player.getByPlaceholder(/Dr\. Jones/).fill('Alice');
  await player.getByRole('button', { name: /partir à l'aventure/i }).click();
  await expect(player.getByText('Alice').first()).toBeVisible();

  // L'admin voit le joueur arriver sans recharger (polling)
  await expect(admin.getByText('Alice').first()).toBeVisible({ timeout: 10_000 });

  // Lancement : le joueur passe automatiquement sur la première énigme
  await admin.getByRole('button', { name: /lancer la partie/i }).click();
  await expect(player.getByText("L'Éveil")).toBeVisible({ timeout: 10_000 });

  // Reset total : retour du joueur à l'écran de code au prochain passage en salle d'attente
  const reset = admin.getByRole('button', { name: /reset/i }).first();
  await reset.click();
  await admin.getByRole('button', { name: /confirmer reset total/i }).click();
  const state = await (await admin.request.get('/api/game')).json();
  expect(state).toMatchObject({ playerCount: 0, accessCode: null, isStarted: false });

  await adminCtx.close();
  await playerCtx.close();
});

test("« Terminer » ramène l'admin à la création et affiche « partie terminée » au joueur", async ({ browser }) => {
  const adminCtx = await browser.newContext();
  const playerCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const player = await playerCtx.newPage();

  await adminCreatesGame(admin, 'E2E002');
  await playerJoins(player, 'E2E002', 'Bob');
  await expect(admin.getByText('Bob').first()).toBeVisible({ timeout: 10_000 });

  await admin.getByRole('button', { name: /lancer la partie/i }).click();
  await expect(player.getByText("L'Éveil")).toBeVisible({ timeout: 10_000 });

  // Terminer (double clic de confirmation)
  await admin.getByRole('button', { name: /^terminer$/i }).click();
  await admin.getByRole('button', { name: /confirmer \?/i }).click();

  // Admin : retour direct à l'écran de création, sans passer par « Reset Partie »
  await expect(admin.getByRole('button', { name: /créer la partie/i })).toBeVisible({ timeout: 10_000 });

  // Joueur : quitte l'énigme pour l'écran « partie terminée », puis retour à l'accueil
  await expect(player.getByText(/partie terminée/i)).toBeVisible({ timeout: 10_000 });
  await player.getByRole('button', { name: /retour à l'accueil/i }).click();
  await expect(player.locator('input[maxlength="1"]').first()).toBeVisible();

  await adminCtx.close();
  await playerCtx.close();
});
