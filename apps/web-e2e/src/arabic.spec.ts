import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('R-T-13 Application en arabe', () => {
  test('le bouton de langue passe l’application en arabe, de droite à gauche, et le choix reste', async ({ page }) => {
    await page.goto('/connexion');
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('أهلًا بعودتك');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await page.getByRole('button', { name: 'Français' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('saisir la ponte en arabe, puis demander le stock à l’assistant', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/compte');
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('حسابي');

    await page.goto('/oeufs/ponte');
    await page.getByRole('button', { name: '8', exact: true }).click();
    await page.getByRole('button', { name: /^حفظ 8 بيضات/ }).click();
    await expect(page.getByText(/حُفظت 8 بيضات/)).toBeVisible();
    await page.goto('/activite');
    await expect(page.getByText(/تسجيل بيض المجموعة/).first()).toBeVisible();

    await page.goto('/assistant');
    await page.getByRole('textbox').fill('كم بيضة في المخزون؟');
    await page.keyboard.press('Enter');
    await expect(page.getByText('البيض في المخزون')).toBeVisible();
  });
});
