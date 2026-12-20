import { expect, type Page } from '@playwright/test';

/** Repart des données d'exemple puis se connecte avec un compte de démonstration. */
export async function loginAs(page: Page, who: 'Moussa · admin' | 'Awa · gérante' | 'Khady · lecture'): Promise<void> {
  await page.goto('/connexion');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto('/connexion');
  await page.getByRole('button', { name: who }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Bonjour|Bon après-midi|Bonsoir/);
}
