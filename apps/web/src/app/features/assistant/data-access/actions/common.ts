import type { Breed, BreederPool, Housing, IncubationBatch, Incubator, Order, RearingLot, StockItem } from '@guettgui/contracts';
import { isArabicWord, isKnownArabic } from '../arabic';
import type { Choice, Farm, Field, Values } from '../dialog';

/** Mots français et wolof, sans accents. Le wolof parlé mêle les deux : ils sont toujours cherchés ensemble. */
export const SAID = {
  egg: /\b(oeufs?|nen|neen)\b/,
  bird: /\b(poussins?|poulets?|poules?|coqs?|sujets?|tetes?|cuuj|cuj|tiouth|ginaar|ginar|ganaar|ganar|sekk?)\b/,
  chick: /\b(poussins?|cuuj|cuj|tiouth)\b/,
  male: /\b(coqs?|males?|sekk?)\b/,
  female: /\b(poules?|femelles?)\b/,
  dead: /\b(morts?|mortes?|deces|decedee?s?|meurt|crevee?s?|dee|deena|deewoon|dewoon|medd)\b/,
  broken: /\b(cassee?s?|abimee?s?|feles?|felees?|toj|tooj|tojna)\b/,
  sell: /\b(vend[a-z]*|vente|ventes|jaay|jaaye|jaayal|jaaynaa)\b/,
  sold: /\b(vendue?s?|vente|jaaynaa|jaay naa|jaay na)\b/,
  buy: /\b(achete[a-z]*|achat|achats|jend|jende|jendal|jendnaa)\b/,
  pay: /\b(paye[a-z]*|paie|paiement|verse|versement|encaisse[a-z]*|fey|feyal|feyna|feye)\b/,
  /** Une question plutôt qu'une saisie. */
  asking: /\b(combien|quels?|quelles?|qui|quoi|quand|reste|restent|est ce que|qu est|ou en|naata|niata|lan|kan|kana|des na|dese|am na|ana)\b/,
};

export const notFuture = (v: Values, farm: Farm, key = 'date') => (String(v[key]) > farm.today ? { stop: farm.say('future') } : null);

export const dayField: Field = { key: 'date', kind: 'day', ask: 'ask.day', otherwise: (_v, farm) => farm.today };

const codeNumber = (code: string) => {
  const m = /(\d+)$/.exec(code);
  return m ? Number(m[1]) : undefined;
};

export const breeds = (farm: Farm) => farm.get<Breed[]>('/breeds');
export const breedName = async (farm: Farm, id: string | null | undefined) => (await breeds(farm)).find((b) => b.id === id)?.name ?? '';

export async function breedChoices(farm: Farm): Promise<Choice[]> {
  return (await breeds(farm)).filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }));
}

export const pools = (farm: Farm) => farm.get<BreederPool[]>('/breeder-pools');
export async function poolChoices(farm: Farm): Promise<Choice[]> {
  const all = await breeds(farm);
  return (await pools(farm)).filter((p) => p.status === 'ACTIVE').map((p) => ({ value: p.id, label: all.find((b) => b.id === p.breedId)?.name ?? '' })).filter((c) => c.label);
}

export const lots = async (farm: Farm) => (await farm.get<RearingLot[]>('/rearing-lots')).filter((l) => l.status === 'ACTIVE');
export async function lotChoices(farm: Farm): Promise<Choice[]> {
  const all = await breeds(farm);
  return (await lots(farm)).map((l) => {
    const breed = all.find((b) => b.id === l.breedId)?.name ?? '';
    return { value: l.id, label: `${breed} ${l.code.split('-').at(-1)} · ${farm.say('birds', { n: l.current })}`, names: [l.code, breed, l.housingName ?? ''].filter(Boolean), number: codeNumber(l.code) };
  });
}
export const LOT = /^(lots?|bande|mbooloo)$/;

export const batches = (farm: Farm) => farm.get<IncubationBatch[]>('/batches', { open: true });
export async function batchChoices(farm: Farm, keep: (b: IncubationBatch) => boolean): Promise<Choice[]> {
  const all = await breeds(farm);
  return (await batches(farm)).filter(keep).map((b) => {
    const breed = all.find((x) => x.id === b.breedId)?.name ?? '';
    return { value: b.id, label: `${b.code} · ${breed}`, names: [b.code, breed, b.incubatorName], number: b.number };
  });
}
export const BATCH = /^(chargements?|numero|couvee)$/;
export const oneBatch = async (farm: Farm, id: unknown) => (await batches(farm)).find((b) => b.id === id)!;

export async function incubatorChoices(farm: Farm, keep: (i: Incubator) => boolean): Promise<Choice[]> {
  return (await farm.get<Incubator[]>('/incubators')).filter(keep).map((i) => ({ value: i.id, label: i.name, number: codeNumber(i.name) }));
}
export const INCUBATOR = /^(couveuses?|incubateurs?|machine)$/;

export async function housingChoices(farm: Farm, keep: (h: Housing) => boolean): Promise<Choice[]> {
  return (await farm.get<Housing[]>('/housings')).filter((h) => !h.inMaintenance && keep(h)).map((h) => ({ value: h.id, label: h.name, number: codeNumber(h.name) }));
}

export const orders = (farm: Farm) => farm.get<Order[]>('/orders', { status: 'open' });
export async function orderChoices(farm: Farm, list: Order[]): Promise<Choice[]> {
  return list.map((o) => ({ value: o.id, label: `${o.customerName} · ${o.code.split('-').at(-1)}`, names: [o.customerName, o.customerName.split(' ')[0]!, o.code], number: codeNumber(o.code) }));
}
export const ORDER = /^(commandes?|komand|komaand)$/;

export const stockItems = (farm: Farm) => farm.get<StockItem[]>('/stock-items');
export const CONTINUOUS = ['KG', 'G', 'L', 'ML'];

/** Choix fixes : `[valeur, clé de phrase, mots qui le désignent]`. */
export function fixed(farm: Farm, rows: Array<[value: string, key: string, said: RegExp]>): Choice[] {
  return rows.map(([value, key, said]) => ({ value, label: farm.say(key), said }));
}
/** Codes déjà traduits dans l'application, avec les mots qui les désignent. */
export function coded(farm: Farm, group: string, rows: Array<[value: string, said: RegExp]>): Choice[] {
  return rows.map(([value, said]) => ({ value, label: farm.label(group, value), said }));
}

/** « nouveau client Moussa Diop » → « Moussa Diop ». */
export const nameAfter = (word: RegExp) => (raw: string): string | null => {
  const m = word.exec(raw);
  const rest = m ? raw.slice(m.index + m[0].length).replace(/^[\s:,]+/, '') : '';
  // L'arabe n'a pas de majuscule : le nom va jusqu'au premier mot connu.
  const arabic = rest.split(/\s+/).slice(0, 3);
  if (isArabicWord(arabic[0] ?? '')) {
    const end = arabic.findIndex((w) => !isArabicWord(w) || isKnownArabic(w));
    return arabic.slice(0, end < 0 ? arabic.length : end).join(' ') || null;
  }
  const name = /^\p{L}[\p{L}’'-]*(?:\s+\p{Lu}[\p{L}’'-]*)*/u.exec(rest)?.[0].trim();
  return name && name.length > 1 && !/^(pour|de|du|des|la|le|les|un|une|et|avec|bu|bi|ak)$/i.test(name) ? name : null;
};
