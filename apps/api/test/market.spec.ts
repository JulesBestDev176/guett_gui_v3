import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { AdminMarketOverview, ListingPage, ListingPublic, MarketConfig, MarketOrderView, MarketSession, Me, PlatformFarmPage, SellerListing, SellerOrder, SellerShop, SellerStats, ShopPublic } from '@guettgui/contracts';
import { randomUUID } from 'node:crypto';
import { addMember, Client, newFarm, production, uniqueEmail } from './client';
import { connectTestDatabase } from './support-database';

const PASSWORD = 'motdepasse1';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let n = 0;
const phone = () => `77${String(1_000_000 + Math.floor(Math.random() * 8_000_000) + n++).slice(0, 7)}`;
const shopInput = (over: object = {}) => ({ name: `Ferme ${uniqueEmail('x').split('@')[0]}`, city: 'Mbour', region: 'Thiès', phone: phone(), color: 'lemon', art: 'rooster', ...over });
const listing = (over: object = {}) => ({ title: 'Coq Goliath', detail: '3 mois', about: '', categoryCode: 'POULTRY', priceMinor: 12000, stock: 5, color: 'sun', art: 'rooster', photos: [], ...over });

/** Compte créé depuis la boutique, sans élevage. */
async function buyer(fullName = 'Fatou Mbaye') {
  const c = new Client();
  const identifier = uniqueEmail('client');
  c.token = (await c.ok<{ accessToken: string }>('POST', '/auth/market/register', { fullName, identifier, password: PASSWORD, acceptTerms: true })).accessToken;
  return { c, identifier };
}
/** Vendeur de boutique seule. */
async function seller(over: object = {}) {
  const { c, identifier } = await buyer('Awa Sarr');
  const session = await c.ok<MarketSession>('POST', '/market/shop', shopInput(over));
  c.token = (await c.ok<{ accessToken: string }>('POST', '/auth/market/refresh')).accessToken;
  const shop = await c.ok<SellerShop>('GET', '/market/shop');
  return { c, identifier, session, shop };
}
/** Dernier code reçu sur WhatsApp par ce numéro. */
async function codeOf(to: string): Promise<string | undefined> {
  const sent = (await (await fetch(`${inject('relayioUrl')}/sent`)).json()) as Array<{ to: string; text: string }>;
  return sent.filter((m) => m.to === to).at(-1)?.text.match(/\d{6}/)?.[0];
}
const order = (shopId: string, lines: Array<{ listingId: string; quantity: number }>, expectedTotalMinor: number, over: object = {}, part: object = {}) =>
  ({ customerName: 'Modou Gaye', phone: phone(), paymentCode: 'CASH', orders: [{ shopId, zoneId: null, expectedTotalMinor, lines, ...part }], ...over });

