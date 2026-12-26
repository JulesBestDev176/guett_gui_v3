import { expect, test, type APIRequestContext } from '@playwright/test';

/** Le site d'annonces, servi à part : `npx nx serve market`. */
const SITE = process.env['MARKET_URL'] ?? 'http://localhost:4400/marche';
const phone = () => `77${String(Date.now()).slice(-7)}`;
const withCodes = async (request: APIRequestContext) => ((await (await request.get(new URL('/api/v1/market/config', SITE).href)).json()) as { phoneCodes: boolean }).phoneCodes;

test('UC-29 : une personne publie sans compte, gratuitement au lancement', async ({ page, request }) => {
  test.skip(await withCodes(request), 'Un vrai code WhatsApp est demandé');
  await page.goto(`${SITE}/publier`);
  await page.getByRole('button', { name: 'Volaille' }).click();
  await page.getByLabel('Titre').fill('Pintades de 4 mois');
  await page.getByLabel(/^Prix en/).fill('7 000');
  await page.getByLabel('Ville ou quartier').fill('Rufisque');
  await expect(page.getByText('En ligne pendant 1 mois')).toBeVisible();
  await page.getByLabel('Numéro WhatsApp').fill(phone());
  // Le brouillon survit à une fermeture de la page.
  await page.reload();
  await expect(page.getByLabel('Titre')).toHaveValue('Pintades de 4 mois');
  await page.getByRole('checkbox').check();
  await page.getByRole('main').getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Encore un pas, et c’est en ligne.' })).toBeVisible();
  await expect(page.getByText('À payer')).toBeHidden();
  // Sans code reçu, le numéro n'est pas prouvé : la gestion reste fermée (R-PA-1).
  await page.getByRole('main').getByRole('link', { name: 'Mes annonces' }).click();
  await expect(page.getByRole('button', { name: 'Recevoir mon code' })).toBeVisible();
  // Numéro pas encore vérifié : personne ne la voit (R-PA-4).
  await page.goto(`${SITE}/annonces?q=pintades+de+4+mois`);
  await expect(page.getByRole('heading', { name: 'Rien pour le moment' })).toBeVisible();
});

test('UC-29 : si la publication échoue, le téléphone montre la raison et garde la saisie', async ({ page }) => {
  await page.route('**/api/v1/market/access/code', (route) => route.fulfill({ status: 403, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Ce numéro ne peut plus publier' }) }));
  await page.goto(`${SITE}/publier`);
  await page.getByRole('button', { name: 'Volaille' }).click();
  await page.getByLabel('Titre').fill('Pintades de 4 mois');
  await page.getByLabel(/^Prix en/).fill('7 000');
  await page.getByLabel('Ville ou quartier').fill('Rufisque');
  await page.getByLabel('Numéro WhatsApp').fill(phone());
  await page.getByRole('checkbox').check();
  const publish = page.getByRole('main').getByRole('button', { name: 'Publier', exact: true });
  // Deux essais de suite : la même raison doit revenir à l'écran, même si la personne est remontée.
  for (let i = 0; i < 2; i++) {
    await publish.click();
    const reason = page.getByRole('alert').filter({ hasText: 'Ce numéro ne peut plus publier' });
    await expect(reason).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(600);
    await expect(reason).toBeInViewport({ ratio: 1 });
    await expect(page.getByLabel('Titre')).toHaveValue('Pintades de 4 mois');
    await page.evaluate(() => window.scrollTo({ top: 0 }));
  }
});

test('UC-30 : le site tient dans l’écran d’un téléphone et n’est pas une application à installer', async ({ page }) => {
  for (const path of ['/', '/annonces', '/publier', '/mes-annonces', '/aide', '/conditions', '/connexion', '/mot-de-passe']) {
    await page.goto(SITE + path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  await expect(page.locator('link[rel=manifest]')).toHaveCount(0);
});

test('UC-30 R-PA-13 : le site se lit en arabe, de droite à gauche, et le choix reste', async ({ page }) => {
  await page.goto(SITE + '/');
  await page.getByRole('banner').getByRole('button', { name: 'العربية' }).click();
  await expect(page.getByRole('heading', { name: 'اشتر مباشرة من المربّي.' })).toBeVisible();
  for (const path of ['/annonces', '/publier', '/mes-annonces', '/aide']) {
    await page.goto(SITE + path);
    await expect(page.locator('h1')).toHaveText(/^[\u0600-\u06ff\s؟]+$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  await page.getByRole('contentinfo').getByRole('button', { name: 'Français' }).click();
  await expect(page.getByRole('heading', { name: 'On vous aide' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
