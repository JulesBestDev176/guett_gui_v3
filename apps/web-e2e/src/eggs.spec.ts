import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-03 Saisir la ponte', () => {
  test('R-P-1 la ponte saisie est enregistrée pour le groupe de la race', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · (Goliath|Rainbow)/)).toBeVisible();
  });

  test('sans reproducteurs, la saisie explique pourquoi elle ne peut pas être enregistrée', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { breeds?: unknown[]; breederPools?: unknown[] };
      db.breeds = [];
      db.breederPools = [];
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/oeufs/ponte');

    await expect(page.getByText('Créez un groupe de reproductrices pour saisir la ponte.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voir les reproductrices' })).toHaveAttribute('href', '/reproducteurs');
    await expect(page.getByRole('button', { name: /^Enregistrer/ })).toHaveCount(0);
  });

  test('la date passée choisie est enregistrée pour la collecte', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');

    await page.getByRole('radio', { name: 'Autre date' }).click();
    const dateField = page.getByLabel('Choisir une date');
    const maxDate = await dateField.getAttribute('max');
    expect(maxDate).not.toBeNull();
    const pastDate = new Date(`${maxDate}T00:00:00.000Z`);
    pastDate.setUTCFullYear(pastDate.getUTCFullYear() - 1);
    const selectedDate = pastDate.toISOString().slice(0, 10);
    await dateField.fill(selectedDate);
    await expect(dateField).toHaveValue(selectedDate);
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · (Goliath|Rainbow)/)).toBeVisible();

    const savedDates = await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { collections?: Array<{ date: string }> };
      return db.collections?.map((collection) => collection.date) ?? [];
    });
    expect(savedDates).toContain(selectedDate);
  });

  test('R-P-10 un groupe sans coq est signalé : œufs non fécondés', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as {
        breeds?: Array<{ id: string; name: string }>; breederPools?: Array<{ breedId: string; maleCount: number }>;
      };
      const rainbow = db.breeds?.find((b) => b.name === 'Rainbow');
      for (const pool of db.breederPools ?? []) if (pool.breedId === rainbow?.id) pool.maleCount = 0;
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/oeufs/ponte');
    await page.getByRole('radio', { name: /^Rainbow/ }).click();
    await expect(page.getByText(/Pas de coq dans ce groupe/)).toBeVisible();
  });
});
