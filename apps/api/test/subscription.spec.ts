import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FarmSubscriptionPage, Me, PlatformFarmDetail, PlatformFarmPage, PlatformOverview, PlatformSettings } from '@guettgui/contracts';
import { addDays, addMember, Client, newFarm, uniqueEmail } from './client';
import { connectTestDatabase } from './support-database';

/** Abonnements et tableau de bord de la plateforme (ADR 0014). */
describe('Abonnements', () => {
  let boss: Client;
  let database: Awaited<ReturnType<typeof connectTestDatabase>>;

  beforeAll(async () => {
    database = await connectTestDatabase();
    boss = new Client();
    const r = await boss.ok<{ accessToken: string }>('POST', '/auth/register', { farmName: 'Ma ferme', fullName: 'Admin Plateforme', identifier: 'plateforme@test.sn', password: 'motdepasse1', countryCode: 'SN', acceptTerms: true });
    boss.token = r.accessToken;
  });
  afterAll(() => database.close());

  const detail = (id: string) => boss.ok<PlatformFarmDetail>('GET', `/platform/farms/${id}`);
  const settingsBody = (s: PlatformSettings) => ({ trialDays: s.trialDays, graceDays: s.graceDays, reminderDays: s.reminderDays, durations: s.durations, paymentInfo: s.paymentInfo, contactPhone: s.contactPhone, tariffs: s.tariffs.map((t) => ({ currencyCode: t.currency.code, baseMinor: t.baseMinor, perSeatMinor: t.perSeatMinor })) });
  /** Place la fin de l'abonnement à `days` jours d'aujourd'hui, comme si le temps avait passé. */
  const endIn = (farmId: string, today: string, days: number) => database.prisma.subscription.update({ where: { farmId }, data: { endsOn: new Date(`${addDays(today, days)}T00:00:00Z`) } });
  const renewal = (d: PlatformFarmDetail, over: object = {}) => ({ version: d.meta.version, months: 1, seats: 3, amountMinor: 5000, methodCode: 'WAVE', reference: 'W-1', paidOn: d.today, ...over });

  it('R-AB-1 un nouvel élevage commence par un essai, sans limite de places', async () => {
    const { c, today } = await newFarm();
    const me = await c.ok<Me>('GET', '/me');
    expect(me.subscription).toMatchObject({ kind: 'TRIAL', state: 'TRIAL', writable: true, seats: null, seatsUsed: 1, endsOn: addDays(today, 29), daysLeft: 29 });
  });

  it('R-AB-7 les routes de la plateforme sont fermées à tous les autres comptes', async () => {
    const { c, me } = await newFarm();
    for (const path of ['/platform/overview', '/platform/farms', `/platform/farms/${me.farm.id}`, '/platform/settings']) expect((await c.get(path)).status, path).toBe(403);
    expect((await c.post(`/platform/farms/${me.farm.id}/offer`, { version: 1 })).status).toBe(403);
    expect((await c.put('/platform/settings', {})).status).toBe(403);
    expect((await new Client().get('/platform/overview')).status).toBe(401);
    expect((await boss.get('/platform/overview')).status).toBe(200);
  });

  it('R-AB-2 après le délai, l’élevage consulte mais ne saisit plus, puis reprend au renouvellement', async () => {
    const { c, me, today } = await newFarm();
    const breed = { name: 'Race test', shortCode: 'RT', params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } };
    await endIn(me.farm.id, today, -7);
    expect((await c.ok<Me>('GET', '/me')).subscription).toMatchObject({ state: 'GRACE', writable: true, locksOn: addDays(today, 1) });
    expect((await c.post('/breeds', breed)).status).toBe(201);
    await endIn(me.farm.id, today, -8);
    const key = { 'idempotency-key': `hors-ligne-${me.farm.id}` };
    const second = { ...breed, name: 'Race deux', shortCode: 'R2' };
    expect(await c.post('/breeds', second, key)).toMatchObject({ status: 402, body: { code: 'SUBSCRIPTION_INACTIVE' } });
    expect((await c.patch('/farm', { name: 'Autre' })).status).toBe(402);
    expect((await c.get('/breeds')).status).toBe(200);
    const d = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${me.farm.id}/renewals`, renewal(await detail(me.farm.id)));
    // R-AB-3 : saisies déjà bloquées, la période part d'aujourd'hui.
    expect(d.events[0]).toMatchObject({ type: 'RENEWED', startsOn: today, by: { name: 'Admin Plateforme' }, methodLabel: 'Wave' });
    // La même saisie, gardée sur le téléphone, passe après le renouvellement.
    expect((await c.post('/breeds', second, key)).status).toBe(201);
  });

  it('R-AB-3 un renouvellement en avance ne perd aucun jour et ne s’applique pas deux fois', async () => {
    const { me, today } = await newFarm();
    const id = me.farm.id;
    await endIn(id, today, 10);
    const body = renewal(await detail(id), { months: 3 });
    const first = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/renewals`, body, { 'idempotency-key': `renew-${id}` });
    expect(first.events[0]!.startsOn).toBe(addDays(today, 11));
    expect(first.subscription).toMatchObject({ kind: 'PAID', state: 'ACTIVE', seats: 3, endsOn: first.events[0]!.endsOn });
    // Double appui : même clé = même réponse ; autre clé avec l'ancienne version = refus.
    const again = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/renewals`, body, { 'idempotency-key': `renew-${id}` });
    expect(again.subscription.endsOn).toBe(first.subscription.endsOn);
    expect((await boss.post(`/platform/farms/${id}/renewals`, body)).status).toBe(412);
    expect((await detail(id)).events.filter((e) => e.type === 'RENEWED')).toHaveLength(1);
    const both = await Promise.all([1, 2].map(() => boss.post(`/platform/farms/${id}/renewals`, renewal(first))));
    expect(both.map((r) => r.status).sort()).toEqual([200, 412]);
  });

  it('R-AB-4 le montant calculé suit le tarif du jour et reste figé ensuite', async () => {
    const before = await boss.ok<PlatformSettings>('GET', '/platform/settings');
    const saved = await boss.put<PlatformSettings>('/platform/settings', { ...settingsBody(before), durations: [{ months: 6, discountPercent: 10 }, { months: 1, discountPercent: 0 }], tariffs: [{ currencyCode: 'XOF', baseMinor: 2000, perSeatMinor: 1000 }], paymentInfo: 'Wave 77 000 00 01', contactPhone: '+221770000001' }, { 'if-match': `"${before.meta.version}"` });
    expect(saved.status).toBe(200);
    expect(saved.body.durations.map((d) => d.months)).toEqual([1, 6]);
    expect((await boss.put('/platform/settings', settingsBody(before), { 'if-match': `"${before.meta.version}"` })).status).toBe(412);
    const { c, me } = await newFarm();
    const id = me.farm.id;
    const d = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/renewals`, renewal(await detail(id), { months: 6, amountMinor: 25000, note: 'Geste commercial' }));
    expect(d.events[0]).toMatchObject({ computedMinor: 27000, amountMinor: 25000 });
    const page = await c.ok<FarmSubscriptionPage>('GET', '/subscription');
    expect(page).toMatchObject({ paymentInfo: 'Wave 77 000 00 01', tariff: { baseMinor: 2000, perSeatMinor: 1000, currency: { code: 'XOF' } } });
    expect(page.payments).toMatchObject([{ amountMinor: 25000, note: null }]);
    await boss.put('/platform/settings', { ...settingsBody(saved.body), tariffs: [{ currencyCode: 'XOF', baseMinor: 9000, perSeatMinor: 9000 }] });
    expect((await detail(id)).events[0]!.computedMinor).toBe(27000);
    const overview = await boss.ok<PlatformOverview>('GET', '/platform/overview');
    expect(overview.revenue.find((r) => r.currency.code === 'XOF')!.amountMinor).toBeGreaterThanOrEqual(25000);
  });

  it('R-AB-5 la dernière place ne se prend pas à deux', async () => {
    const { c, me } = await newFarm();
    const id = me.farm.id;
    const links = await Promise.all([1, 2].map(() => c.ok<{ link: string }>('POST', '/invitations', { role: 'VIEWER' })));
    await boss.ok('POST', `/platform/farms/${id}/renewals`, renewal(await detail(id), { seats: 2 }));
    const accepted = await Promise.all(links.map((l) => new Client().post('/invitations/accept', { token: l.link.split('/').pop(), fullName: 'Invité', identifier: uniqueEmail('place'), password: 'motdepasse1' })));
    expect(accepted.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(accepted.find((r) => r.status === 409)!.body.code).toBe('SEATS_FULL');
    expect(await c.post('/invitations', { role: 'VIEWER' })).toMatchObject({ status: 409, body: { code: 'SEATS_FULL' } });
    // Une place de plus rouvre l'invitation ; moins de places que de comptes actifs est refusé.
    const d = await detail(id);
    expect((await boss.post(`/platform/farms/${id}/seats`, { version: d.meta.version, seats: 1, amountMinor: 0 })).status).toBe(409);
    await boss.ok('POST', `/platform/farms/${id}/seats`, { version: d.meta.version, seats: 3, amountMinor: 500, methodCode: 'CASH', paidOn: d.today });
    const { c: third } = await addMember(c, 'VIEWER');
    expect((await third.get('/me')).status).toBe(200);
    // Désactiver libère une place, même quand les saisies sont bloquées ; réactiver la reprend.
    const viewer = (await c.ok<any[]>('GET', '/members')).find((m) => m.role === 'VIEWER');
    await boss.ok('POST', `/platform/farms/${id}/suspend`, { version: (await detail(id)).meta.version, reason: 'Impayé' });
    expect((await c.post(`/members/${viewer.id}/disable`)).status).toBeLessThan(300);
    expect((await detail(id)).subscription).toMatchObject({ state: 'SUSPENDED', seatsUsed: 2, seats: 3 });
  });

  it('R-AB-6 annuler la dernière opération remet l’état d’avant et garde la trace', async () => {
    const { me, today } = await newFarm();
    const id = me.farm.id;
    const start = await detail(id);
    const one = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/renewals`, renewal(start));
    const two = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/offer`, { version: one.meta.version });
    expect(two.subscription).toMatchObject({ state: 'FREE', endsOn: null, seats: null });
    expect((await boss.post(`/platform/farms/${id}/events/${one.events[0]!.id}/cancel`, { version: two.meta.version, reason: 'Erreur' })).status).toBe(409);
    const three = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/events/${two.events[0]!.id}/cancel`, { version: two.meta.version, reason: 'Erreur' });
    expect(three.subscription).toMatchObject({ kind: 'PAID', endsOn: one.subscription.endsOn, seats: 3 });
    const four = await boss.ok<PlatformFarmDetail>('POST', `/platform/farms/${id}/events/${one.events[0]!.id}/cancel`, { version: three.meta.version, reason: 'Paiement non reçu' });
    expect(four.subscription).toMatchObject({ kind: 'TRIAL', endsOn: addDays(today, 29), seats: null });
    expect(four.events.find((e) => e.id === one.events[0]!.id)).toMatchObject({ cancelReason: 'Paiement non reçu', cancelledBy: { name: 'Admin Plateforme' } });
  });

  it('retrouve un élevage par son responsable et filtre par état', async () => {
    const { me } = await newFarm({ fullName: 'Séynabou Unique' });
    const found = await boss.ok<PlatformFarmPage>('GET', '/platform/farms?q=seynabou&state=TRIAL');
    expect(found.items.map((f) => f.id)).toEqual([me.farm.id]);
    expect((await boss.ok<PlatformFarmPage>('GET', '/platform/farms?q=seynabou&state=EXPIRED')).total).toBe(0);
    expect((await boss.get('/platform/farms?state=NIMPORTE')).status).toBe(422);
  });

  it('R-AB-8 le lien de nouveau mot de passe sert une fois et laisse une trace dans l’élevage', async () => {
    const { c, me, email } = await newFarm();
    const id = me.farm.id;
    const userId = (await detail(id)).members[0]!.userId;
    const old = await boss.ok<{ link: string }>('POST', `/platform/farms/${id}/members/${userId}/password-link`);
    const { link } = await boss.ok<{ link: string }>('POST', `/platform/farms/${id}/members/${userId}/password-link`);
    const token = (l: string) => new URL(l).searchParams.get('token');
    const reset = (t: string | null) => new Client().post('/auth/reset-password', { token: t, password: 'nouveau-passe1' });
    expect((await reset(token(old.link))).status).toBe(410);
    expect((await reset(token(link))).status).toBe(200);
    expect((await reset(token(link))).status).toBe(410);
    expect((await new Client().post('/auth/login', { identifier: email, password: 'nouveau-passe1' })).status).toBe(200);
    const activity = await new Client().ok<{ accessToken: string }>('POST', '/auth/login', { identifier: email, password: 'nouveau-passe1' }).then((r) => { c.token = r.accessToken; return c.ok<any[]>('GET', '/activity'); });
    expect(activity.map((a) => a.action)).toContainEqual(expect.stringContaining('lien de nouveau mot de passe'));
    expect((await boss.post(`/platform/farms/${id}/members/${me.farm.id}/password-link`)).status).toBe(404);
  });
});
