import { expect, test, type Page } from '@playwright/test';
import { loginAs } from './support';

/** Change l'abonnement de l'élevage de démonstration, puis recharge l'application. */
async function setSubscription(page: Page, endsInDays: number, suspended = false): Promise<void> {
  await page.evaluate(([days, stop]) => {
    const db = JSON.parse(localStorage.getItem('gg.demo.db')!);
    db.subscription = { kind: 'PAID', endsOn: new Date(Date.now() + Number(days) * 86_400_000).toISOString().slice(0, 10), suspended: stop, seats: 5 };
    localStorage.setItem('gg.demo.db', JSON.stringify(db));
  }, [endsInDays, suspended] as const);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');
}

test.describe('Abonnement (UC-28)', () => {
  test('R-AB-1 le rappel n’apparaît que dans les derniers jours, puis pendant le délai', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await expect(page.getByText('dernier jour')).toHaveCount(0);
    await setSubscription(page, 40);
    await expect(page.getByText('dernier jour')).toHaveCount(0);
    await setSubscription(page, 3);
    await expect(page.getByText('Abonnement : dernier jour')).toBeVisible();
    await setSubscription(page, -2);
    await expect(page.getByText('Saisies bloquées :')).toBeVisible();
    await page.goto('/oeufs/ponte');
    await expect(page).toHaveURL(/\/oeufs\/ponte/);
  });

  test('R-AB-2 abonnement terminé : on consulte, la saisie mène à la page Abonnement', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await setSubscription(page, -30);
    await expect(page.getByText('consultation seulement')).toBeVisible();
    await page.goto('/oeufs');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/oeufs/ponte');
    await expect(page).toHaveURL(/\/parametres\/abonnement/);
    await expect(page.getByText('rien n’est effacé')).toBeVisible();
  });

  test('R-AB-2 une saisie en attente survit à la fin de l’abonnement et part après le renouvellement', async ({ page, context }) => {
    await loginAs(page, 'Moussa · admin');
    // Une saisie faite hors ligne, déjà dans la file de ce compte.
    await page.goto('/synchronisation');
    await page.evaluate(async () => {
      const db = JSON.parse(localStorage.getItem('gg.demo.db')!);
      const user = db.users.find((u: { fullName: string }) => u.fullName.startsWith('Moussa'));
      const open = indexedDB.open('guettgui-outbox');
      await new Promise<void>((resolve, reject) => {
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('writes', 'readwrite');
          tx.objectStore('writes').put({ key: crypto.randomUUID(), owner: JSON.stringify([user.id, db.farm.id]), path: '/alerts/inconnue/done', body: {}, label: 'Saisie de test', createdAt: new Date().toISOString(), error: null });
          tx.oncomplete = () => { open.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
    });
    await setSubscription(page, -30);
    await page.goto('/synchronisation');
    await expect(page.getByText('Saisie de test')).toBeVisible();
    await expect(page.getByText('dès que l’abonnement sera renouvelé')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retirer' })).toHaveCount(0);
    await setSubscription(page, 30);
    await page.goto('/synchronisation');
    await expect(page.getByText('Saisie de test')).toHaveCount(0);
    await context.close();
  });

  test('R-AB-4 le prix suit le nombre de collaborateurs et la remise de durée', async ({ page }) => {
    await loginAs(page, 'Moussa · admin');
    await setSubscription(page, 40);
    await page.goto('/parametres/abonnement');
    await expect(page.getByText(/^8\s000/)).toBeVisible();
    await page.getByRole('button', { name: 'Plus Collaborateurs' }).click();
    await expect(page.getByText(/^9\s000/)).toBeVisible();
    await expect(page.getByText(/^97\s200/)).toBeVisible();
  });
});
