import type { AgeBracketDto, Customer, Order, PaymentMethod } from '@guettgui/contracts';
import { articlesFrom } from '../../../sales/data-access/sales';
import { freeName, type Action, type Choice, type Farm, type Field, type Values } from '../dialog';
import { ORDER, SAID, breedChoices, breedName, dayField, fixed, nameAfter, notFuture, orderChoices, orders } from './common';
import { serverText } from '../../../../core/i18n/server-text';

const n = (v: Values, key: string) => Number(v[key] ?? 0);

async function articleChoices(farm: Farm): Promise<Choice[]> {
  return articlesFrom(await farm.get<AgeBracketDto[]>('/age-brackets')).map((a) => ({
    value: a.key,
    label: a.label,
    said: a.product === 'BIRD' ? SAID.bird : a.product === 'HATCHING_EGG' ? /\b(couver|fecondes?|incub[a-z]*)\b|\b(oeufs?|nen|neen)\b/ : /\b(manger|consommation|lekk)\b|\b(oeufs?|nen|neen)\b/,
    names: a.product === 'HATCHING_EGG' ? [a.label, 'à couver'] : a.product === 'TABLE_EGG' ? [a.label, 'à manger'] : [a.label],
  }));
}
/** Le produit vendu tel que l'API l'attend : `product` et tranche d'âge. */
async function article(farm: Farm, key: unknown) {
  return articlesFrom(await farm.get<AgeBracketDto[]>('/age-brackets')).find((a) => a.key === key)!;
}
const priceOf = async (farm: Farm, breedId: string, a: { product: string; ageBracketId: string | null }, date: string) =>
  (await farm.get<{ unitPriceMinor: number | null }>('/price', { breedId, product: a.product, date, ...(a.ageBracketId ? { ageBracketId: a.ageBracketId } : {}) })).unitPriceMinor;

const customers = (farm: Farm) => farm.get<Customer[]>('/customers');
async function customerChoices(farm: Farm): Promise<Choice[]> {
  return (await customers(farm)).map((c) => ({ value: c.id, label: c.name, names: [c.name, c.name.split(' ')[0]!] }));
}
const methods = async (farm: Farm) => (await farm.get<PaymentMethod[]>('/payment-methods')).filter((m) => m.active);
const methodField: Field = {
  key: 'method', kind: 'choice', ask: 'ask.method', none: 'none.method',
  from: async (_v, farm) => (await methods(farm)).map((m) => ({ value: m.id, label: serverText(m.label), ...(m.code === 'CASH' ? { said: /\b(especes?|cash|liquide|main a main|loxo)\b/ } : {}) })),
};
/** Demandée seulement pour les moyens de paiement qui l'exigent ; vide sinon. */
const referenceField: Field = {
  key: 'reference', kind: 'choice', free: true, ask: 'ask.reference', none: 'none.method', from: async () => [],
  otherwise: async (v, farm) => ((await methods(farm)).find((m) => m.id === v['method'])?.requiresReference ? undefined : ''),
};

const what: Field[] = [
  { key: 'article', kind: 'choice', ask: 'ask.article', none: 'none.article', from: (_v, farm) => articleChoices(farm) },
  { key: 'breed', kind: 'choice', ask: 'ask.breed', none: 'none.breed', from: (_v, farm) => breedChoices(farm) },
  { key: 'quantity', kind: 'count', ask: 'ask.howMany' },
];

