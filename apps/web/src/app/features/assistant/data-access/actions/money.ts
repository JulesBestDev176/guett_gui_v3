import { EXPENSE_STOCK_KINDS, type Alert, type CashSummary, type ExpenseCategory, type Member, type StockItem } from '@guettgui/contracts';
import type { Action, Choice, Farm, Field, Values } from '../dialog';
import { CONTINUOUS, SAID, coded, dayField, fixed, housingChoices, notFuture, stockItems } from './common';
import { serverText } from '../../../../core/i18n/server-text';

const n = (v: Values, key: string) => Number(v[key] ?? 0);

const CATEGORIES: Array<[ExpenseCategory, RegExp]> = [
  ['FEED', /\b(aliments?|nourriture|mais|son|tourteau|dundu|dunduay|ndundu|lekku ginaar)\b/],
  ['VITAMINS', /\bvitamines?\b/],
  ['VACCINES', /\bvaccins?\b/],
  ['VET', /\b(veterinaire|veto)\b/],
  ['MEDICINE', /\b(medicaments?|remedes?|garab)\b/],
  ['ELECTRICITY', /\b(electricite|courant|woyofal|senelec|kuraa)\b/],
  ['WATER', /\b(eau|ndox)\b/],
  ['TRANSPORT', /\b(transport|taxi|essence|carburant|livraison)\b/],
  ['LABOUR', /\b(salaires?|ouvriers?|main d oeuvre|peya|paye du)\b/],
  ['BREEDERS', /\breproduct[a-z]*\b/],
  ['EQUIPMENT', /\b(materiel|mangeoires?|abreuvoirs?|grillage|lampes?|ampoules?|cages?)\b/],
  ['OTHER', /\b(autre|leneen)\b/],
];
const isCategory = (s: string) => CATEGORIES.some(([code, r]) => code !== 'OTHER' && r.test(s));

const itemChoices = (items: StockItem[]): Choice[] => items.map((i) => ({ value: i.id, label: i.name }));
const kindOf = (v: Values) => EXPENSE_STOCK_KINDS[v['category'] as keyof typeof EXPENSE_STOCK_KINDS];
const UNIT = /\b(sacs?|saaku|kg|kilos?|litres?|liitar|doses?|unites?|boites?|flacons?|sachets?)\b/;

