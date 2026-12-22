import { expect, test, type Page } from '@playwright/test';
import { seedFarm, type Seeded } from './seed';

/** UC-10/11 sur l'API : élevage en production, fiches détaillées, puis vente rapide et commande. */
test.describe.serial('Intégration : élevage en production', () => {
  let s: Seeded;
  test.beforeAll(async () => { s = await seedFarm(); });

  const watch = (page: Page) => {
    const problems: string[] = [];
    page.on('response', (r) => { if (r.url().includes('/api/v1/') && r.status() >= 400 && !r.url().includes('/auth/refresh')) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`console: ${m.text().slice(0, 200)}`); });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));
    return problems;
  };
  const login = async (page: Page) => {
    await page.goto('/connexion');
    await page.getByLabel('Téléphone ou e-mail').fill(s.email);
    await page.getByLabel('Mot de passe', { exact: true }).fill(s.password);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Bonjour|Bon après-midi|Bonsoir/);
  };

  test('fiches et listes avec données : aucune erreur', async ({ page }) => {
    const problems = watch(page);
    await login(page);
    const routes = ['/', '/alertes', '/activite', '/oeufs', '/couveuses', `/couveuses/${s.incubatorId}`, `/chargements/${s.batchId}`,
      '/lots', `/lots/${s.lotId}`, '/reproducteurs', `/reproducteurs/${s.poolId}`,
      '/ventes', '/ventes/disponibilites', '/ventes/prix', '/clients', `/clients/${s.customerId}`, '/argent', '/bilans', '/sante'];
    for (const r of routes) {
      const before = problems.length;
      await page.goto(r);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      if (problems.length > before) problems.splice(before, 0, `— sur ${r} :`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });

  // L'écran « Vente rapide » (/ventes/rapide) a été retiré du front ; à réactiver s'il revient (F-13-6, T3.8).
  test.fixme('UC-11 vente rapide d’œufs de table → encaissée dans Argent', async ({ page }) => {
    const problems = watch(page);
    await login(page);
    await page.goto('/ventes/rapide');
    await page.getByRole('radio', { name: 'Œufs' }).click();
    await expect(page.getByLabel('Quantité', { exact: true })).toHaveValue('10');
    await page.getByRole('button', { name: /^Encaisser 1\s000/ }).click();
    await expect(page.getByText(/1\s000.*encaissés/)).toBeVisible();
    await page.goto('/argent');
    await expect(page.getByRole('main')).toContainText('1 000');
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
