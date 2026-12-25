import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('Rôles', () => {
  test('un lecteur (VIEWER) voit tout mais ne peut pas saisir', async ({ page }) => {
    await loginAs(page, 'Khady · lecture');
    await page.goto('/oeufs/ponte');
    await expect(page).toHaveURL(/\/interdit/);
  });

  test('R-T-10 qui a fait quoi : l’activité affiche les auteurs', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/activite');
    await expect(page.getByRole('heading', { name: 'Qui a fait quoi' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: /^(Moussa|Awa|Ibrahima) / }).first()).toBeVisible();
  });
});
