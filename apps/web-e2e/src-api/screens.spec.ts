import { expect, test } from '@playwright/test';

/**
 * Balayage de tous les écrans sur la vraie API : aucune réponse 4xx/5xx inattendue,
 * aucune erreur dans la console (forme des réponses identique au mode démo).
 */
const ROUTES = ['/', '/alertes', '/activite', '/synchronisation', '/plus', '/compte', '/oeufs', '/oeufs/ponte', '/oeufs/sortie',
  '/couveuses', '/lots', '/lots/deces', '/reproducteurs', '/animaux/nouveau', '/ventes', '/ventes/disponibilites',
  '/ventes/commandes/nouvelle', '/ventes/rapide', '/ventes/prix', '/clients', '/argent', '/argent/depense', '/stocks',
  '/sante', '/sante/episodes/nouveau', '/bilans', '/parametres', '/parametres/elevage', '/parametres/membres',
  '/parametres/races', '/parametres/couveuses', '/parametres/batiments'];

test('tous les écrans répondent sans erreur sur l’API', async ({ page }) => {
  const email = `scan-${Date.now()}@test.sn`;
  const problems: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/api/v1/') && r.status() >= 400 && !r.url().includes('/auth/refresh')) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));

  await page.goto('/inscription');
  await page.getByLabel('Nom de l’élevage').fill('Ferme Scan');
  await page.getByLabel('Votre nom').fill('Moussa Scan');
  await page.getByLabel('Téléphone ou e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill('motdepasse1');
  await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill('motdepasse1');
  await page.locator('input[name="terms"]').check();
  await page.getByRole('button', { name: 'Créer mon élevage' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Paramètres');

  for (const r of ROUTES) {
    const before = problems.length;
    await page.goto(r);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    if (problems.length > before) problems.splice(before, 0, `— sur ${r} :`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});
