import { expect, test, type Page } from '@playwright/test';

async function enterCode(page: Page, code: string) {
  await page.goto('/');
  await page.locator('input[maxlength="1"]').first().waitFor();
  await page.keyboard.type(code, { delay: 50 });
}

async function adminCreatesGame(admin: Page, code: string) {
  await enterCode(admin, 'ADMIN');
  await admin.getByLabel(/nom d'explorateur/i).fill('admin2026');
  await admin.getByPlaceholder('••••••••').fill('admin2026');
  await admin.getByRole('button', { name: /partir à l'aventure/i }).click();
  await admin.getByPlaceholder('Ex: 2026NY').fill(code);
  await admin.getByRole('button', { name: /créer la partie/i }).click();
  await expect(admin.getByRole('button', { name: /lancer la partie/i })).toBeVisible();
}

async function playerJoins(player: Page, code: string, username: string) {
  await enterCode(player, code);
  await player.getByLabel(/nom d'explorateur/i).fill(username);
  await player.getByRole('button', { name: /partir à l'aventure/i }).click();
  await expect(player.getByText(username).first()).toBeVisible();
}

test('admin crée une partie, un joueur la rejoint, la synchro suit le lancement et la fin de partie', async ({ browser }) => {
  const adminCtx = await browser.newContext();
  const playerCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const player = await playerCtx.newPage();

  // Admin : code ADMIN → identifiants → création d'une partie
  await enterCode(admin, 'ADMIN');
  await admin.getByLabel(/nom d'explorateur/i).fill('admin2026');
  await admin.getByPlaceholder('••••••••').fill('admin2026');
  await admin.getByRole('button', { name: /partir à l'aventure/i }).click();
  await admin.getByPlaceholder('Ex: 2026NY').fill('E2E001');
  await admin.getByRole('button', { name: /créer la partie/i }).click();
  await expect(admin.getByRole('button', { name: /lancer la partie/i })).toBeVisible();

  // Joueur : code de la partie → pseudo → salle d'attente
  await enterCode(player, 'E2E001');
  await player.getByLabel(/nom d'explorateur/i).fill('Alice');
  await player.getByRole('button', { name: /partir à l'aventure/i }).click();
  await expect(player.getByText('Alice').first()).toBeVisible();

  // L'admin voit le joueur arriver sans recharger (polling)
  await expect(admin.getByText('Alice').first()).toBeVisible({ timeout: 10_000 });

  // Lancement : le joueur passe automatiquement sur la première énigme
  await admin.getByRole('button', { name: /lancer la partie/i }).click();
  await expect(player.getByText("L'Éveil")).toBeVisible({ timeout: 10_000 });

  // Fin de partie confirmée : l'état serveur est remis à zéro
  await admin.getByRole('button', { name: 'Terminer la partie' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: /terminer définitivement/i }).click();
  await expect(admin.getByRole('button', { name: /créer la partie/i })).toBeVisible({ timeout: 10_000 });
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

  // Terminer : boîte de confirmation explicite (Annuler a le focus par défaut)
  await admin.getByRole('button', { name: 'Terminer la partie' }).click();
  const dialog = admin.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await dialog.getByRole('button', { name: /terminer définitivement/i }).click();

  // Admin : retour direct à l'écran de création, sans passer par « Reset Partie »
  await expect(admin.getByRole('button', { name: /créer la partie/i })).toBeVisible({ timeout: 10_000 });

  // Joueur : quitte l'énigme pour l'écran « partie terminée », puis retour à l'accueil
  await expect(player.getByText(/partie terminée/i)).toBeVisible({ timeout: 10_000 });
  await player.getByRole('button', { name: /retour à l'accueil/i }).click();
  await expect(player.locator('input[maxlength="1"]').first()).toBeVisible();

  await adminCtx.close();
  await playerCtx.close();
});

test('joueur mobile : roues au clavier et au toucher, retour d’échec lisible, pas de débordement horizontal', async ({ browser }) => {
  const adminCtx = await browser.newContext();
  const playerCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const admin = await adminCtx.newPage();
  const player = await playerCtx.newPage();

  await adminCreatesGame(admin, 'E2E003');
  await playerJoins(player, 'E2E003', 'Carla');
  await expect(admin.getByText('Carla').first()).toBeVisible({ timeout: 10_000 });
  await admin.getByRole('button', { name: /lancer la partie/i }).click();
  await expect(player.getByText("L'Éveil")).toBeVisible({ timeout: 10_000 });

  const wheels = player.getByRole('spinbutton');
  await expect(wheels).toHaveCount(6);

  // Aucun élément ne dépasse la largeur de l'écran
  const overflow = await player.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Les flèches tactiles font au moins 44 px de haut
  const step = player.getByRole('button', { name: 'Roue 1 sur 6 : lettre suivante' });
  const box = await step.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);

  // Toucher : une flèche fait avancer la première roue
  await step.tap();
  await expect(wheels.first()).toHaveAttribute('aria-valuetext', 'B');

  // Mauvais mot : message explicite
  await player.getByRole('button', { name: 'Valider' }).tap();
  await expect(player.getByText(/n'ouvre pas le cryptex/)).toBeVisible();

  // Clavier : saisie directe des lettres puis Entrée
  await wheels.first().focus();
  await player.keyboard.type('AURORE');
  await player.keyboard.press('Enter');
  await expect(player.getByText('Épreuve réussie !')).toBeVisible();
  await expect(player.getByText('Le Mystère')).toBeVisible({ timeout: 10_000 });

  await adminCtx.close();
  await playerCtx.close();
});
