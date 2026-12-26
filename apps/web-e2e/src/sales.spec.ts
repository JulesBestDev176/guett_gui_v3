import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-10 Vente', () => {
  test('les disponibilités séparent le certain du prévu (kind forecast)', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/ventes/disponibilites');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: /Goliath/ }).first().click();
    await expect(page.getByRole('dialog').locator('.row', { hasText: 'Prévus' })).toContainText('≈');
  });

  test('R-V-3 une commande sur une éclosion à venir ne pèse pas sur le stock du jour', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/ventes/disponibilites');
    await page.getByRole('main').getByRole('button', { name: /1 jour, Goliath/ }).click();
    const reserved = page.getByRole('dialog').locator('.row', { hasText: 'Réservés' });
    await expect(reserved).toContainText('− 0');
  });
});
