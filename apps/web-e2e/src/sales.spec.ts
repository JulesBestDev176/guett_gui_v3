import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-10 Vente', () => {
  test('les disponibilités séparent le certain du prévu (kind forecast)', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/ventes/disponibilites');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Prévu|prévu/).first()).toBeVisible();
  });

  test('R-V-3 une commande sur une éclosion à venir ne pèse pas sur le stock du jour', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/ventes/disponibilites');
    const reserved = page.getByRole('main').locator('.row', { hasText: 'Réservés' });
    await expect(reserved).toContainText('− 0');
  });
});
