import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';

/** Le site de la boutique, servi à part : `npx nx serve market`. */
const SITE = process.env['MARKET_URL'] ?? 'http://localhost:4400/marche';
const PASSWORD = 'MotDePasse123';
const phone = () => `77${String(Date.now()).slice(-7)}`;

async function sellerPage(browser: Browser, name: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${SITE}/ouvrir`);
  await page.getByLabel('Prénom et nom').fill('Khady Ba');
  await page.getByLabel(/^Téléphone/).fill(phone());
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByLabel('Nom de la boutique').fill(name);
  await page.getByLabel('Ville ou commune').fill('Rufisque');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Ouvrir ma boutique' }).click();
  await expect(page.getByRole('heading', { name: 'Bonjour Khady' })).toBeVisible();
  return page;
}

const withCodes = async (request: APIRequestContext) => ((await (await request.get(new URL('/api/v1/market/config', SITE).href)).json()) as { phoneCodes: boolean }).phoneCodes;

test('UC-29, UC-30 : un éleveur ouvre sa boutique, un visiteur commande sans compte, la commande est livrée puis notée', async ({ browser, page, request }) => {
  test.skip(await withCodes(request), 'Un vrai code WhatsApp est demandé');
  const shop = `Ferme ${Date.now()}`;
  const seller = await sellerPage(browser, shop);
  await seller.goto(`${SITE}/vendeur/annonces/nouvelle`);
  await seller.getByLabel('Nom', { exact: true }).fill(`Pintade ${shop}`);
  await seller.getByLabel(/^Prix en/).fill('7 000');
  await seller.getByLabel('Combien en avez-vous ?').fill('3');
  await seller.getByRole('button', { name: 'Mettre en vente' }).click();
  await expect(seller.getByRole('heading', { name: `Pintade ${shop}` })).toBeVisible();

  const buyer = phone();
  await page.goto(`${SITE}/annonces?q=${encodeURIComponent(shop)}`);
  await page.getByRole('button', { name: `Ajouter au panier : Pintade ${shop}` }).click();
  await page.getByRole('link', { name: 'Voir le panier' }).click();
  await page.getByRole('link', { name: 'Commander', exact: true }).click();
  await page.getByLabel('Votre nom').fill('Rama Sow');
  await page.getByLabel('Téléphone').fill(buyer);
  await page.getByRole('button', { name: 'Envoyer ma commande' }).click();
  await expect(page.getByRole('heading', { name: 'C’est envoyé.' })).toBeVisible();

  await seller.goto(`${SITE}/vendeur/commandes`);
  for (const step of ['Confirmer', 'C’est prêt', 'Retirée et payée']) await seller.getByRole('button', { name: step, exact: true }).click();
  await expect(seller.getByRole('button', { name: 'Retirée et payée' })).toHaveCount(0);

  await page.locator('a.card').first().click();
  await page.getByRole('button', { name: '5 sur 5' }).click();
  await page.getByRole('button', { name: 'Envoyer mon avis' }).click();
  await expect(page.getByText('Merci, votre avis est publié.')).toBeVisible();

  await seller.goto(`${SITE}/vendeur/annonces`);
  await expect(seller.getByText('2 en stock')).toBeVisible();
  await seller.context().close();
});

test('la boutique tient dans l’écran d’un téléphone et n’est pas une application à installer', async ({ page }) => {
  for (const path of ['/', '/annonces', '/eleveurs', '/vendre', '/aide', '/connexion', '/inscription', '/panier', '/suivi']) {
    await page.goto(SITE + path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
  await expect(page.locator('link[rel=manifest]')).toHaveCount(0);
});
