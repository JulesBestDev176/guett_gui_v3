import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('Races et groupe de reproducteurs', () => {
  test('le code court d’une race est généré depuis son nom', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/parametres/races');
    await page.getByRole('button', { name: 'Nouvelle race' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Goliath');

    await expect(page.getByLabel('Code court')).toHaveCount(0);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('GOL2', { exact: true })).toBeVisible();
  });

  test('R-C-1 une nouvelle race a son groupe de reproducteurs, sans saisie de code', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/parametres/races');
    await page.getByRole('button', { name: 'Nouvelle race' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Sussex');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Race enregistrée')).toBeVisible();

    await page.goto('/reproducteurs');
    await expect(page.getByRole('link', { name: /Sussex.*0 coqs · 0 poules/ })).toBeVisible();
  });

  test('sans race, l’ajout de reproducteurs ne peut pas être validé', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { breeds?: unknown[]; breederPools?: unknown[] };
      db.breeds = [];
      db.breederPools = [];
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/reproducteurs');
    await expect(page.getByText('Aucun pool de reproducteurs. Ajoutez des animaux pour commencer.')).toBeVisible();

    await page.getByRole('button', { name: 'Ajouter des reproducteurs' }).click();
    const sheet = page.getByRole('dialog', { name: 'Ajouter des reproducteurs' });
    await expect(sheet.getByLabel('Race', { exact: true }).locator('option')).toHaveCount(0);
    await expect(sheet.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  });
});
