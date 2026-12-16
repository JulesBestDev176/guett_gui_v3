import { describe, expect, it, vi } from 'vitest';
import { addDays, type Client } from './client';
import { freshFarm, sharedFarm } from './support-business';

vi.setConfig({ testTimeout: 180_000 });

/** Règles R-D (dépenses et stocks) vérifiées par l'API réelle. */

const item = (c: Client, name: string) => c.ok('POST', '/stock-items', { name: `${name} ${Math.random().toString(36).slice(2, 7)}`, kind: 'FEED', unit: 'KG', threshold: 0 });
/** Un seul élevage neuf pour les dépenses du mois (les totaux du mois y sont lus) : l'inscription est limitée. */
let recurringFarm: ReturnType<typeof freshFarm> | undefined;
const monthFarm = () => (recurringFarm ??= freshFarm());
const previousMonth = (today: string) => addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);

const move = (c: Client, id: string, body: Record<string, unknown>) => c.post(`/stock-items/${id}/movements`, body);

describe('Dépenses et stocks (R-D)', () => {
  it('R-D-1 une dépense a une date, une catégorie, un montant > 0 et un auteur ; justificatif facultatif', async () => {
    const { c, today } = await sharedFarm();
    const base = { date: today, category: 'FEED', amountMinor: 12500 };
    expect((await c.post('/expenses', { ...base, amountMinor: 0 })).status).toBe(422);
    expect((await c.post('/expenses', { ...base, amountMinor: -500 })).status).toBe(422);
    expect((await c.post('/expenses', { date: today, amountMinor: 100 })).status).toBe(422);
    expect((await c.post('/expenses', { category: 'FEED', amountMinor: 100 })).status).toBe(422);
    expect((await c.post('/expenses', { ...base, category: 'CADEAUX' })).status).toBe(422);
    const e = await c.ok('POST', '/expenses', { ...base, date: addDays(today, -2) });
    expect(e.date).toBe(addDays(today, -2));
    expect(e.category).toBe('FEED');
    expect(e.amountMinor).toBe(12500);
    expect(e.status).toBe('CONFIRMED');
    const me = await c.ok('GET', '/me');
    expect(e.meta.createdBy.id).toBe(me.user.id);
    expect(e.paidBy?.id).toBe(me.user.id);
  });

  it('R-D-2 un modèle mensuel génère au plus une dépense « à confirmer » par mois, comptée seulement une fois confirmée', async () => {
    const { c, today } = await monthFarm();
    const month = today.slice(0, 7);
    const rec = await c.ok('POST', '/recurring-expenses', { label: 'Gardien', category: 'LABOUR', amountMinor: 40000, dayOfMonth: 1 });
    // Plusieurs lectures, dont simultanées : une seule dépense générée pour le mois.
    await Promise.all([c.ok('GET', '/money/summary'), c.ok('GET', '/money/summary'), c.ok('GET', '/money/summary')]);
    let s = await c.ok('GET', `/money/summary?month=${month}`);
    const pending = s.pendingRecurring.filter((e: any) => e.recurringId === rec.id);
    expect(pending).toHaveLength(1);
    expect(pending[0].status).toBe('PENDING_CONFIRMATION');
    expect(pending[0].date).toBe(`${month}-01`);
    expect(s.spentMinor).toBe(0);
    expect((await c.ok<any[]>('GET', `/expenses?month=${month}`)).filter((e) => e.recurringId === rec.id)).toHaveLength(1);
    // Confirmée (montant ajusté) : elle compte, et le modèle ne la régénère pas.
    const confirmed = await c.ok('POST', `/expenses/${pending[0].id}/confirm`, { amountMinor: 42000 });
    expect(confirmed.status).toBe('CONFIRMED');
    s = await c.ok('GET', `/money/summary?month=${month}`);
    expect(s.spentMinor).toBe(42000);
    expect(s.pendingRecurring.filter((e: any) => e.recurringId === rec.id)).toHaveLength(0);
    expect((await c.ok<any[]>('GET', `/expenses?month=${month}`)).filter((e) => e.recurringId === rec.id)).toHaveLength(1);
  });

  it('R-D-2 une dépense du mois ignorée ne compte pas et ne revient pas', async () => {
    // Mois précédent : tous ses jours sont passés, la dépense du modèle y est générée.
    const { c, today } = await monthFarm();
    const month = previousMonth(today);
    const rec = await c.ok('POST', '/recurring-expenses', { label: 'Électricité', category: 'ELECTRICITY', amountMinor: 15000, dayOfMonth: 28 });
    const s = await c.ok('GET', `/money/summary?month=${month}`);
    const pending = s.pendingRecurring.filter((e: any) => e.recurringId === rec.id && e.date === `${month}-28`);
    expect(pending).toHaveLength(1);
    expect(s.spentMinor).toBe(0);
    await c.ok('POST', `/expenses/${pending[0].id}/confirm`, { skip: true });
    const after = await c.ok('GET', `/money/summary?month=${month}`);
    expect(after.spentMinor).toBe(0);
    expect(after.pendingRecurring.filter((e: any) => e.recurringId === rec.id && e.date.startsWith(month))).toHaveLength(0);
    expect((await c.ok<any[]>('GET', `/expenses?month=${month}`)).filter((e) => e.recurringId === rec.id).map((e) => e.status)).toEqual(['CANCELLED']);
  });

  it('R-D-3 stock = Σ mouvements ; une sortie ne rend jamais le stock négatif', async () => {
    const { c, today } = await sharedFarm();
    const it_ = await item(c, 'Aliment démarrage');
    expect((await move(c, it_.id, { date: today, type: 'PURCHASE', quantity: 10, costMinor: 5000 })).status).toBe(201);
    expect((await move(c, it_.id, { date: today, type: 'CONSUMPTION', quantity: 4 })).status).toBe(201);
    const over = await move(c, it_.id, { date: today, type: 'CONSUMPTION', quantity: 7 });
    expect(over.status).toBe(409);
    expect((await move(c, it_.id, { date: today, type: 'LOSS', quantity: 2 })).status).toBe(201);
    const got = await c.ok('GET', `/stock-items/${it_.id}`);
    expect(got.quantity).toBe(4);
    expect(got.movements.reduce((a: number, m: any) => a + m.quantity, 0)).toBe(4);
    // Un achat ne peut pas servir de sortie déguisée.
    expect((await move(c, it_.id, { date: today, type: 'PURCHASE', quantity: -5 })).status).toBe(422);
    expect((await c.ok('GET', `/stock-items/${it_.id}`)).quantity).toBe(4);
  });

  it('R-D-3 sorties simultanées : le stock ne devient jamais négatif', async () => {
    const { c, today } = await sharedFarm();
    const it_ = await item(c, 'Aliment croissance');
    await c.ok('POST', `/stock-items/${it_.id}/movements`, { date: today, type: 'PURCHASE', quantity: 10 });
    const res = await Promise.all(Array.from({ length: 5 }, () => move(c, it_.id, { date: today, type: 'CONSUMPTION', quantity: 3 })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(3);
    const got = await c.ok('GET', `/stock-items/${it_.id}`);
    expect(got.quantity).toBe(1);
    expect(got.movements.reduce((a: number, m: any) => a + m.quantity, 0)).toBe(1);
  });

  it('R-D-3 un ajustement d’inventaire est motivé', async () => {
    const { c, today } = await sharedFarm();
    const it_ = await item(c, 'Vitamines');
    await c.ok('POST', `/stock-items/${it_.id}/movements`, { date: today, type: 'PURCHASE', quantity: 10 });
    expect((await move(c, it_.id, { date: today, type: 'ADJUSTMENT', quantity: -3 })).status).toBe(422);
    expect((await move(c, it_.id, { date: today, type: 'ADJUSTMENT', quantity: -3, note: 'Inventaire du mois' })).status).toBe(201);
    expect((await move(c, it_.id, { date: today, type: 'ADJUSTMENT', quantity: 2, note: 'Sac retrouvé' })).status).toBe(201);
    expect((await c.ok('GET', `/stock-items/${it_.id}`)).quantity).toBe(9);
  });

  it('R-D-4 un achat lié à un article crée la dépense et l’entrée en stock ensemble', async () => {
    const { c, today } = await sharedFarm();
    const it_ = await item(c, 'Aliment ponte');
    const tag = `Achat lié ${Date.now()}`;
    const e = await c.ok('POST', '/expenses', { date: today, category: 'FEED', amountMinor: 30000, description: tag, stock: { stockItemId: it_.id, quantity: 25 } });
    expect(e.addToStock).toBe(true);
    const got = await c.ok('GET', `/stock-items/${it_.id}`);
    expect(got.quantity).toBe(25);
    expect(got.movements).toEqual([expect.objectContaining({ type: 'PURCHASE', quantity: 25, date: today })]);
    // Article inconnu de l'élevage : ni dépense ni entrée en stock (tout ou rien).
    const bad = `Achat refusé ${Date.now()}`;
    expect((await c.post('/expenses', { date: today, category: 'FEED', amountMinor: 1000, description: bad, stock: { stockItemId: '00000000-0000-4000-8000-000000000000', quantity: 5 } })).status).toBe(404);
    expect((await c.ok<any[]>('GET', '/expenses')).some((x) => x.description === bad)).toBe(false);
  });
  it('R-D-4 un achat crée un nouvel article et enregistre une quantité décimale', async () => {
    const { c, today } = await sharedFarm();
    const name = `Aliment démarrage ${Date.now()}`;
    const response = await c.ok('POST', '/expenses', {
      date: today, category: 'FEED', amountMinor: 1500,
      stock: { newItem: { name, kind: 'FEED', unit: 'KG' }, quantity: 2.5 },
    });
    expect(response.addToStock).toBe(true);
    const articles = await c.ok<any[]>('GET', '/stock-items');
    expect(articles.find((article) => article.name === name)).toMatchObject({ quantity: 2.5, unit: 'KG' });
  });

});
