import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { AdAccess, AdContact, AdminAd, AdminAdPayment, AdminCategory, AdminMarketOverview, AdminMessage, AdminReport, AdminSeller, AdPage, AdPaymentHistory, AdPublic, AdSettingsInput, AdSettingsView, BlockedPhoneRow, MarketConfig, MarketSession, MyAdResult, MyAdsPage, Page } from '@guettgui/contracts';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { problemText } from '../src/core/problem-texts';
import { addDays, Client, newFarm, uniqueEmail } from './client';
import { EICAR, SCAN_FAILS } from './fakes/clamav';
import { connectTestDatabase } from './support-database';

const PASSWORD = 'motdepasse1';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let n = 0;
/** Numéro neuf ; `down` : Relayio y simule une panne. */
const phone = (down = false) => (down ? `77${String(100 + n++)}0000` : `77${String(1_000_000 + Math.floor(Math.random() * 7_900_000) + n++).slice(0, 6)}${1 + (n % 9)}`);
const e164 = (tel: string) => `+221${tel}`;
const adInput = (over: object = {}) => ({ firstName: 'Awa', lastName: 'Ndiaye', title: 'Bélier Ladoum', about: 'Deux ans, vacciné', categoryCode: 'SHEEP', priceMinor: 450_000, region: 'Thiès', city: 'Mbour', photos: [], months: 1, expectedAmountMinor: 1000, acceptTerms: true, ...over });

async function inbox(to: string): Promise<string[]> {
  const sent = (await (await fetch(`${inject('relayioUrl')}/sent`)).json()) as Array<{ to: string; text: string }>;
  return sent.filter((m) => m.to === to).map((m) => m.text);
}
const codeOf = async (to: string) => (await inbox(to)).at(-1)?.match(/\d{6}/)?.[0];

/** Annonceur : un client HTTP avec le jeton de son numéro, sans compte. */
class Advertiser {
  readonly http = new Client();
  access!: AdAccess;
  constructor(readonly tel = phone()) {}
  get phone() { return e164(this.tel); }
  private get headers() { return { 'x-advertiser-token': this.access.token }; }
  async enter() {
    const sent = await this.http.ok('POST', '/market/access/code', { phone: this.tel });
    this.access = sent.sent ? await this.http.ok('POST', '/market/access', { phone: this.tel, code: await codeOf(this.phone) }) : sent.access;
    return this;
  }
  send(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) { return this.http.req(method, `/market/my-listings${path}`, body, { ...this.headers, ...extra }); }
  async publish(over: object = {}) { return this.http.ok<MyAdResult>('POST', '/market/my-listings', adInput(over), this.headers); }
  async list() { return this.http.ok<MyAdsPage>('GET', '/market/my-listings', undefined, this.headers); }
}

