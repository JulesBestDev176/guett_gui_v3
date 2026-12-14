import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-03 Saisir la ponte', () => {
  test('R-P-1 la ponte saisie est enregistrée et passe au groupe suivant', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · groupe/)).toBeVisible();
  });

  test('sans groupe, la saisie explique pourquoi elle ne peut pas être enregistrée', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { groups?: unknown[] };
      db.groups = [];
      localStorage.setItem('gg.demo.db', JSON.stringify(db));
    });
    await page.reload();
    await page.goto('/oeufs/ponte');

    await expect(page.getByText('Aucun groupe disponible pour saisir une ponte.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Créer un groupe' })).toHaveAttribute('href', '/reproducteurs');
    await expect(page.getByRole('button', { name: /^Enregistrer/ })).toBeDisabled();
  });

  test('la date passée choisie est enregistrée pour la collecte', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');

    const dateField = page.getByLabel('Date de collecte');
    const maxDate = await dateField.getAttribute('max');
    expect(maxDate).not.toBeNull();
    await expect(dateField).toHaveValue(maxDate ?? '');
    const pastDate = new Date(`${maxDate}T00:00:00.000Z`);
    pastDate.setUTCFullYear(pastDate.getUTCFullYear() - 1);
    const selectedDate = pastDate.toISOString().slice(0, 10);
    await dateField.fill(selectedDate);
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · groupe/)).toBeVisible();

    const savedDates = await page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { collections?: Array<{ date: string }> };
      return db.collections?.map((collection) => collection.date) ?? [];
    });
    expect(savedDates).toContain(selectedDate);
  });

  test('R-P-10 un groupe sans coq est signalé : œufs non fécondés', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/oeufs/ponte');
    await page.getByRole('radio', { name: /sans coq/ }).click();
    await expect(page.getByText(/Pas de coq dans ce groupe/)).toBeVisible();
  });
});
