import { expect, test } from '@playwright/test';

test('l’inscription confirme le mot de passe, garde le champ indépendant et suit les profils pays', async ({ page }) => {
  const countriesResponse = page.waitForResponse((response) =>
    response.url().includes('/api/v1/countries') && response.request().method() === 'GET',
  );
  const registerBodies: unknown[] = [];
  await page.route('**/api/v1/auth/register', async (route) => {
    registerBodies.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accessToken: 'test-token' }) });
  });

  await page.goto('/inscription');
  const countries = await (await countriesResponse).json() as Array<{ countryCode: string }>;
  const country = page.getByLabel('Pays', { exact: true });
  await expect(country.locator('option')).toHaveCount(countries.length);

  const phone = page.getByLabel('Téléphone ou e-mail', { exact: true });
  await expect(phone).toHaveAttribute('placeholder', /^\+\d+/);
  await phone.fill('07 12 34 56 78');
  await country.selectOption('FR');
  await expect(phone).toHaveAttribute('placeholder', /^\+33/);
  await expect(phone).toHaveValue('07 12 34 56 78');

  const password = page.getByLabel('Mot de passe', { exact: true });
  const confirmation = page.getByLabel('Confirmer le mot de passe', { exact: true });
  await password.fill('MotDePasse123');
  const submit = page.getByRole('button', { name: 'Créer mon élevage' });
  await expect(submit).toBeDisabled();
  await confirmation.fill('MotDePasseDifferent');
  await confirmation.blur();
  await expect(page.getByText('Les deux mots de passe ne correspondent pas.')).toBeVisible();
  await page.locator('input[name="terms"]').check();
  await expect(submit).toBeDisabled();
  expect(registerBodies).toHaveLength(0);

  await expect(password).toHaveAttribute('type', 'password');
  await expect(confirmation).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(confirmation).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher la confirmation' }).click();
  await expect(confirmation).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(confirmation).toHaveAttribute('type', 'text');
});

test('l’acceptation d’invitation confirme le mot de passe sans l’envoyer deux fois', async ({ page }) => {
  const token = 'invitation-test-token-1234567890';
  let acceptBody: Record<string, unknown> | null = null;
  await page.route(`**/api/v1/invitations/${token}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ farmName: 'Ferme test', role: 'MANAGER', invitedBy: 'Awa' }) }),
  );
  await page.route('**/api/v1/invitations/accept', async (route) => {
    acceptBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ type: 'about:blank', title: 'UNAUTHENTICATED', status: 401, code: 'UNAUTHENTICATED', detail: 'Échec de test' }),
    });
  });

  await page.goto(`/invitation/${token}`);
  await page.getByLabel('Votre nom', { exact: true }).fill('Awa Ndiaye');
  await page.getByLabel('Téléphone ou e-mail', { exact: true }).fill('awa@example.com');
  const password = page.getByLabel('Mot de passe', { exact: true });
  const confirmation = page.getByLabel('Confirmer le mot de passe', { exact: true });
  await password.fill('MotDePasse123');
  await confirmation.fill('MotDePasseDifferent');
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(page.getByText('Les mots de passe ne correspondent pas.')).toBeVisible();
  expect(acceptBody).toBeNull();

  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(confirmation).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher la confirmation' }).click();
  await expect(confirmation).toHaveAttribute('type', 'text');

  await confirmation.fill('MotDePasse123');
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect.poll(() => acceptBody).not.toBeNull();
  expect(acceptBody).not.toHaveProperty('confirmPassword');
});

test('la réinitialisation ne divulgue pas le jeton et refuse le formulaire sans jeton', async ({ page }) => {
  let resetRequests = 0;
  await page.route('**/api/v1/auth/reset-password', async (route) => {
    resetRequests++;
    await route.fulfill({
      status: 410,
      contentType: 'application/json',
      body: JSON.stringify({ type: 'about:blank', title: 'PASSWORD_RESET_INVALID', status: 410, code: 'PASSWORD_RESET_INVALID', detail: 'Le lien a expiré ou a déjà été utilisé' }),
    });
  });

  await page.goto('/reinitialiser-mot-de-passe');
  await expect(page.getByText('Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien.')).toBeVisible();
  expect(resetRequests).toBe(0);

  const token = 'valid-reset-token-for-e2e-123456789';
  await page.goto(`/reinitialiser-mot-de-passe?token=${token}`);
  const password = page.getByLabel('Mot de passe', { exact: true });
  const confirmation = page.getByLabel('Confirmer le mot de passe', { exact: true });
  await password.fill('MotDePasse123');
  await confirmation.fill('MotDePasseDifferent');
  await page.getByRole('button', { name: 'Réinitialiser le mot de passe' }).click();
  await expect(page.getByText('Les mots de passe ne correspondent pas.')).toBeVisible();
  expect(resetRequests).toBe(0);

  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(confirmation).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher la confirmation' }).click();
  await expect(confirmation).toHaveAttribute('type', 'text');

  await confirmation.fill('MotDePasse123');
  await page.getByRole('button', { name: 'Réinitialiser le mot de passe' }).click();
  await expect(page.getByText('Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien.')).toBeVisible();
  expect(resetRequests).toBe(1);
  await expect(page.locator('body')).not.toContainText(token);
});

test('la récupération affiche explicitement une erreur réseau', async ({ page }) => {
  await page.route('**/api/v1/auth/forgot-password', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ type: 'about:blank', title: 'UNAVAILABLE', status: 503, code: 'INVALID_STATE', detail: 'Service indisponible' }),
    }),
  );

  await page.goto('/mot-de-passe-oublie');
  await page.getByLabel('Adresse e-mail', { exact: true }).fill('awa@example.com');
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByRole('alert')).toContainText('Service indisponible');
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
});