const expense: Action = {
  id: 'expense',
  heard: (s) => /\b(depense[a-z]*|facture|factures)\b/.test(s) || (SAID.buy.test(s) || SAID.pay.test(s)) && isCategory(s) && (!/\breproduct[a-z]*\b/.test(s) || /\b(francs?|cfa|fcfa|derem)\b/.test(s)),
  fields: [
    { key: 'category', kind: 'choice', ask: 'ask.category', none: 'none.item', from: async (_v, farm) => coded(farm, 'expense', CATEGORIES) },
    { key: 'item', kind: 'choice', ask: 'ask.item', none: 'none.item', when: (v) => !!kindOf(v), from: async (v, farm) => [...itemChoices((await stockItems(farm)).filter((i) => i.kind === kindOf(v))), { value: 'none', label: farm.say('expense.noStock'), said: /\b(pas de stock|sans stock)\b/ }] },
    { key: 'quantity', kind: 'count', ask: 'ask.bought', near: UNIT, when: (v) => !!v['item'] && v['item'] !== 'none' },
    { key: 'money', kind: 'money', ask: 'ask.amount' },
    { key: 'funding', kind: 'choice', ask: 'ask.funding', none: 'none.item', otherwise: () => 'CASH', from: async (_v, farm) => fixed(farm, [['PERSONAL', 'funding.PERSONAL', /\b(ma poche|mon argent|personnel[a-z]*|sama xaalis|sama poos)\b/], ['CASH', 'funding.CASH', /\b(caisse|kees)\b/]]) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    if (!farm.me) return { stop: farm.say('failed') };
    const item = v['item'] && v['item'] !== 'none' ? (await stockItems(farm)).find((i) => i.id === v['item']) : undefined;
    const label = farm.label('expense', String(v['category']));
    return {
      title: `${farm.money(n(v, 'money'))} · ${label}`,
      lines: [...(item ? [`${n(v, 'quantity')} ${farm.label('unit', item.unit)} · ${item.name}`] : []), farm.say(`funding.${v['funding']}`), farm.day(String(v['date']))],
      path: '/expenses',
      body: { date: v['date'], category: v['category'], amountMinor: v['money'], funding: v['funding'], paidById: farm.me.id, ...(item ? { stock: { stockItemId: item.id, quantity: v['quantity'] } } : {}) },
      offline: 'Dépense',
      done: farm.say('expense.done', { m: farm.money(n(v, 'money')) }),
    };
  },
};

const contribution: Action = {
  id: 'contribution',
  heard: (s) => /\b(apport|apporte[a-z]*|cotis[a-z]*|contribution|natt)\b/.test(s) || /\b(ajoute[a-z]*|mets?|dugal|yokk)\b.*\b(caisse|kees)\b/.test(s),
  fields: [
    { key: 'member', kind: 'choice', ask: 'ask.member', none: 'none.member', from: async (_v, farm) => (await farm.get<Member[]>('/members')).filter((m) => m.status === 'ACTIVE').map((m) => ({ value: m.userId, label: m.fullName, names: [m.fullName, m.fullName.split(' ')[0]!], ...(m.userId === farm.me?.id ? { said: /\b(moi|je|j|man|maa|naa)\b/ } : {}) })) },
    { key: 'money', kind: 'money', ask: 'ask.amount' },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    if ((await farm.get<CashSummary>('/money/cash', { page: 1 })).balanceMinor === null) return { stop: farm.say('a.cashUnknown') };
    const name = (await farm.get<Member[]>('/members')).find((m) => m.userId === v['member'])?.fullName ?? '';
    return { title: farm.say('contribution.title', { m: farm.money(n(v, 'money')) }), lines: [name, farm.day(String(v['date']))], path: '/money/cash/contributions', body: { memberId: v['member'], date: v['date'], amountMinor: v['money'] }, done: farm.say('contribution.done', { m: farm.money(n(v, 'money')) }) };
  },
};

const opening: Action = {
  id: 'opening',
  heard: (s) => /\b(solde d ouverture|ouvr[a-z]* la caisse|ubbi kees)\b/.test(s),
  fields: [{ key: 'money', kind: 'money', ask: 'ask.amount' }],
  async prepare(v, farm) {
    return { title: farm.say('opening.title', { m: farm.money(n(v, 'money')) }), lines: [farm.day(farm.today)], path: '/money/cash/opening', body: { amountMinor: v['money'] }, done: farm.say('opening.done') };
  },
};

const continuous = (i: StockItem) => CONTINUOUS.includes(i.unit);
const itemField = (keep: (i: StockItem) => boolean, none = 'none.item'): Field => ({ key: 'item', kind: 'choice', ask: 'ask.item', none, from: async (_v, farm) => (await stockItems(farm)).filter(keep).map((i) => ({ value: i.id, label: i.name, said: KIND_WORDS[i.kind] })) });
const KIND_WORDS: Record<StockItem['kind'], RegExp | undefined> = { FEED: CATEGORIES[0]![1], VITAMIN: CATEGORIES[1]![1], VACCINE: CATEGORIES[2]![1], MEDICINE: CATEGORIES[4]![1], LITTER: /\b(litiere|copeaux)\b/, OTHER: undefined };
const oneItem = async (farm: Farm, v: Values) => (await stockItems(farm)).find((i) => i.id === v['item'])!;
const STOCK = /\b(stocks?|sacs?|saaku|bidons?|flacons?|aliments?|vitamines?|litiere|dundu)\b/;

const stockIn: Action = {
  id: 'stockIn',
  heard: (s) => /\b(ajoute[a-z]*|recu[a-z]*|rentre[a-z]*|yokk|yokkal|dugal)\b/.test(s) && STOCK.test(s),
  fields: [itemField(() => true), { key: 'quantity', kind: 'count', ask: 'ask.howMany' }, dayField],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const i = await oneItem(farm, v);
    return { title: `+ ${n(v, 'quantity')} ${farm.label('unit', i.unit)} · ${i.name}`, lines: [farm.day(String(v['date']))], path: `/stock-items/${i.id}/add`, body: { date: v['date'], ...(continuous(i) ? { qty: v['quantity'] } : { count: v['quantity'] }) }, done: farm.say('stock.added', { name: i.name }) };
  },
};

