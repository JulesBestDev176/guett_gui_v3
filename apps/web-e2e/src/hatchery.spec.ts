import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-05 Charger une couveuse', () => {
  test('R-P-6 une ponte du jour fécondable apparaît dans les œufs à charger', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as {
        farm?: { timezone?: string };
        breeds?: Array<{ id: string }>;
        collections?: Array<{ id: string; breedId: string; date: string; fertility: string; collected: number; damaged: number }>;
        eggMovements?: unknown[];
      };
      const timezone = db.farm?.timezone ?? 'Africa/Dakar';
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const part = (type: string) => parts.find((value) => value.type === type)?.value ?? '';
      const today = `${part('year')}-${part('month')}-${part('day')}`;
      const breedId = db.breeds?.[1]?.id;
      const collection = db.collections?.find((row) =>
        row.breedId === breedId && row.date === today && row.fertility === 'FERTILE_EXPECTED' && row.collected > row.damaged,
      );
      if (!collection) throw new Error('Aucune collecte démo fécondable datée d’aujourd’hui');
      db.collections = [collection];
      db.eggMovements = [];
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/couveuses');
    await page.getByRole('link', { name: 'Charger', exact: true }).first().click();
    await page.getByRole('radio', { name: 'Rainbow' }).click();

    await expect(page.getByRole('button', { name: /^Charger [1-9]\d* œufs/ })).toBeEnabled();
    await expect(page.getByText('Pas d’œufs à couver pour cette race')).toHaveCount(0);
  });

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