describe('Site d’annonces', () => {
  let boss: Client;
  let database: Awaited<ReturnType<typeof connectTestDatabase>>;
  let today: string;
  let launch: MarketConfig;
  const guest = new Client();
  const payments = () => boss.ok<AdminAdPayment[]>('GET', '/market/admin/payments');
  const paymentOf = async (adId: string) => (await payments()).find((p) => p.ad.id === adId)!;
  const confirm = async (adId: string, body: object = {}) => boss.post(`/market/admin/payments/${(await paymentOf(adId)).id}/confirm`, body);
  const seen = (id: string) => guest.get<AdPublic>(`/market/listings/${id}`);
  const endOn = (id: string, day: string) => database.prisma.classifiedAd.update({ where: { id }, data: { endsOn: new Date(`${day}T00:00:00Z`) } });
  const settings = async (change: Partial<AdSettingsInput>) => {
    const { meta, paymentPhone, contactPhone, ...rest } = await boss.ok<AdSettingsView>('GET', '/market/admin/settings');
    return boss.ok<AdSettingsView>('PATCH', '/market/admin/settings', { ...rest, paymentPhone: paymentPhone ?? '', contactPhone: contactPhone ?? '', ...change }, { 'if-match': `"${meta.version}"` });
  };

  beforeAll(async () => {
    database = await connectTestDatabase();
    const farm = await newFarm();
    today = farm.today;
    boss = new Client();
    // Le droit vient de PLATFORM_ADMINS, pas d'un rôle.
    await boss.ok('POST', '/auth/register', { farmName: 'Équipe', fullName: 'Équipe Test', identifier: '77 000 00 01', password: PASSWORD, countryCode: 'SN', acceptTerms: true });
    boss.token = (await boss.ok('POST', '/auth/market/login', { identifier: '77 000 00 01', password: PASSWORD })).accessToken;
    // Le site naît gratuit (R-PA-12) ; les autres essais portent sur les annonces payantes.
    launch = await guest.ok<MarketConfig>('GET', '/market/config');
    await settings({ paid: true });
  });
  afterAll(() => database.close());

  it('R-PA-1 un code WhatsApp prouve le numéro, à usage unique et essais comptés', async () => {
    const tel = phone();
    const open = (code: string) => guest.post('/market/access', { phone: tel, code });
    const later = () => database.prisma.phoneCode.updateMany({ where: { phone: e164(tel) }, data: { createdAt: new Date(Date.now() - 120_000) } });
    const ask = () => guest.post('/market/access/code', { phone: tel });
    expect((await ask()).body).toEqual({ sent: true, expiresInMinutes: 10, resendInSeconds: 60 });
    expect((await ask()).status).toBe(429);
    const old = (await codeOf(e164(tel)))!;
    const wrong = old === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) expect((await open(wrong)).status).toBe(422);
    expect((await open(old)).status, 'cinq essais ratés ferment le code').toBe(422);
    await later();
    await ask();
    const code = (await codeOf(e164(tel)))!;
    const both = await Promise.all([open(code), open(code)]);
    expect(both.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await guest.post('/market/access/code', { phone: '12' })).status).toBe(422);
  });

  it('R-PA-1 le jeton d’un annonceur n’ouvre ni compte ni annonce d’un autre', async () => {
    const [a, b] = await Promise.all([new Advertiser().enter(), new Advertiser().enter()]);
    const { ad } = await a.publish();
    expect((await b.send('PATCH', `/${ad.id}`, { title: 'Volée' })).status).toBe(404);
    expect((await b.send('POST', `/${ad.id}/decision`, { decision: 'WITHDRAWN' })).status).toBe(404);
    expect((await guest.get('/market/my-listings')).status).toBe(401);
    expect((await guest.get('/market/my-listings', { 'x-advertiser-token': boss.token })).status).toBe(401);
    expect((await guest.get('/market/session', { authorization: `Bearer ${a.access.token}` })).status).toBe(401);
    const photo = await a.send('POST', '/photos', { mime: 'image/png', data: PNG });
    expect((await b.send('POST', '', adInput({ photos: [photo.body.id] }))).status).toBe(422);
  });

  it('R-PA-1 si WhatsApp est en panne, on publie sans gérer, et l’administration vérifie le numéro', async () => {
    const a = await new Advertiser(phone(true)).enter();
    expect(a.access.verified).toBe(false);
    const { ad } = await a.publish();
    expect((await a.send('GET', '')).status).toBe(403);
    expect((await a.send('POST', `/${ad.id}/decision`, { decision: 'SOLD' })).status).toBe(403);
    expect((await paymentOf(ad.id)).ad.phoneVerified).toBe(false);
    expect((await confirm(ad.id)).status).toBe(409);
    expect((await confirm(ad.id, { phoneChecked: true })).status).toBe(200);
    expect((await seen(ad.id)).status).toBe(200);
  });

  it('R-PA-2 le montant suit la durée et reste figé ; un prix changé fait refuser l’envoi', async () => {
    const config = await guest.ok<MarketConfig>('GET', '/market/config');
    expect(config.offers).toEqual([1, 2, 3, 6].map((months) => ({ months, discountPercent: 0, amountMinor: months * 1000 })));
    const a = await new Advertiser().enter();
    expect((await a.send('POST', '', adInput({ expectedAmountMinor: 500 }))).status).toBe(409);
    expect((await a.send('POST', '', adInput({ months: 5, expectedAmountMinor: 5000 }))).status).toBe(422);
    const { ad } = await a.publish({ months: 3, expectedAmountMinor: 3000 });
    expect(ad).toMatchObject({ state: 'WAITING', pending: { months: 3, amountMinor: 3000 }, endsOn: null });
    try {
      await settings({ monthlyMinor: 2000, durations: [{ months: 1, discountPercent: 0 }, { months: 3, discountPercent: 10 }] });
      expect((await guest.ok<MarketConfig>('GET', '/market/config')).offers.at(-1)).toEqual({ months: 3, discountPercent: 10, amountMinor: 5400 });
      expect((await paymentOf(ad.id)).amountMinor).toBe(3000);
    } finally {
      await settings({ monthlyMinor: 1000, durations: [1, 2, 3, 6].map((months) => ({ months, discountPercent: 0 })) });
    }
  });

  it('R-PA-2 à prix zéro, une annonce au numéro prouvé part tout de suite', async () => {
    const [a, down] = await Promise.all([new Advertiser().enter(), new Advertiser(phone(true)).enter()]);
    try {
      await settings({ monthlyMinor: 0 });
      expect((await a.publish({ expectedAmountMinor: 0 })).ad.state).toBe('ONLINE');
      expect((await down.publish({ expectedAmountMinor: 0 })).ad.state).toBe('WAITING');
    } finally {
      await settings({ monthlyMinor: 1000 });
    }
  });

  it('R-PA-12 au lancement publier est gratuit, puis la plateforme allume le paiement', async () => {
    expect(launch.offers).toEqual([{ months: 1, discountPercent: 0, amountMinor: 0 }]);
    const a = await new Advertiser().enter();
    try {
      expect((await settings({ paid: false })).monthlyMinor, 'le prix est gardé').toBe(1000);
      expect((await boss.ok<AdminMarketOverview>('GET', '/market/admin/overview')).free).toBe(true);
      expect((await a.send('POST', '', adInput())).status, 'le prix affiché a changé').toBe(409);
      const { ad } = await a.publish({ expectedAmountMinor: 0 });
      expect(ad).toMatchObject({ state: 'ONLINE', pending: null });
      expect((await seen(ad.id)).status).toBe(200);
      const free = { months: 1, expectedAmountMinor: 0 };
      const longer = await a.send('POST', `/${ad.id}/extend`, free);
      expect(longer.body.ad.endsOn > ad.endsOn!).toBe(true);
      expect((await a.send('POST', `/${ad.id}/extend`, free)).status, 'une seule durée d’avance').toBe(409);
      await settings({ paid: true });
      expect((await a.list()).ads[0]).toMatchObject({ state: 'ONLINE', endsOn: longer.body.ad.endsOn });
      expect((await a.publish()).ad.state).toBe('WAITING');
    } finally {
      await settings({ paid: true });
    }
  });

  it('R-PA-3 la durée commence à la confirmation, décidée une seule fois, et une prolongation s’ajoute', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish();
    expect((await seen(ad.id)).status).toBe(404);
    expect((await a.http.post(`/market/admin/payments/${(await paymentOf(ad.id)).id}/confirm`)).status).toBe(401);
    const both = await Promise.all([confirm(ad.id), confirm(ad.id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const live = (await a.list()).ads[0]!;
    expect(live).toMatchObject({ state: 'ONLINE', pending: null });
    expect(live.endsOn! > addDays(today, 26) && live.endsOn! < addDays(today, 32)).toBe(true);
    expect((await seen(ad.id)).status).toBe(200);

    const key = randomUUID();
    const extend = (months: number, k = key) => a.send('POST', `/${ad.id}/extend`, { months, expectedAmountMinor: months * 1000 }, { 'idempotency-key': k });
    expect((await extend(2)).body.ad).toMatchObject({ state: 'ONLINE', pending: { months: 2 } });
    await extend(2);
    expect((await extend(1, randomUUID())).body.ad.pending).toEqual({ months: 1, amountMinor: 1000 });
    expect((await payments()).filter((p) => p.ad.id === ad.id)).toHaveLength(1);
    expect((await paymentOf(ad.id)).extension).toBe(true);
    await confirm(ad.id);
    const longer = (await a.list()).ads[0]!;
    expect(longer.endsOn! > addDays(live.endsOn!, 26)).toBe(true);
  });

  it('R-PA-3 un paiement refusé garde son motif, et la personne peut redemander', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish();
    await boss.ok('POST', `/market/admin/payments/${(await paymentOf(ad.id)).id}/refuse`, { reason: 'Aucun paiement reçu' });
    expect((await a.list()).ads[0]).toMatchObject({ state: 'REFUSED', reason: 'Aucun paiement reçu', meta: { updatedBy: { name: 'Daaral Bi' } } });
    expect((await a.send('POST', `/${ad.id}/extend`, { months: 1, expectedAmountMinor: 1000 })).body.ad.state).toBe('WAITING');
    await confirm(ad.id);
    expect((await a.list()).ads[0]).toMatchObject({ state: 'ONLINE', reason: null });
  });

  it('R-PA-4 une annonce arrivée à sa fin disparaît du site et se prolonge depuis aujourd’hui', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish({ title: `Coq ${a.tel}` });
    await confirm(ad.id);
    await endOn(ad.id, today);
    expect((await seen(ad.id)).status).toBe(200);
    await endOn(ad.id, addDays(today, -1));
    expect((await seen(ad.id)).status).toBe(404);
    expect((await guest.ok<AdPage>('GET', `/market/listings?q=${a.tel}`)).total).toBe(0);
    expect((await a.list()).ads[0]!.state).toBe('ENDED');
    await a.send('POST', `/${ad.id}/extend`, { months: 1, expectedAmountMinor: 1000 });
    await confirm(ad.id);
    expect((await a.list()).ads[0]!.endsOn! > addDays(today, 26)).toBe(true);
  });

  it('R-PA-5 un envoi répété ne crée pas de deuxième annonce, et les attentes sont limitées', async () => {
    const a = await new Advertiser().enter();
    const key = randomUUID();
    const send = (k: string) => a.send('POST', '', adInput(), { 'idempotency-key': k });
    const twice = await Promise.all([send(key), send(key)]);
    expect(twice.map((r) => r.status)).toEqual([201, 201]);
    expect(twice[0]!.body.ad.id).toBe(twice[1]!.body.ad.id);
    expect((await a.send('POST', '', adInput(), { 'idempotency-key': 'x' })).status).toBe(400);
    const rest = await Promise.all(Array.from({ length: 11 }, () => send(randomUUID())));
    expect(rest.filter((r) => r.status === 201)).toHaveLength(9);
    expect(rest.filter((r) => r.status === 409)).toHaveLength(2);
  });

  it('R-PA-6 le numéro ne sort qu’à la demande, et chaque demande est comptée', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish({ title: `Génisse ${a.tel.slice(0, 4)}` });
    expect((await guest.post(`/market/listings/${ad.id}/contact`)).status).toBe(409);
    await confirm(ad.id);
    const page = await seen(ad.id);
    const list = await guest.get(`/market/listings?category=SHEEP`);
    for (const body of [page.body, list.body]) expect(JSON.stringify(body)).not.toContain(a.phone);
    expect(await guest.ok<AdContact>('POST', `/market/listings/${ad.id}/contact`)).toEqual({ phone: a.phone });
    expect((await a.list()).ads[0]).toMatchObject({ views: 1, contacts: 1 });
  });

  it('R-PA-15 l’annonceur donne son prénom et son nom, montrés sur l’annonce et à la plateforme', async () => {
    const a = await new Advertiser().enter();
    for (const over of [{ firstName: undefined }, { lastName: undefined }, { firstName: ' ' }, { lastName: '' }]) expect((await a.send('POST', '', adInput(over))).status, JSON.stringify(over)).toBe(422);
    const { ad } = await a.publish({ firstName: ' Fatou ', lastName: 'Sarrkane' });
    expect(ad).toMatchObject({ firstName: 'Fatou', lastName: 'Sarrkane' });
    expect((await confirm(ad.id)).status).toBe(200);
    expect((await guest.ok('GET', `/market/listings/${ad.id}`)).seller).toBe('Fatou Sarrkane');
    expect((await boss.ok('GET', '/market/admin/sellers?q=sarrkane')).items).toEqual([expect.objectContaining({ name: 'Fatou Sarrkane' })]);
    // Une annonce d'avant n'a pas de nom : elle reste lisible, et le nom se complète en la modifiant.
    await database.prisma.classifiedAd.update({ where: { id: ad.id }, data: { firstName: '', lastName: '' } });
    expect((await guest.ok('GET', `/market/listings/${ad.id}`)).seller).toBe('');
    const mine = (await a.send('GET', '')).body.ads[0];
    const edited = await a.send('PATCH', `/${ad.id}`, { firstName: 'Fatou', lastName: 'Diop' }, { 'if-match': `"${mine.meta.version}"` });
    expect(edited.status).toBe(200);
    expect((await guest.ok('GET', `/market/listings/${ad.id}`)).seller).toBe('Fatou Diop');
  });

  it('R-PA-7 vendue, elle reste affichée quelques jours sans numéro ; retirée, elle disparaît', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish();
    await confirm(ad.id);
    const decide = (decision: string) => a.send('POST', `/${ad.id}/decision`, { decision });
    expect((await decide('SOLD')).body.ad.state).toBe('SOLD');
    expect((await seen(ad.id)).body.sold).toBe(true);
    expect((await guest.post(`/market/listings/${ad.id}/contact`)).status).toBe(409);
    await database.prisma.classifiedAd.update({ where: { id: ad.id }, data: { soldAt: new Date(Date.now() - 4 * 86_400_000) } });
    expect((await seen(ad.id)).status).toBe(404);
    expect((await decide('OPEN')).body.ad.state).toBe('ONLINE');
    expect((await decide('WITHDRAWN')).body.ad.state).toBe('WITHDRAWN');
    expect((await seen(ad.id)).status).toBe(404);
    expect((await a.send('POST', `/${ad.id}/extend`, { months: 1, expectedAmountMinor: 1000 })).status).toBe(409);
  });

  it('R-PA-8 l’annonceur est prévenu sur WhatsApp : en ligne, refus, et un seul rappel avant la fin', async () => {
    await settings({ siteUrl: 'https://annonces.test/marche/' });
    const a = await new Advertiser().enter();
    const { ad } = await a.publish({ title: 'Lapin géant' });
    await boss.ok('POST', `/market/admin/payments/${(await paymentOf(ad.id)).id}/refuse`, { reason: 'Montant incomplet' });
    await expect.poll(() => inbox(a.phone), { timeout: 5000 }).toContainEqual(expect.stringContaining('Motif : Montant incomplet. https://annonces.test/marche/mes-annonces'));
    await a.send('POST', `/${ad.id}/extend`, { months: 1, expectedAmountMinor: 1000 });
    await confirm(ad.id);
    await expect.poll(() => inbox(a.phone), { timeout: 5000 }).toContainEqual(expect.stringMatching(new RegExp(`« Lapin géant » est en ligne jusqu’au .* https://annonces.test/marche/annonces/${ad.id}`)));
    const reminders = () => database.prisma.adMessage.findMany({ where: { adId: ad.id, dedupeKey: { startsWith: 'reminder:' } } });
    expect(await reminders()).toHaveLength(0);
    await endOn(ad.id, addDays(today, 3));
    await expect.poll(async () => (await reminders()).length, { timeout: 5000 }).toBe(1);
    // La nuit, le rappel attend le matin : on l'avance.
    await database.prisma.adMessage.updateMany({ where: { adId: ad.id, status: 'PENDING' }, data: { nextAttemptAt: new Date() } });
    await expect.poll(() => inbox(a.phone), { timeout: 5000 }).toContainEqual(expect.stringContaining('Vous pouvez la prolonger'));
    await new Promise((ok) => setTimeout(ok, 800));
    expect(await reminders()).toHaveLength(1);
  });

  it('R-PA-9 seule la plateforme administre ; elle retire une annonce et bloque un numéro', async () => {
    const farm = (await newFarm()).c;
    for (const path of ['overview', 'payments', 'listings', 'reports', 'messages', 'settings', 'phones', 'categories', 'sellers', 'payments/history']) {
      expect((await farm.get(`/market/admin/${path}`)).status, path).toBe(403);
      expect((await boss.get(`/market/admin/${path}`)).status, path).toBe(200);
    }
    expect((await farm.ok<MarketSession>('GET', '/market/session')).admin).toBe(false);
    expect((await boss.ok<MarketSession>('GET', '/market/session')).admin).toBe(true);

    const a = await new Advertiser().enter();
    const one = (await a.publish()).ad;
    const two = (await a.publish()).ad;
    await confirm(one.id);
    const blocked = await boss.ok<AdminAd>('POST', `/market/admin/listings/${one.id}/block`, { blocked: true, reason: 'Photo trompeuse' });
    expect(blocked).toMatchObject({ state: 'BLOCKED', reason: 'Photo trompeuse' });
    expect(blocked.history.map((h) => [h.action, h.by])).toEqual([['BLOCKED', 'Équipe Test'], ['PUBLISHED', 'Équipe Test'], ['REQUESTED', 'Annonceur'], ['CREATED', 'Annonceur']]);
    expect((await seen(one.id)).status).toBe(404);
    expect((await a.send('POST', `/${one.id}/decision`, { decision: 'OPEN' })).status).toBe(409);
    expect((await boss.ok<AdminAd>('POST', `/market/admin/listings/${one.id}/block`, { blocked: false })).state).toBe('ONLINE');

    expect((await boss.ok<BlockedPhoneRow[]>('POST', '/market/admin/phones/block', { phone: a.tel, reason: 'Arnaque signalée' }))[0]).toMatchObject({ phone: a.phone, by: 'Équipe Test' });
    expect((await a.send('POST', '', adInput())).status).toBe(403);
    expect((await guest.post('/market/access/code', { phone: a.tel })).status).toBe(403);
    expect((await a.list()).ads.map((x) => x.state)).toEqual(['BLOCKED', 'BLOCKED']);
    expect(await paymentOf(two.id)).toBeUndefined();
    await boss.ok('POST', '/market/admin/phones/unblock', { phone: a.tel });
    expect((await a.send('POST', '', adInput())).status).toBe(201);
  });

  it('R-PA-10 un visiteur signale une annonce ou écrit ; l’équipe traite', async () => {
    const a = await new Advertiser().enter();
    const { ad } = await a.publish();
    expect((await guest.post(`/market/listings/${ad.id}/report`, { reason: 'SCAM' })).status).toBe(404);
    await confirm(ad.id);
    await guest.ok('POST', `/market/listings/${ad.id}/report`, { reason: 'SCAM', body: 'Demande un acompte' });
    const report = (await boss.ok<AdminReport[]>('GET', '/market/admin/reports')).find((r) => r.ad.id === ad.id)!;
    expect(report).toMatchObject({ reason: 'SCAM', handled: false, ad: { phone: a.phone, state: 'ONLINE' } });
    const before = await boss.ok<AdminMarketOverview>('GET', '/market/admin/overview');
    expect(before.reports).toBeGreaterThan(0);
    await boss.ok('POST', `/market/admin/reports/${report.id}/handle`);
    expect((await boss.post(`/market/admin/reports/${report.id}/handle`)).status).toBe(404);
    await guest.ok('POST', '/market/messages', { name: 'Fatou', phone: phone(), subject: 'Autre chose', body: 'Bonjour' });
    const message = (await boss.ok<AdminMessage[]>('GET', '/market/admin/messages'))[0]!;
    expect((await boss.ok<AdminMessage[]>('POST', `/market/admin/messages/${message.id}/handle`)).find((m) => m.id === message.id)!.handled).toBe(true);
  });

  it('R-PA-11 le tableau de bord compte l’argent, les annonces, les vendeurs, les vues et les contacts', async () => {
    const overview = (period = '') => boss.ok<AdminMarketOverview>('GET', `/market/admin/overview${period && `?period=${period}`}`);
    const before = await overview('week');
    const a = await new Advertiser().enter();
    const { ad } = await a.publish({ title: 'Couveuse 60 œufs', categoryCode: 'EQUIPMENT', months: 3, expectedAmountMinor: 3000 });
    const { ad: refused } = await a.publish({ title: 'Mangeoires', categoryCode: 'EQUIPMENT' });
    expect((await overview('week')).pendingMinor).toBe(before.pendingMinor + 4000);
    await confirm(ad.id);
    await boss.ok('POST', `/market/admin/payments/${(await paymentOf(refused.id)).id}/refuse`, { reason: 'Aucun paiement reçu' });
    await seen(ad.id);
    await seen(ad.id);
    await guest.ok('POST', `/market/listings/${ad.id}/contact`);

    const after = await overview('week');
    const grown = Object.fromEntries(Object.entries(after.totals).map(([k, v]) => [k, v.now - before.totals[k as 'ads'].now]));
    expect(grown).toEqual({ cashed: 3000, ads: 2, sellers: 1, views: 2, contacts: 1 });
    expect(after.points).toHaveLength(7);
    expect(after.points.at(-1)).toMatchObject({ at: today });
    expect(after.points.reduce((sum, p) => sum + p.cashed, 0)).toBe(after.totals.cashed.now);
    const of = (o: AdminMarketOverview) => o.categories.find((c) => c.code === 'EQUIPMENT')!;
    expect(of(after).online - of(before).online).toBe(1);
    expect(of(after).cashed - of(before).cashed).toBe(3000);
    expect(after.states.reduce((sum, s) => sum + s.count, 0)).toBe(await database.prisma.classifiedAd.count());
    expect(after.activity[0]).toMatchObject({ action: 'REFUSED', by: 'Équipe Test', number: refused.number });
    expect((await overview()).points).toHaveLength(30);
    const year = await overview('year');
    expect([year.points.length, year.points.at(-1)!.at]).toEqual([12, today.slice(0, 7)]);
    expect((await boss.get('/market/admin/overview?period=siecle')).status).toBe(422);

    const sellers = (query: string) => boss.ok<Page<AdminSeller>>('GET', `/market/admin/sellers?${query}`);
    expect((await sellers(`q=${a.tel}`)).items).toMatchObject([{ phone: a.phone, ads: 2, online: 1, paidMinor: 3000, views: 2, contacts: 1, blocked: false }]);
    expect((await sellers('sort=paid&q=couveuse')).items.map((s) => s.phone)).toContain(a.phone);
    expect((await boss.get('/market/admin/sellers?sort=x')).status).toBe(422);

    const history = (query: string) => boss.ok<AdPaymentHistory>('GET', `/market/admin/payments/history?q=${a.tel}${query}`);
    expect(await history('')).toMatchObject({ total: 2, cashedMinor: 3000 });
    expect((await history('&status=REFUSED')).items).toMatchObject([{ adNumber: refused.number, amountMinor: 1000, reason: 'Aucun paiement reçu', by: 'Équipe Test' }]);
    expect((await boss.get('/market/admin/payments/history?status=PENDING')).status).toBe(422);
  });

  it('publie avec photos, cherche, filtre, corrige et refuse une version dépassée', async () => {
    const a = await new Advertiser().enter();
    const photo = async () => (await a.send('POST', '/photos', { mime: 'image/png', data: PNG })).body.id as string;
    expect((await a.send('POST', '/photos', { mime: 'image/jpeg', data: PNG })).status).toBe(422);
    const [p1, p2] = [await photo(), await photo()];
    const city = `Ville${a.tel}`;
    const { ad } = await a.publish({ title: 'Œufs à couver', categoryCode: 'EGGS', priceMinor: 250, city, photos: [p2, p1] });
    await confirm(ad.id);
    expect((await seen(ad.id)).body.photos).toEqual([p2, p1]);
    const img = await fetch(`${inject('apiBase')}/market/photos/${p1}`);
    expect([img.status, img.headers.get('content-type')]).toEqual([200, 'image/webp']);
    const find = async (query: string) => (await guest.ok<AdPage>('GET', `/market/listings?${query}`)).items.map((i) => i.id);
    expect(await find(`q=${encodeURIComponent(`oeufs ${city}`)}`)).toEqual([ad.id]);
    expect(await find(`q=${city}&max=200`)).toEqual([]);
    expect(await find(`q=${city}&region=Dakar`)).toEqual([]);
    expect((await guest.get('/market/listings?sort=nimporte')).status).toBe(422);
    const version = (await a.list()).ads[0]!.meta.version;
    const edited = await a.send('PATCH', `/${ad.id}`, { priceMinor: 200, photos: [p1] }, { 'if-match': `"${version}"` });
    expect(edited.body.ad).toMatchObject({ priceMinor: 200, photos: [p1], state: 'ONLINE' });
    expect((await a.send('PATCH', `/${ad.id}`, { priceMinor: 100 }, { 'if-match': `"${version}"` })).status).toBe(412);
    const other = await a.publish({ city });
    await confirm(other.ad.id);
    expect((await seen(ad.id)).body.sameSeller.map((x) => x.id)).toEqual([other.ad.id]);
    const found = await boss.ok<Page<AdminAd>>('GET', `/market/admin/listings?q=${ad.number}`);
    expect(found.items.map((x) => x.id)).toContain(ad.id);
    expect((await boss.ok<Page<AdminAd>>('GET', `/market/admin/listings?state=ONLINE&q=${city}`)).total).toBe(2);
  });

  it('règle le paiement et les catégories depuis l’administration', async () => {
    const saved = await settings({ paymentPhone: '77 123 45 67', paymentInfo: 'Wave ou Orange Money', paymentLink: 'https://pay.wave.com/m/M_test/c/sn' });
    expect(saved).toMatchObject({ paymentPhone: '+221771234567', meta: { updatedBy: { name: 'Équipe Test' } } });
    expect((await (await new Advertiser().enter()).list()).guide).toMatchObject({ phone: '+221771234567', info: 'Wave ou Orange Money', link: 'https://pay.wave.com/m/M_test/c/sn' });
    const { meta, ...current } = saved;
    expect((await boss.patch('/market/admin/settings', { ...current, contactPhone: '', paymentLink: 'javascript:alert(1)' }, { 'if-match': `"${meta.version}"` })).status).toBe(422);
    expect((await boss.patch('/market/admin/settings', { monthlyMinor: -1 })).status).toBe(422);
    const label = `Dindes ${n++}`;
    const added = (await boss.ok<AdminCategory[]>('POST', '/market/admin/categories', { label, labelAr: '', color: 'sun', art: 'incubator', active: true })).find((c) => c.label === label)!;
    expect((await boss.post('/market/admin/categories', { label, labelAr: '', color: 'sun', art: 'hen', active: true })).status).toBe(409);
    expect(added).toMatchObject({ art: 'incubator', online: 0, total: 0 });
    const shown = async () => (await guest.ok<MarketConfig>('GET', '/market/config')).categories.map((c) => c.code);
    const codes = (await boss.ok<AdminCategory[]>('GET', '/market/admin/categories')).map((c) => c.code);
    expect(codes).toContain('EQUIPMENT');
    const first = [added.code, ...codes.filter((c) => c !== added.code)];
    expect((await boss.ok<AdminCategory[]>('POST', '/market/admin/categories/order', { codes: first })).map((c) => c.code)).toEqual(first);
    expect((await shown())[0]).toBe(added.code);
    expect((await boss.post('/market/admin/categories/order', { codes: first.slice(1) })).status, 'liste incomplète').toBe(409);
    expect((await boss.post('/market/admin/categories/order', { codes: [...first.slice(1), first[1]!] })).status, 'code en double').toBe(409);
    await boss.ok('POST', '/market/admin/categories', { code: added.code, label, labelAr: '', color: 'sun', art: 'incubator', active: false });
    expect(await shown()).not.toContain(added.code);
  });

  it('un mot de passe oublié se change avec un code WhatsApp, sans dire si le compte existe', async () => {
    const tel = phone();
    const reset = (body: object) => guest.post('/auth/market/reset-password', { phone: tel, password: 'nouveaupasse1', ...body });
    await new Client().ok('POST', '/auth/register', { farmName: 'Ferme', fullName: uniqueEmail('x'), identifier: tel, password: PASSWORD, countryCode: 'SN', acceptTerms: true });
    expect((await guest.post('/auth/market/phone-code', { phone: phone(), purpose: 'RESET' })).status).toBe(200);
    expect((await guest.post('/auth/market/phone-code', { phone: tel, purpose: 'RESET' })).status).toBe(200);
    await expect.poll(() => codeOf(e164(tel)), { timeout: 5000 }).toBeTruthy();
    expect((await reset({ code: await codeOf(e164(tel)) })).status).toBe(200);
    expect((await guest.post('/auth/market/login', { identifier: tel, password: PASSWORD })).status).toBe(401);
    expect((await guest.post('/auth/market/login', { identifier: tel, password: 'nouveaupasse1' })).status).toBe(200);
  });

  it('R-PA-14 une photo va dans le stockage de fichiers, et une panne ne la perd pas', async () => {
    const s3 = inject('s3Url');
    const row = (id: string) => database.prisma.adPhoto.findUniqueOrThrow({ where: { id }, select: { data: true, storageKey: true } });
    const shown = async (id: string) => { const r = await fetch(`${guest.base}/market/photos/${id}`); return { status: r.status, type: r.headers.get('content-type'), data: Buffer.from(await r.arrayBuffer()).toString('base64') }; };
    const seller = await new Advertiser().enter();
    const send = async () => (await seller.send('POST', '/photos', { mime: 'image/png', data: PNG })).body.id as string;

    const stored = await send();
    expect(await row(stored)).toEqual({ data: null, storageKey: `ad-photos/${stored}` });
    expect(await (await fetch(`${s3}/keys`)).json()).toContain(`/photos/ad-photos/${stored}`);
    const kept = await shown(stored);
    expect(kept).toMatchObject({ status: 200, type: 'image/webp' });

    await fetch(`${s3}/down`, { method: 'POST' });
    let late: string;
    try {
      late = await send();
      expect((await row(late)).storageKey).toBeNull();
      expect(await shown(late)).toMatchObject({ status: 200, data: kept.data });
      expect((await shown(stored)).status).toBe(503);
    } finally {
      await fetch(`${s3}/up`, { method: 'POST' });
    }
    // Au retour, elle part d'elle-même, comme une photo d'avant le stockage.
    await expect.poll(async () => (await row(late)).storageKey, { timeout: 10_000 }).toBe(`ad-photos/${late}`);
    expect(await shown(late)).toMatchObject({ status: 200, data: kept.data });
  });

  it('R-PA-16 une photo est réduite, sans ses données cachées, et refusée si elle porte un virus', async () => {
    const seller = await new Advertiser().enter();
    const send = (data: Buffer, mime = 'image/jpeg') => seller.send('POST', '/photos', { mime, data: data.toString('base64') });
    // Photo de téléphone tenue debout : couchée dans le fichier, avec un sens de lecture et un lieu.
    const noise = Buffer.from(Array.from({ length: 40 * 30 * 3 }, (_, i) => (i * 7919) % 256));
    const taken = await sharp(noise, { raw: { width: 40, height: 30, channels: 3 } }).resize(2000, 1500).withExif({ IFD0: { Copyright: 'secret-exif' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '14/1 41/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg({ quality: 90 }).toBuffer();
    expect((await sharp(taken).metadata()).exif).toBeDefined();
    const { status, body } = await send(Buffer.concat([taken, Buffer.from('<script>caché</script>')]));
    expect(status).toBe(201);
    const kept = Buffer.from(await (await fetch(`${guest.base}/market/photos/${body.id}`)).arrayBuffer());
    const seen = await sharp(kept).metadata();
    expect([seen.format, seen.width, seen.height, seen.exif, seen.orientation]).toEqual(['webp', 960, 1280, undefined, undefined]);
    expect(kept.length).toBeLessThan(taken.length);
    expect(kept.includes('caché')).toBe(false);

    const count = () => database.prisma.adPhoto.count({ where: { phone: seller.phone } });
    const before = await count();
    const infected = await send(Buffer.concat([taken, Buffer.from(EICAR)]));
    expect([infected.status, infected.body.detail]).toEqual([422, 'Cette photo contient un virus : nous ne l’avons pas gardée']);
    expect((await send(Buffer.concat([taken, Buffer.from(SCAN_FAILS)]))).status, 'sans analyse, rien n’est gardé').toBe(503);
    expect((await send(taken.subarray(0, 3000))).status, 'image coupée').toBe(422);
    const huge = await sharp({ create: { width: 6000, height: 6000, channels: 3, background: '#fff' } }).png().toBuffer();
    expect((await send(huge, 'image/png')).status, 'image géante').toBe(422);
    expect(await count()).toBe(before);
  });

  it('R-PA-13 en arabe : catégories, erreurs et messages WhatsApp', async () => {
    const arabic = { 'x-language': 'ar' };
    const { categories } = await guest.ok<MarketConfig>('GET', '/market/config');
    expect(categories.find((c) => c.code === 'SHEEP')!.labelAr).toBe('أغنام');

    const tel = phone();
    await guest.ok('POST', '/market/access/code', { phone: tel }, arabic);
    expect((await inbox(e164(tel))).at(-1)).toContain('دارال بي: رمزك هو');
    expect((await guest.post('/market/access/code', { phone: tel }, arabic)).body.detail).toContain('انتظر دقيقة');
    const access = await guest.ok<AdAccess>('POST', '/market/access', { phone: tel, code: await codeOf(e164(tel)) }, arabic);
    const headers = { ...arabic, 'x-advertiser-token': access.token };

    const wrong = adInput({ expectedAmountMinor: 5 });
    expect((await guest.post('/market/my-listings', wrong, headers)).body.detail).toContain('تغيّر السعر');
    expect((await guest.post('/market/my-listings', wrong, { 'x-advertiser-token': access.token })).body.detail).toContain('Le prix a changé');

    const { ad } = await guest.ok<MyAdResult>('POST', '/market/my-listings', adInput({ title: 'خروف للبيع' }), headers);
    // L'administration lit le site en français : le vendeur reçoit quand même son message en arabe.
    expect((await confirm(ad.id)).status).toBeLessThan(300);
    await expect.poll(async () => (await inbox(e164(tel))).at(-1), { timeout: 10_000 }).toMatch(/إعلانك منشور على الموقع.*خروف للبيع.* حتى \d/);
    const found = await guest.ok<AdPage>('GET', `/market/listings?q=${encodeURIComponent('أغنام خروف')}`);
    expect(found.items.map((i) => i.id)).toEqual([ad.id]);

    // Revenu en français, il reçoit la suite en français.
    await database.prisma.phoneCode.updateMany({ where: { phone: e164(tel) }, data: { createdAt: new Date(Date.now() - 120_000) } });
    await guest.ok('POST', '/market/access/code', { phone: tel });
    await guest.ok('POST', '/market/access', { phone: tel, code: await codeOf(e164(tel)) });
    expect((await database.prisma.classifiedAd.findUniqueOrThrow({ where: { id: ad.id } })).language).toBe('fr');
  });

  it('R-PA-13 chaque message d’erreur du site a sa traduction', () => {
    const src = join(import.meta.dirname, '../src');
    const market = readdirSync(join(src, 'modules/market'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join('modules/market', f));
    const code = [...market, 'modules/identity/application/phone-code.service.ts', 'modules/whatsapp/whatsapp.service.ts'].map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
    const messages = [
      ...[...code.matchAll(/(?:conflict|unprocessable)\('\w+', ['`]([^'`]+)['`]/g), ...code.matchAll(/DomainError\(\d+, '\w+', ['`]([^'`]+)['`]/g)].map((m) => m[1]!),
      ...[...code.matchAll(/notFound\('([^']+)'\)/g)].map((m) => `${m[1]} introuvable`),
    ].map((m) => m.replace('${MARKET_NAME}', 'Daaral Bi').replace(/\$\{\w+\}/g, '7'));
    expect(messages.length).toBeGreaterThan(30);
    expect(messages.filter((m) => problemText(m, 'ar') === m)).toEqual([]);
  });
});
