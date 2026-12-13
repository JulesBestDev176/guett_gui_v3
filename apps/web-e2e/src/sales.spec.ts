import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-10 Vente', () => {
  test('les disponibilités séparent le certain du prévu (kind forecast)', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/ventes/disponibilites');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Prévu|prévu/).first()).toBeVisible();
  });
});
