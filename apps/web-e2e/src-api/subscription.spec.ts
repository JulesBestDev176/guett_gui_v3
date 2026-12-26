import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('UC-28 un nouvel élevage voit son essai gratuit et sa place sur la page Abonnement', async ({ page }) => {
  await page.goto('/connexion');
  const identifier = `abonnement-${randomUUID()}@test.sn`;
  const password = randomUUID();
  const countries = await (await page.request.get('/api/v1/countries')).json() as Array<{ countryCode: string }>;
  const created = await page.request.post('/api/v1/auth/register', {
    headers: { 'Idempotency-Key': randomUUID() },
    data: { farmName: 'Ferme abonnement', fullName: 'Awa Essai', identifier, password, countryCode: countries[0]!.countryCode, acceptTerms: true },
  });
  expect(created.status()).toBe(201);
  await page.getByLabel('Téléphone ou e-mail', { exact: true }).fill(identifier);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');
  await page.goto('/parametres/abonnement');
  await expect(page.getByText('Essai gratuit')).toBeVisible();
  await expect(page.getByText(/^Jusqu’au /)).toBeVisible();
});
