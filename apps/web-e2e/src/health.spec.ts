import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-22 Signaler un problème de santé', () => {
  test('un groupe de reproducteurs peut être choisi dans la liste des cibles', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/sante/episodes/nouveau');

    const target = page.getByLabel('Lot ou groupe concerné');
    const groupOption = target.locator('option').filter({ hasText: 'Rainbow · 1 coq(s), 4 poule(s)' });
    await expect(target.locator('optgroup[label="Lots de poussins"] option').first()).toBeAttached();
    await expect(groupOption).toHaveCount(1);
    const value = await groupOption.getAttribute('value');
    if (!value) throw new Error('La cible du groupe de reproducteurs est absente');
    await target.selectOption(value);
    await page.getByPlaceholder('Ex. : diarrhee, abattement...').fill('Diarrhée');
    await page.getByPlaceholder('Ex. : diarrhee, abattement...').press('Enter');
    await page.getByRole('button', { name: 'Signaler', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Reproducteurs Rainbow');
    await expect(page.getByText('Diarrhée')).toBeVisible();
  });

  test('un lien depuis une fiche de lot présélectionne ce lot', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    const lotId = await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { rearingLots?: Array<{ id: string }> };
      return db.rearingLots?.[0]?.id ?? '';
    });
    expect(lotId).not.toBe('');
    await page.goto(`/sante/episodes/nouveau?lot=${lotId}`);

    await expect(page.getByLabel('Lot ou groupe concerné')).toHaveValue(`LOT:${lotId}`);
  });
});