/** Boutique en ligne (ADR 0015). */
describe('Boutique en ligne', () => {
  let boss: Client;
  let database: Awaited<ReturnType<typeof connectTestDatabase>>;
  const guest = new Client();

  beforeAll(async () => {
    database = await connectTestDatabase();
    // Compte de plateforme sans élevage : le droit vient de PLATFORM_ADMINS, pas d'un rôle.
    boss = new Client();
    const identifier = '77 000 00 01';
    await boss.ok('POST', '/auth/market/phone-code', { phone: identifier, purpose: 'REGISTER' });
    boss.token = (await boss.ok('POST', '/auth/market/register', { identifier, password: PASSWORD, fullName: 'Équipe Test', code: await codeOf('+221770000001'), acceptTerms: true })).accessToken;
  });
  afterAll(() => database.close());

  it('R-BT-1 un acheteur a un compte sans élevage et n’atteint aucune donnée de gestion', async () => {
    const { c, identifier } = await buyer();
    expect(await c.ok<MarketSession>('GET', '/market/session')).toMatchObject({ user: { fullName: 'Fatou Mbaye' }, farm: null, shop: null, admin: false });
    for (const path of ['/me', '/breeds', '/customers', '/market/shop', '/market/admin/overview']) expect((await c.get(path)).status, path).toBe(403);
    expect((await new Client().post('/auth/login', { identifier, password: PASSWORD })).status).toBe(401);
    expect((await c.post('/auth/refresh')).status).toBe(401);
    expect((await c.post('/auth/market/refresh')).status).toBe(200);
    expect((await new Client().get('/market/session')).status).toBe(401);
  });

  it('R-BT-11 un téléphone n’ouvre un compte qu’avec le code WhatsApp, à usage unique et essais comptés', async () => {
    const c = new Client();
    const tel = phone();
    const e164 = `+221${tel}`;
    const register = (code?: string) => c.post('/auth/market/register', { fullName: 'Rama Diallo', identifier: tel, password: PASSWORD, code, acceptTerms: true });
    const ask = (purpose: string, p = tel) => c.post('/auth/market/phone-code', { phone: p, purpose });
    /** Comme si le délai entre deux envois était passé. */
    const later = () => database.prisma.phoneCode.updateMany({ where: { phone: e164 }, data: { createdAt: new Date(Date.now() - 120_000) } });
    expect((await guest.ok<MarketConfig>('GET', '/market/config')).phoneCodes).toBe(true);
    expect((await register()).status).toBe(422);
    expect((await ask('REGISTER')).body).toEqual({ sent: true, expiresInMinutes: 10, resendInSeconds: 60 });
    expect((await ask('REGISTER')).status).toBe(429);
    const old = (await codeOf(e164))!;
    const wrong = old === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) expect((await register(wrong)).status).toBe(422);
    expect((await register(old)).status, 'cinq essais ratés ferment le code').toBe(422);
    await later();
    await ask('REGISTER');
    const code = (await codeOf(e164))!;
    const both = await Promise.all([register(code), register(code)]);
    expect(both.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await ask('REGISTER')).status).toBe(409);

    // Mot de passe oublié : même réponse pour un numéro inconnu, et les autres sessions se ferment.
    await later();
    expect((await ask('RESET')).status).toBe(200);
    const unknown = phone();
    expect((await ask('RESET', unknown)).status).toBe(200);
    await expect.poll(() => codeOf(e164)).not.toBe(code);
    expect(await codeOf(`+221${unknown}`)).toBeUndefined();
    const old2 = c.cookie;
    expect((await c.post('/auth/market/reset-password', { phone: tel, code: await codeOf(e164), password: 'nouveaumotdepasse' })).status).toBe(200);
    expect((await c.post('/auth/market/reset-password', { phone: tel, code: await codeOf(e164), password: 'encoreunautre' })).status).toBe(422);
    const stale = new Client();
    stale.cookie = old2;
    expect((await stale.post('/auth/market/refresh')).status).toBe(401);
    expect((await new Client().post('/auth/market/login', { identifier: tel, password: 'nouveaumotdepasse' })).status).toBe(200);

    // Relayio en panne : erreur claire, et l'on peut redemander aussitôt.
    const down = `77${Math.floor(100 + Math.random() * 899)}0000`;
    expect((await ask('REGISTER', down)).status).toBe(503);
    expect((await ask('REGISTER', down)).status).toBe(503);
  });

  it('R-BT-2 une boutique seule n’ouvre l’application, et son essai, qu’à la première connexion', async () => {
    const { c, identifier, session } = await seller();
    expect(session.farm).toMatchObject({ marketOnly: true, canSell: true });
    expect((await c.get('/me')).status).toBe(403);
    expect((await c.get('/breeds')).status).toBe(403);
    expect((await c.post('/auth/refresh')).status).toBe(401);
    expect(await c.ok('GET', '/market/shop/suggestions')).toEqual([]);
    expect(await database.prisma.subscription.count({ where: { farmId: session.farm!.id } })).toBe(0);
    const listed = await boss.ok<PlatformFarmPage>('GET', `/platform/farms?q=${encodeURIComponent(session.farm!.name)}`);
    expect(listed.total).toBe(0);

    const app = new Client();
    app.token = (await app.ok('POST', '/auth/login', { identifier, password: PASSWORD })).accessToken;
    expect((await app.ok<Me>('GET', '/me')).subscription).toMatchObject({ kind: 'TRIAL', writable: true });
    expect((await c.ok<SellerShop>('GET', '/market/shop')).linked).toBe(true);
  });

  it('R-BT-3 un élevage a une seule boutique, visible tout de suite, vérifiée ensuite, cachée si suspendue', async () => {
    const { c, me } = await newFarm();
    const opened = await c.ok<MarketSession>('POST', '/market/shop', shopInput({ name: 'Bergerie d’Élimane' }));
    expect(opened).toMatchObject({ farm: { id: me.farm.id, marketOnly: false }, shop: { name: 'Bergerie d’Élimane' } });
    expect((await c.post('/market/shop', shopInput())).status).toBe(409);
    const slug = opened.shop!.slug;
    expect(slug).toMatch(/^bergerie-d-elimane/);
    expect(await guest.ok<ShopPublic>('GET', `/market/shops/${slug}`)).toMatchObject({ verified: false, rating: null, reviews: 0 });

    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing());
    await boss.ok('POST', `/market/admin/shops/${opened.shop!.id}/review`, { verified: true });
    expect((await guest.ok<ShopPublic>('GET', `/market/shops/${slug}`)).verified).toBe(true);
    for (const list of ['shops', 'listings', 'orders']) expect((await boss.get(`/market/admin/${list}?q=a&q=b`)).status, list).toBe(200);
    await boss.ok('POST', `/market/admin/shops/${opened.shop!.id}/suspend`, { reason: 'Contrôle en cours' });
    expect((await guest.get(`/market/shops/${slug}`)).status).toBe(404);
    expect((await guest.get(`/market/listings/${l.id}`)).status).toBe(404);
    expect((await guest.post('/market/orders', order(opened.shop!.id, [{ listingId: l.id, quantity: 1 }], 12000))).status).toBe(422);
    expect((await c.ok<SellerShop>('GET', '/market/shop')).suspendedReason).toBe('Contrôle en cours');
    await boss.ok('POST', `/market/admin/shops/${opened.shop!.id}/resume`);
    expect((await guest.get(`/market/shops/${slug}`)).status).toBe(200);
  });

  it('un collaborateur en lecture seule ne tient pas la boutique, et un élevage ne touche pas à celle d’un autre', async () => {
    const { c } = await newFarm();
    const viewer = await addMember(c, 'VIEWER');
    expect((await viewer.c.post('/market/shop', shopInput())).status).toBe(403);
    await c.ok('POST', '/market/shop', shopInput());
    expect((await viewer.c.get('/market/shop')).status).toBe(200);
    expect((await viewer.c.post('/market/shop/listings', listing())).status).toBe(403);
    const other = await seller();
    const l = await other.c.ok<SellerListing>('POST', '/market/shop/listings', listing());
    expect((await c.patch(`/market/shop/listings/${l.id}`, { priceMinor: 1 })).status).toBe(404);
    expect((await c.post(`/market/shop/listings/${l.id}/stock`, { delta: 1 })).status).toBe(404);
    expect((await c.post(`/market/shop/listings/${l.id}/status`, { status: 'HIDDEN' })).status).toBe(404);
  });

  it('le catalogue cherche sans accents, filtre et trie ; une annonce masquée n’y est plus', async () => {
    const { c, shop } = await seller({ name: 'Couvoir Zébulon', city: 'Kaolack', region: 'Kaolack' });
    const eggs = await c.ok<SellerListing>('POST', '/market/shop/listings', listing({ title: 'Œufs à couver', detail: 'Goliath', categoryCode: 'EGGS', priceMinor: 500 }));
    await c.ok('POST', '/market/shop/listings', listing({ title: 'Pintade', priceMinor: 7000, stock: 0 }));
    const find = (qs: string) => guest.ok<ListingPage>('GET', `/market/listings?${qs}`);
    expect((await find('q=zebulon oeuf')).items.map((l) => l.id)).toEqual([eggs.id]);
    expect((await find('q=zebulon&sort=price-desc')).items.map((l) => l.title)).toEqual(['Pintade', 'Œufs à couver']);
    expect((await find('q=zebulon&inStock=true')).total).toBe(1);
    expect((await find('q=zebulon&max=600')).total).toBe(1);
    expect((await find('q=zebulon&region=Dakar')).total).toBe(0);
    expect((await guest.get('/market/listings?sort=nimporte')).status).toBe(422);
    expect((await guest.get('/market/listings?region=a&region=b')).status).toBeLessThan(500);
    await c.ok('POST', `/market/shop/listings/${eggs.id}/status`, { status: 'HIDDEN' });
    expect((await find('q=zebulon oeuf')).total).toBe(0);
    await c.ok('PATCH', '/market/shop', { name: 'Couvoir Yakaar' }, { 'If-Match': String(shop.meta.version) });
    expect((await find('q=yakaar')).total).toBe(1);
    expect((await c.patch('/market/shop', { name: 'Trop tard' }, { 'If-Match': String(shop.meta.version) })).status).toBe(412);
    const config = await guest.ok<MarketConfig>('GET', '/market/config');
    expect(config).toMatchObject({ country: { phonePrefix: '+221' }, currency: { minorUnits: 0 } });
    expect(config.regions).toContain('Thiès');
  });

  it('les photos sont vérifiées, gardées à l’ordre choisi et servies au public', async () => {
    const { c } = await seller();
    expect((await c.post('/market/shop/photos', { mime: 'image/jpeg', data: PNG })).status).toBe(422);
    const [a, b] = [await c.ok('POST', '/market/shop/photos', { mime: 'image/png', data: PNG }), await c.ok('POST', '/market/shop/photos', { mime: 'image/png', data: PNG })];
    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing({ photos: [b.id, a.id] }));
    expect(l.photos).toEqual([b.id, a.id]);
    expect((await c.ok<SellerListing>('PATCH', `/market/shop/listings/${l.id}`, { photos: [a.id] })).photos).toEqual([a.id]);
    const other = await seller();
    expect((await other.c.post('/market/shop/listings', listing({ photos: [a.id] }))).status).toBe(422);
    const r = await fetch(`${guest.base}/market/photos/${a.id}`);
    expect([r.status, r.headers.get('content-type'), r.headers.get('cache-control')]).toEqual([200, 'image/png', 'public, max-age=31536000, immutable']);
    expect(Buffer.from(await r.arrayBuffer()).toString('base64')).toBe(PNG);
  });

  it('R-BT-4 une commande par boutique, prix figés, sans doublon au rejeu', async () => {
    const [x, y] = [await seller(), await seller()];
    const zone = (await x.c.ok<SellerShop>('POST', '/market/shop/zones', { name: 'Pikine', feeMinor: 1500, delay: 'le jour même' })).zones[0]!;
    const [a, b] = [await x.c.ok<SellerListing>('POST', '/market/shop/listings', listing()), await y.c.ok<SellerListing>('POST', '/market/shop/listings', listing({ priceMinor: 3000 }))];
    const tel = phone();
    const body = {
      ...order(x.shop.id, [{ listingId: a.id, quantity: 2 }], 25500, { phone: tel, region: 'Dakar', address: 'Près du marché' }, { zoneId: zone.id }),
    };
    body.orders.push({ shopId: y.shop.id, zoneId: null as never, expectedTotalMinor: 3000, lines: [{ listingId: b.id, quantity: 1 }] });
    const key = { 'Idempotency-Key': randomUUID() };
    const [first, second] = await Promise.all([guest.post<MarketOrderView[]>('/market/orders', body, key), guest.post<MarketOrderView[]>('/market/orders', body, key)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.map((o) => o.code).sort()).toEqual(first.body.map((o) => o.code).sort());
    expect(first.body).toHaveLength(2);
    expect(first.body.find((o) => o.shop.id === x.shop.id)).toMatchObject({ status: 'PLACED', subtotalMinor: 24000, feeMinor: 1500, totalMinor: 25500, zoneName: 'Pikine' });
    expect((await guest.post('/market/orders', { ...body, phone: phone() }, key)).status).toBe(409);
    expect((await guest.post('/market/orders', body, { 'Idempotency-Key': '' })).status).toBe(400);

    // Le vendeur change son prix : la commande passée ne bouge pas, une nouvelle à l'ancien prix est refusée.
    await x.c.ok('PATCH', `/market/shop/listings/${a.id}`, { priceMinor: 15000 });
    expect((await x.c.ok<SellerOrder[]>('GET', '/market/shop/orders'))[0]!.totalMinor).toBe(25500);
    expect((await guest.post('/market/orders', order(x.shop.id, [{ listingId: a.id, quantity: 1 }], 12000))).status).toBe(409);
    expect((await guest.post('/market/orders', order(x.shop.id, [{ listingId: b.id, quantity: 1 }], 3000))).status).toBe(422);
    expect((await guest.post('/market/orders', order(x.shop.id, [{ listingId: a.id, quantity: 1 }], 15000, { paymentCode: 'WAVE' }))).status).toBe(422);
    // Tout ou rien : la seconde boutique refuse, la première ne garde rien.
    const mixed = order(y.shop.id, [{ listingId: b.id, quantity: 1 }], 3000);
    mixed.orders.push({ shopId: x.shop.id, zoneId: null, expectedTotalMinor: 1, lines: [{ listingId: a.id, quantity: 1 }] });
    expect((await guest.post('/market/orders', mixed)).status).toBe(409);
    expect(await y.c.ok<SellerOrder[]>('GET', '/market/shop/orders')).toHaveLength(1);
  });

  it('R-BT-5 le stock baisse à la confirmation, jamais sous zéro, et revient à l’annulation', async () => {
    const { c, shop } = await seller();
    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing({ stock: 3 }));
    const stock = async () => (await guest.ok<ListingPublic>('GET', `/market/listings/${l.id}`)).stock;
    const place = async () => (await guest.ok<MarketOrderView[]>('POST', '/market/orders', order(shop.id, [{ listingId: l.id, quantity: 2 }], 24000)))[0]!;
    const [a, b] = [await place(), await place()];
    expect(await stock()).toBe(3);
    const done = await Promise.all([a, b].map((o) => c.post(`/market/shop/orders/${o.id}/status`, { status: 'CONFIRMED' })));
    expect(done.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stock()).toBe(1);
    const won = done[0]!.status === 200 ? a : b;
    await c.ok('POST', `/market/shop/orders/${won.id}/status`, { status: 'CANCELLED', reason: 'Animal malade' });
    expect(await stock()).toBe(3);
    expect((await c.post(`/market/shop/listings/${l.id}/stock`, { delta: -4 })).status).toBe(409);
    expect((await guest.post('/market/orders', order(shop.id, [{ listingId: l.id, quantity: 4 }], 48000))).status).toBe(409);
  });

  it('R-BT-6 R-BT-7 R-BT-8 R-BT-9 de la commande à l’avis, avec le numéro et le téléphone', async () => {
    const { c, shop } = await seller();
    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing());
    const empty = await c.ok<SellerStats>('GET', '/market/shop/stats');
    expect(empty.averageOrderMinor).toBeNull();
    const tel = phone();
    const place = async () => (await guest.ok<MarketOrderView[]>('POST', '/market/orders', order(shop.id, [{ listingId: l.id, quantity: 1 }], 12000, { phone: tel })))[0]!;
    const o = await place();
    const access = { code: o.code.toLowerCase(), phone: `+221 ${tel}` };
    expect((await guest.ok<MarketOrderView>('POST', '/market/orders/lookup', access)).id).toBe(o.id);
    expect((await guest.post('/market/orders/lookup', { ...access, phone: phone() })).status).toBe(404);
    expect((await guest.post('/market/orders/review', { ...access, rating: 5 })).status).toBe(409);

    const move = (id: string, status: string) => c.post<SellerOrder>(`/market/shop/orders/${id}/status`, { status });
    expect((await move(o.id, 'DELIVERED')).status).toBe(409);
    for (const status of ['CONFIRMED', 'READY']) expect((await move(o.id, status)).status).toBe(200);
    expect((await guest.post('/market/orders/cancel', access)).status).toBe(409);
    expect((await move(o.id, 'SHIPPED')).status).toBe(409);
    const delivered = await move(o.id, 'DELIVERED');
    expect(delivered.body.events.map((e) => e.status)).toEqual(['PLACED', 'CONFIRMED', 'READY', 'DELIVERED']);
    expect(delivered.body.meta.updatedBy.name).toBe('Awa');

    expect((await guest.ok<MarketOrderView>('POST', '/market/orders/review', { ...access, rating: 4, body: 'Très bien' })).reviewed).toBe(true);
    expect((await guest.post('/market/orders/review', { ...access, rating: 1 })).status).toBe(409);
    expect(await guest.ok<ShopPublic>('GET', `/market/shops/${shop.slug}`)).toMatchObject({ rating: 4, reviews: 1, lastReviews: [{ authorName: 'Modou', about: 'Coq Goliath' }] });

    const second = await place();
    expect((await guest.ok<MarketOrderView>('POST', '/market/orders/cancel', { code: second.code, phone: tel })).status).toBe('CANCELLED');
    expect((await move(second.id, 'CONFIRMED')).status).toBe(409);
    const stats = await c.ok<SellerStats>('GET', '/market/shop/stats');
    expect(stats.months.at(-1)!.amountMinor).toBe(12000);
    expect(stats.averageOrderMinor).toBe(12000);
    expect(await c.ok('GET', '/market/shop/customers')).toMatchObject([{ name: 'Modou Gaye', orders: 2, amountMinor: 12000 }]);
  });

  it('l’acheteur connecté retrouve ses commandes, ses favoris et ses adresses', async () => {
    const { c, shop } = await seller();
    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing());
    const me = (await buyer()).c;
    await me.ok('POST', '/market/orders', order(shop.id, [{ listingId: l.id, quantity: 1 }], 12000));
    const page = await me.ok('PATCH', '/market/me', { fullName: 'Fatou Diop', favorites: [l.id], addresses: [{ name: 'Maison', region: 'Dakar', text: 'Villa 55' }] });
    expect(page).toMatchObject({ favorites: [{ id: l.id }], addresses: [{ name: 'Maison' }], orders: [{ status: 'PLACED' }] });
    expect((await me.ok<MarketSession>('GET', '/market/session')).user.fullName).toBe('Fatou Diop');
    expect((await (await buyer()).c.ok('GET', '/market/me')).orders).toEqual([]);
  });

  it('un élevage relié voit ses lots prêts proposés, même abonnement terminé', async () => {
    const { c, today, me } = await newFarm();
    await production(c, today);
    await c.ok('POST', '/market/shop', shopInput());
    expect(await c.ok('GET', '/market/shop/suggestions')).toEqual([]);
    await database.prisma.subscription.update({ where: { farmId: me.farm.id }, data: { endsOn: new Date('2020-01-01T00:00:00Z') } });
    expect((await c.post('/breeds', {})).status).toBe(402);
    expect((await c.post('/market/shop/listings', listing())).status).toBe(201);
  });

  it('R-BT-10 la plateforme modère : une annonce retirée ne revient pas toute seule', async () => {
    const { c, shop } = await seller();
    const l = await c.ok<SellerListing>('POST', '/market/shop/listings', listing());
    for (const path of ['overview', 'shops', 'listings', 'orders', 'buyers', 'messages']) {
      expect((await c.get(`/market/admin/${path}`)).status, path).toBe(403);
      expect((await boss.get(`/market/admin/${path}`)).status, path).toBe(200);
    }
    await boss.ok('POST', `/market/admin/listings/${l.id}/block`, { blocked: true });
    expect((await guest.get(`/market/listings/${l.id}`)).status).toBe(404);
    expect((await c.post(`/market/shop/listings/${l.id}/status`, { status: 'ACTIVE' })).status).toBe(409);
    await boss.ok('POST', `/market/admin/listings/${l.id}/block`, { blocked: false });
    expect((await guest.get(`/market/listings/${l.id}`)).status).toBe(200);
    expect((await boss.ok<AdminMarketOverview>('GET', '/market/admin/overview')).pending.some((s) => s.id === shop.id)).toBe(true);
    await guest.ok('POST', '/market/messages', { name: 'Rama', phone: phone(), subject: 'Une commande', body: 'Bonjour' });
    const [m] = await boss.ok('GET', '/market/admin/messages');
    expect((await boss.ok('POST', `/market/admin/messages/${m.id}/handle`)).find((x: { id: string }) => x.id === m.id).handled).toBe(true);
  });
});
