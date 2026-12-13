import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-03 Saisir la ponte', () => {
  test('R-P-1 la ponte saisie est enregistrée et passe au groupe suivant', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · groupe/)).toBeVisible();
  });

  test('R-P-10 un groupe sans coq est signalé : œufs non fécondés', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');
    await page.getByRole('radio', { name: /sans coq/ }).click();
    await expect(page.getByText(/Pas de coq dans ce groupe/)).toBeVisible();
  });
});