const stockOpen: Action = {
  id: 'stockOpen',
  heard: (s) => /\b(ouvre|ouvert|ouvrir|entame[a-z]*|commence[a-z]*|ubbi|ubbil)\b/.test(s) && STOCK.test(s),
  fields: [itemField((i) => !continuous(i) && i.pendingCount > 0, 'none.reserve'), dayField],
  async prepare(v, farm) {
    const i = await oneItem(farm, v);
    return { title: farm.say('stock.open', { unit: farm.label('unitOne', i.unit), name: i.name }), lines: [farm.day(String(v['date']))], path: `/stock-items/${i.id}/start`, body: { date: v['date'] }, done: farm.say('stock.opened', { name: i.name }) };
  },
};

const stockEnd: Action = {
  id: 'stockEnd',
  heard: (s) => /\b(fini|finis|finie|termine[a-z]*|vide|epuise[a-z]*|jeex|jex|jeexna)\b/.test(s) && STOCK.test(s),
  fields: [itemField((i) => i.openCount > 0 || (continuous(i) && !!i.openQty), 'none.open'), dayField],
  async prepare(v, farm) {
    const i = await oneItem(farm, v);
    return { title: farm.say('stock.end', { name: i.name }), lines: [farm.day(String(v['date']))], path: `/stock-items/${i.id}/close`, body: { date: v['date'], ...(continuous(i) ? { remainingQty: 0 } : {}) }, done: farm.say('stock.ended', { name: i.name }) };
  },
};

const newItem: Action = {
  id: 'newItem',
  heard: (s) => /\b(nouvel|nouveau|cree[a-z]*)\b.*\b(article|produit)\b/.test(s),
  fields: [
    { key: 'name', kind: 'text', ask: 'ask.itemName' },
    { key: 'kind', kind: 'choice', ask: 'ask.kind', none: 'none.item', from: async (_v, farm) => coded(farm, 'stockKind', [['FEED', KIND_WORDS.FEED!], ['VITAMIN', KIND_WORDS.VITAMIN!], ['MEDICINE', KIND_WORDS.MEDICINE!], ['VACCINE', KIND_WORDS.VACCINE!], ['LITTER', KIND_WORDS.LITTER!], ['OTHER', /\b(autre|leneen)\b/]]) },
    { key: 'unit', kind: 'choice', ask: 'ask.unit', none: 'none.item', from: async (_v, farm) => coded(farm, 'unit', [['BAG', /\b(sacs?|saaku)\b/], ['KG', /\b(kg|kilos?)\b/], ['L', /\b(litres?|liitar)\b/], ['ML', /\b(ml|millilitres?)\b/], ['G', /\b(g|grammes?)\b/], ['DOSE', /\bdoses?\b/], ['UNIT', /\bunites?\b/]]) },
  ],
  async prepare(v, farm) {
    return { title: String(v['name']).slice(0, 120), lines: [`${farm.label('stockKind', String(v['kind']))} · ${farm.label('unit', String(v['unit']))}`], path: '/stock-items', body: { name: String(v['name']).slice(0, 120), kind: v['kind'], unit: v['unit'] }, done: farm.say('stock.added', { name: String(v['name']) }) };
  },
};