const order: Action = {
  id: 'order',
  heard: (s) => /\b(commande|commandes|commander|reserve[a-z]*|komand|komande|komaand)\b/.test(s) && !/\b(annule[a-z]*|livre[a-z]*|paye[a-z]*|paie|fey|jotale|yobbu)\b/.test(s),
  fields: [
    ...what,
    { key: 'customer', kind: 'choice', free: true, ask: 'ask.customer', none: 'none.customer', pick: nameAfter(/\b(?:pour|client|cliente|kiliyaan|ngir)\b|للزبونة?|زبونة? جديدة?|لأجل/i), from: (_v, farm) => customerChoices(farm) },
    { key: 'date', kind: 'day', future: true, ask: 'ask.when', suggest: (_v, farm) => ['0', '1', '7'].map((d) => ({ value: shift(farm.today, Number(d)), label: farm.say(`in.${d}`) })) },
    { key: 'deposit', kind: 'money', near: /\b(avance|acompte|verse|donne|joxe|avanse)\b/, ask: 'ask.deposit', otherwise: () => 0 },
    { ...methodField, when: (v) => n(v, 'deposit') > 0 } as Field,
  ],
  async prepare(v, farm) {
    if (String(v['date']) < farm.today) return { stop: farm.say('past') };
    const a = await article(farm, v['article']);
    const breedId = String(v['breed']);
    const unit = await priceOf(farm, breedId, a, String(v['date']));
    if (unit === null) return { stop: farm.say('noPrice') };
    const total = unit * n(v, 'quantity');
    if (n(v, 'deposit') > total) return { stop: farm.say('tooMuch', { m: farm.money(total) }) };
    const fresh = freeName(v['customer']);
    const customer = fresh ?? (await customers(farm)).find((c) => c.id === v['customer'])?.name ?? '';
    return {
      title: `${n(v, 'quantity')} × ${a.label} · ${await breedName(farm, breedId)}`,
      lines: [fresh ? farm.say('order.newCustomer', { name: customer }) : customer, farm.say('order.for', { day: farm.day(String(v['date'])) }), `${farm.money(unit)} × ${n(v, 'quantity')} = ${farm.money(total)}`, ...(n(v, 'deposit') ? [farm.say('order.deposit', { m: farm.money(n(v, 'deposit')) })] : [])],
      path: '/orders',
      body: {
        ...(fresh ? { newCustomer: { name: fresh.slice(0, 120) } } : { customerId: v['customer'] }),
        wantedOn: v['date'],
        lines: [{ breedId, product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', quantity: v['quantity'] }],
        ...(n(v, 'deposit') ? { deposit: { amountMinor: v['deposit'], methodId: v['method'] } } : {}),
      },
      done: farm.say('order.done', { name: customer }),
    };
  },
};
function shift(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Vente payée et emportée tout de suite. */
const sale: Action = {
  id: 'sale',
  heard: (s) => SAID.sell.test(s) && (SAID.bird.test(s) || SAID.egg.test(s) || SAID.sold.test(s)),
  fields: [
    ...what,
    { key: 'money', kind: 'money', ask: 'ask.unitPrice', otherwise: () => 0 },
    methodField,
    { key: 'customer', kind: 'choice', ask: 'ask.customer', none: 'none.customer', otherwise: () => null, from: (_v, farm) => customerChoices(farm) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const a = await article(farm, v['article']);
    const breedId = String(v['breed']);
    const quantity = n(v, 'quantity');
    const listed = await priceOf(farm, breedId, a, String(v['date']));
    const said = n(v, 'money');
    if (!said && listed === null) return { stop: farm.say('noPrice') };
    // « 10 poussins à 5 000 » : prix de chacun ou total, selon ce qui s'approche du prix habituel.
    const isTotal = said > 0 && listed !== null && said % quantity === 0 && Math.abs(said - listed * quantity) < Math.abs(said - listed);
    const unit = said ? (isTotal ? said / quantity : said) : listed!;
    const customer = v['customer'] ? ((await customers(farm)).find((c) => c.id === v['customer'])?.name ?? '') : farm.say('sale.walkIn');
    const method = serverText((await methods(farm)).find((m) => m.id === v['method'])?.label ?? '');
    return {
      title: `${quantity} × ${a.label} · ${await breedName(farm, breedId)}`,
      lines: [`${farm.money(unit)} × ${quantity} = ${farm.money(unit * quantity)}`, `${customer} · ${method}`, farm.day(String(v['date']))],
      path: '/quick-sales',
      body: { date: v['date'], ...(v['customer'] ? { customerId: v['customer'] } : {}), breedId, product: a.product, ageBracketId: a.ageBracketId, quantity, unitPriceMinor: unit, methodId: v['method'] },
      done: farm.say('sale.done', { m: farm.money(unit * quantity) }),
    };
  },
};

const orderField = (keep: (o: Order) => boolean, none: string): Field => ({ key: 'order', kind: 'choice', ask: 'ask.order', none, noun: ORDER, from: async (_v, farm) => orderChoices(farm, (await orders(farm)).filter(keep)) });
const oneOrder = async (farm: Farm, v: Values) => (await orders(farm)).find((o) => o.id === v['order'])!;
const undelivered = (o: Order) => o.lines.reduce((a, l) => a + l.quantity - l.delivered, 0);

const payment: Action = {
  id: 'payment',
  heard: (s) => SAID.pay.test(s) && !SAID.buy.test(s) && !/\b(depense|facture|electricite|eau|courant|loyer|salaire|ouvrier)\b/.test(s) && !/^(j ai|on a|nous avons) paye\b/.test(s),
  fields: [
    orderField((o) => o.restMinor > 0, 'none.unpaid'),
    { key: 'money', kind: 'money', ask: 'ask.amount' },
    methodField,
    referenceField,
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const o = await oneOrder(farm, v);
    if (n(v, 'money') > o.restMinor) return { stop: farm.say('tooMuch', { m: farm.money(o.restMinor) }) };
    const method = serverText((await methods(farm)).find((m) => m.id === v['method'])?.label ?? '');
    return {
      title: `${farm.money(n(v, 'money'))} · ${o.customerName}`, lines: [`${o.code} · ${method}`, farm.say('payment.left', { m: farm.money(o.restMinor - n(v, 'money')) }), farm.day(String(v['date']))],
      path: `/orders/${o.id}/payments`, body: { date: v['date'], amountMinor: v['money'], methodId: v['method'], ...(v['reference'] ? { reference: freeName(v['reference'])?.slice(0, 60) } : {}) }, done: farm.say('payment.done', { m: farm.money(n(v, 'money')), name: o.customerName }),
    };
  },
};

const deliver: Action = {
  id: 'deliver',
  heard: (s) => /\b(livre[a-z]*|livraison|yobbu|yobbul|yobbuna|jotale|jotali)\b/.test(s),
  fields: [orderField((o) => undelivered(o) > 0, 'none.delivery'), dayField],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const o = await oneOrder(farm, v);
    const left = o.lines.filter((l) => l.quantity > l.delivered);
    return {
      title: farm.say('deliver.title', { name: o.customerName }), lines: [...left.map((l) => `${l.quantity - l.delivered} × ${serverText(l.label)}`), farm.day(String(v['date'])), ...(o.restMinor > 0 ? [farm.say('payment.left', { m: farm.money(o.restMinor) })] : [])],
      path: `/orders/${o.id}/deliveries`, body: { date: v['date'], lines: left.map((l) => ({ lineId: l.id, quantity: l.quantity - l.delivered })) }, done: farm.say('deliver.done', { name: o.customerName }),
    };
  },
};

const REASONS: Array<[string, RegExp]> = [['Le client renonce', /\b(client|renonce|veut plus|bugatul|beggul)\b/], ['Plus de stock', /\b(stock|jeex|jex)\b/], ['Erreur de saisie', /\b(erreur|juum|jum)\b/]];
const cancelOrder: Action = {
  id: 'cancelOrder',
  heard: (s) => /\b(annule[a-z]*|annulation|bayyi)\b/.test(s) && /\b(commande|commandes|komand|komaand)\b/.test(s),
  fields: [
    orderField(() => true, 'none.order'),
    { key: 'reason', kind: 'choice', ask: 'ask.why', none: 'none.order', from: async () => REASONS.map(([value, said]) => ({ value, label: serverText(value), said })) },
    { key: 'refund', kind: 'choice', ask: 'ask.refund', none: 'none.order', from: async (_v, farm) => fixed(farm, [['no', 'no', /\b(non|pas|deedeet|dedet)\b/], ['yes', 'yes', /\b(oui|waaw|waw|rembourse[a-z]*)\b/]]) },
  ],
  async prepare(v, farm) {
    const o = await oneOrder(farm, v);
    return { title: farm.say('cancelOrder.title', { code: o.code }), lines: [o.customerName, serverText(String(v['reason'])), ...(o.paidMinor > 0 ? [farm.say(v['refund'] === 'yes' ? 'cancelOrder.refund' : 'cancelOrder.keep', { m: farm.money(o.paidMinor) })] : [])], path: `/orders/${o.id}/cancel`, body: { reason: v['reason'], refund: v['refund'] === 'yes' }, done: farm.say('cancelOrder.done', { code: o.code }) };
  },
};

const PHONE = /\+?\d(?:[ .-]?\d){7,14}/;
const newCustomer: Action = {
  id: 'newCustomer',
  heard: (s) => /\b(nouveaux?|nouvelle|ajoute[a-z]*|cree[a-z]*|yokk|yokkal|bees)\b.*\b(clients?|cliente|kiliyaan)\b/.test(s),
  fields: [
    { key: 'name', kind: 'text', ask: 'ask.name', pick: nameAfter(/\b(?:client|cliente|kiliyaan)\b|زبونة? جديدة?|الزبونة?/i) },
    { key: 'phone', kind: 'text', ask: 'ask.phone', pick: (raw) => PHONE.exec(raw)?.[0] ?? null, otherwise: () => '' },
  ],
  async prepare(v, farm) {
    return { title: String(v['name']).slice(0, 120), lines: [farm.say('customer.new'), ...(v['phone'] ? [String(v['phone'])] : [])], path: '/customers', body: { name: String(v['name']).slice(0, 120), ...(v['phone'] ? { phone: v['phone'] } : {}) }, done: farm.say('customer.done', { name: String(v['name']) }) };
  },
};

const setPrice: Action = {
  id: 'setPrice',
  heard: (s) => /\b(prix|tarif|njeg|njëg|njeeg)\b/.test(s) && /\b(change[a-z]*|mets?|mettre|passe[a-z]*|fixe[a-z]*|nouveau|soppi|soppil|def|defal)\b/.test(s),
  fields: [what[0]!, what[1]!, { key: 'money', kind: 'money', ask: 'ask.newPrice' }, dayField],
  async prepare(v, farm) {
    const a = await article(farm, v['article']);
    const breedId = String(v['breed']);
    const before = await priceOf(farm, breedId, a, String(v['date']));
    return { title: `${a.label} · ${await breedName(farm, breedId)}`, lines: [farm.say('price.to', { m: farm.money(n(v, 'money')) }), ...(before !== null ? [farm.say('price.before', { m: farm.money(before) })] : []), farm.say('price.from', { day: farm.day(String(v['date'])) })], path: '/prices', body: { breedId, product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', unitPriceMinor: v['money'], validFrom: v['date'] }, done: farm.say('price.done') };
  },
};

export { articleChoices, article, priceOf };

export const SALES_ACTIONS: Action[] = [cancelOrder, newCustomer, deliver, payment, order, setPrice, sale];
