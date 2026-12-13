import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-01 Connexion et Aujourd’hui', () => {
  test('connexion de démonstration → accueil avec indicateurs, urgences et tâches', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await expect(page.getByRole('main').getByText('Œufs', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('main').getByText('Places libres')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'À faire aujourd’hui' })).toBeVisible();
  });

  test('route inconnue → page introuvable', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/nexiste-pas');
    await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
  });
});