const newHousing: Action = {
  id: 'newHousing',
  heard: (s) => /\b(nouveau|nouvelle|ajoute[a-z]*|cree[a-z]*|yokk)\b.*\b(batiments?|poulailler|poussiniere)\b/.test(s),
  fields: [
    { key: 'name', kind: 'text', ask: 'ask.placeName' },
    { key: 'kind', kind: 'choice', ask: 'ask.housingKind', none: 'none.housing', from: async (_v, farm) => coded(farm, 'housing', [['BROODER', /\bpoussiniere\b/], ['GROWER', /\bcroissance\b/], ['BREEDERS', /\breproduct[a-z]*\b/], ['ISOLATION', /\bisol[a-z]*\b/]]) },
    { key: 'capacity', kind: 'count', ask: 'ask.capacity' },
  ],
  async prepare(v, farm) {
    if ((await housingChoices(farm, () => true)).some((h) => h.label.toLowerCase() === String(v['name']).toLowerCase())) return { stop: farm.say('nameTaken') };
    return { title: String(v['name']).slice(0, 120), lines: [farm.label('housing', String(v['kind'])), farm.say('birds', { n: n(v, 'capacity') })], path: '/housings', body: { name: String(v['name']).slice(0, 120), kind: v['kind'], capacity: v['capacity'] }, done: farm.say('stock.added', { name: String(v['name']) }) };
  },
};

const newIncubator: Action = {
  id: 'newIncubator',
  heard: (s) => /\b(nouvelle|nouveau|cree[a-z]*|acheter?)\b.*\b(couveuses?|incubateurs?)\b/.test(s),
  fields: [
    { key: 'name', kind: 'text', ask: 'ask.placeName' },
    { key: 'type', kind: 'choice', ask: 'ask.incubatorType', none: 'none.places', from: async (_v, farm) => fixed(farm, [['AUTOMATIC', 'incubator.AUTOMATIC', /\bautomatique\b/], ['MANUAL', 'incubator.MANUAL', /\b(manuelle|manuel|main|loxo)\b/]]) },
    { key: 'capacity', kind: 'count', ask: 'ask.eggCapacity' },
  ],
  async prepare(v, farm) {
    return { title: String(v['name']).slice(0, 120), lines: [farm.say(`incubator.${v['type']}`), farm.say('eggs', { n: n(v, 'capacity') })], path: '/incubators', body: { name: String(v['name']).slice(0, 120), type: v['type'], capacity: v['capacity'] }, done: farm.say('stock.added', { name: String(v['name']) }) };
  },
};

const alertAction = (id: 'alertDone' | 'alertLater', path: 'done' | 'snooze', heard: RegExp): Action => ({
  id,
  heard: (s) => /\b(alertes?|rappels?)\b/.test(s) && heard.test(s),
  fields: [{ key: 'alert', kind: 'choice', ask: 'ask.alert', none: 'none.alert', from: async (_v, farm) => (await farm.get<Alert[]>('/alerts')).filter((a) => a.status === 'OPEN').map((a) => ({ value: a.id, label: serverText(a.title) })) }],
  async prepare(v, farm) {
    const a = (await farm.get<Alert[]>('/alerts')).find((x) => x.id === v['alert'])!;
    return { title: serverText(a.title), lines: [farm.say(`${id}.title`)], path: `/alerts/${encodeURIComponent(a.id)}/${path}`, body: {}, done: farm.say(`${id}.done`) };
  },
});

export const MONEY_ACTIONS: Action[] = [
  alertAction('alertDone', 'done', /\b(faite?s?|traite[a-z]*|regle[a-z]*|fini[a-z]*|def naa)\b/), alertAction('alertLater', 'snooze', /\b(demain|reporte[a-z]*|plus tard|suba)\b/),
  opening, contribution, newItem, newHousing, newIncubator, expense, stockOpen, stockEnd, stockIn,
];
