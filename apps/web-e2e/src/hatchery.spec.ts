import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-05 Charger une couveuse', () => {
  test('R-P-8 proposition des œufs les plus anciens d’abord, puis chargement', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/couveuses');
    await page.getByRole('link', { name: 'Charger', exact: true }).first().click();
    await expect(page.getByText('les plus anciens d’abord')).toBeVisible();
    const submit = page.getByRole('button', { name: /^Charger \d+ œufs/ });
    await submit.click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Chargement n°');
    await expect(page.getByText('Prévu').first()).toBeVisible();
  });
});
