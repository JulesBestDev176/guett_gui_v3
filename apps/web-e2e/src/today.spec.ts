import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test.describe('UC-01 Connexion et Aujourd’hui', () => {
  test('connexion de démonstration → accueil avec indicateurs, urgences et tâches', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await expect(page.getByRole('main').getByText('œufs en stock')).toBeVisible();
    await expect(page.getByRole('main').getByText('places libres')).toBeVisible();
    await expect(page.getByRole('region', { name: 'À faire en premier' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ensuite' })).toBeVisible();
  });

  test('« Noter » ouvre les saisies, l’onglet Élevage mène aux couveuses', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.getByRole('navigation', { name: 'Noter' }).getByRole('link', { name: 'Ponte' }).click();
    await expect(page).toHaveURL(/\/oeufs\/ponte$/);
    await page.goto('/elevage');
    await page.getByRole('button', { name: /En couveuse/ }).click();
    await page.getByRole('main').getByRole('link', { name: /Couveuse/ }).first().click();
    await expect(page).toHaveURL(/\/couveuses/);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Élevage' })).toHaveAttribute('aria-current', 'page');
  });

  test('première visite → accueil de bienvenue, puis la connexion les fois suivantes', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/bienvenue$/);
    await page.getByRole('button', { name: 'Passer' }).click();
    await page.goto('/');
    await expect(page).toHaveURL(/\/connexion/);
  });

  test('l’assistant demande confirmation avant d’enregistrer la ponte', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/assistant');
    await page.getByRole('textbox').fill('note 12 oeufs Goliath');
    await page.getByRole('textbox').press('Enter');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { collections?: Array<{ collected: number }> }).collections?.some((c) => c.collected === 12));
    await expect.poll(saved).toBe(true);
  });

  test('l’assistant se parle aussi en wolof et répond aux questions', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    await page.goto('/assistant');
    await page.getByRole('button', { name: 'Wolof' }).click();
    const say = async (text: string) => {
      await page.getByRole('textbox').fill(text);
      await page.getByRole('textbox').press('Enter');
    };
    await say('ñaata nen laa am');
    await expect(page.getByText('nen ci stock bi')).toBeVisible();
    // Phrase incomplète : le groupe manque, il se choisit d'un doigt.
    await say('bindal fukk ak juróomi nen');
    await expect(page.getByText('Ban groupe ?')).toBeVisible();
    await page.getByRole('button', { name: 'Goliath' }).click();
    await page.getByRole('button', { name: 'Bind ko' }).click();
    const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('gg.demo.db') ?? '{}') as { collections?: Array<{ collected: number }> }).collections?.some((c) => c.collected === 15));
    await expect.poll(saved).toBe(true);
  });

  test('assistant éteint : ni bouton ni page', async ({ page }) => {
    await loginAs(page, 'Awa · gérante');
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(nav.getByRole('link', { name: 'Assistant' })).toBeVisible();
    await page.evaluate(() => localStorage.setItem('gg.demo.assistant', 'off'));
    await page.goto('/assistant');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');
    await expect(nav.getByRole('link', { name: 'Ventes' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Assistant' })).toHaveCount(0);
  });

  test('route inconnue → page introuvable', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await page.goto('/nexiste-pas');
    await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
  });
});
