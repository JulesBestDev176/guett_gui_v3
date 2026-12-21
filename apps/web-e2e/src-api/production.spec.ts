import { expect, test } from '@playwright/test';

/** Un élevage neuf, de l'inscription à la ponte, sur la vraie API (données persistées en base). */
test.describe.serial('Intégration : élevage neuf sur l’API', () => {
  const email = `e2e-${Date.now()}@test.sn`;

  test('UC-01 inscription → paramètres → accueil', async ({ page }) => {
    await page.goto('/inscription');
    await page.getByLabel('Nom de l’élevage').fill('Ferme E2E');
    await page.getByLabel('Votre nom').fill('Awa Test');
    await page.getByLabel('Pays').selectOption('SN');
    await page.getByLabel('Téléphone ou e-mail').fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('motdepasse1');
    await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill('motdepasse1');
    await page.locator('input[name="terms"]').check();
    await page.getByRole('button', { name: 'Créer mon élevage' }).click();
    // Un élevage neuf s'ouvre sur ses paramètres (races, couveuses à déclarer).
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Paramètres');
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/(Bonjour|Bon après-midi|Bonsoir), Awa/);
  });

  test('la session survit au rechargement (refresh en cookie httpOnly)', async ({ page }) => {
    await login(page, email);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/(Bonjour|Bon après-midi|Bonsoir), Awa/);
  });

  test('race → groupe → animaux → ponte', async ({ page }) => {
    await login(page, email);
    await page.goto('/parametres/races');
    await page.getByRole('button', { name: 'Nouvelle race' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Race E2E');
    await expect(page.getByLabel('Code court')).toHaveCount(0);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Race enregistrée')).toBeVisible();
    await expect(page.getByText('RAC', { exact: true })).toBeVisible();

    await page.goto('/reproducteurs');
    await page.getByRole('button', { name: 'Nouveau groupe' }).click();
    await expect(page.getByLabel('Code')).toHaveCount(0);
    await page.getByLabel('Nom').fill('Groupe A');
    await page.getByRole('button', { name: 'Créer' }).click();
    await expect(page.getByText('Groupe créé')).toBeVisible();
    await expect(page.getByRole('link', { name: /G1.*Groupe A/ })).toBeVisible();

    for (const sex of ['Coq', 'Poule']) {
      await page.goto('/animaux/nouveau');
      await page.getByRole('radio', { name: sex }).click();
      await page.getByRole('radio', { name: 'Déjà là' }).click();
      await page.getByLabel('Groupe').selectOption({ label: 'Groupe A' });
      await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await expect(page.getByText(/ajouté$/)).toBeVisible();
    }

    await page.goto('/oeufs/ponte');
    await page.getByRole('button', { name: /^Enregistrer \d+/ }).click();
    await expect(page.getByText(/œufs enregistrés · groupe/)).toBeVisible();
    await page.goto('/oeufs');
    await expect(page.getByRole('main')).toContainText('Race E2E');
  });
});

async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/connexion');
  await page.getByLabel('Téléphone ou e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill('motdepasse1');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Bonjour|Bon après-midi|Bonsoir/);
}
