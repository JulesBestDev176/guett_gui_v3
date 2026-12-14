import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('Codes générés des races et groupes', () => {
  test('le code court d’une race est généré depuis son nom', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/parametres/races');
    await page.getByRole('button', { name: 'Nouvelle race' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Goliath');

    await expect(page.getByLabel('Code court')).toHaveCount(0);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('GOL2', { exact: true })).toBeVisible();
  });

  test('le code du groupe est généré sans saisie manuelle', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/reproducteurs');
    await page.getByRole('button', { name: 'Nouveau groupe' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Groupe automatique');

    await expect(page.getByLabel('Code')).toHaveCount(0);
    await page.getByRole('button', { name: 'Créer' }).click();
    await expect(page.getByText('Groupe créé')).toBeVisible();
    await expect(page.getByRole('link', { name: /G1.*Groupe automatique/ })).toBeVisible();
  });

  test('sans race, le formulaire de groupe guide vers sa création', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { breeds?: unknown[]; groups?: unknown[] };
      db.breeds = [];
      db.groups = [];
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/reproducteurs');
    await page.getByRole('button', { name: 'Nouveau groupe' }).click();

    await expect(page.getByText('Créez d’abord une race pour pouvoir ajouter un groupe.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Créer une race' })).toHaveAttribute('href', '/parametres/races');
    await expect(page.getByRole('button', { name: 'Créer' })).toBeDisabled();
  });
});
