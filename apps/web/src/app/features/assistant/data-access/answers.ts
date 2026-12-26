import type {
  ActivityItem, AvailabilityRow, CashSummary, EggCollection, EggStockSummary, HealthEpisode, Incubator, LayingDay, MoneySummary, Order, StockItem, TodaySummary, Vaccination,
} from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { SAID, batches, breeds, lots, pools } from './actions/common';
import { article, articleChoices, priceOf } from './actions/sales';
import type { Farm } from './dialog';
import { dayIn, nameAt, numbers, plain } from './words';
import { serverText } from '../../../core/i18n/server-text';

/** Réponse montrée sous le globe : un grand chiffre, sa légende et quelques lignes. */
export interface Answer {
  value: string;
  legend?: string;
  lines?: string[];
}

interface Topic {
  id: string;
  heard: (said: string) => boolean;
  answer: (farm: Farm, words: string[]) => Promise<Answer>;
}

const sum = <T>(rows: T[], of: (r: T) => number) => rows.reduce((a, r) => a + of(r), 0);
const MAX_LINES = 4;

/** Race nommée dans la question, sinon toutes. */
async function askedBreed(farm: Farm, words: string[]) {
  return (await breeds(farm)).find((b) => nameAt(words, b.name)) ?? null;
}
const said = (words: string[], r: RegExp) => r.test(words.join(' '));

const TOPICS: Topic[] = [
  {
    id: 'owed',
    heard: (s) => /\b(doit|doivent|me devez|dettes?|bor|creances?|impayee?s?|a encaisser|encaisser)\b/.test(s),
    async answer(farm) {
      const rows = (await farm.get<Order[]>('/orders')).filter((o) => o.restMinor > 0 && o.status !== 'CANCELLED');
      const byName = new Map<string, number>();
      for (const o of rows) byName.set(o.customerName, (byName.get(o.customerName) ?? 0) + o.restMinor);
      const sorted = [...byName].sort((a, b) => b[1] - a[1]);
      return { value: farm.money(sum(rows, (o) => o.restMinor)), legend: farm.say('a.owed'), lines: sorted.slice(0, MAX_LINES).map(([name, m]) => `${name} · ${farm.money(m)}`) };
    },
  },
  {
    id: 'cash',
    heard: (s) => /\b(caisse|solde|kees)\b/.test(s),
    async answer(farm) {
      const c = await farm.get<CashSummary>('/money/cash', { page: 1 });
      return c.balanceMinor === null ? { value: farm.say('a.cashUnknown') } : { value: farm.money(c.balanceMinor), legend: farm.say('a.cash') };
    },
  },
  {
    id: 'price',
    heard: (s) => /\b(prix|tarif|coute|coutent|njeg|njeeg|naata la|c est combien)\b/.test(s),
    async answer(farm, words) {
      const breed = await askedBreed(farm, words);
      const list = (await breeds(farm)).filter((b) => b.active && (!breed || b.id === breed.id));
      const all = await articleChoices(farm);
      const named = all.filter((c) => (c.names ?? []).some((n) => nameAt(words, n)));
      const wanted = named.length ? named : all.filter((c) => c.said?.test(words.join(' ')));
      const rows: string[] = [];
      for (const b of list) for (const c of wanted.length ? wanted : all) {
        const p = await priceOf(farm, b.id, await article(farm, c.value), farm.today);
        if (p !== null) rows.push(`${farm.money(p)}|${c.label} · ${b.name}`);
      }
      if (!rows.length) return { value: farm.say('noPrice') };
      if (rows.length === 1) { const [value, legend] = rows[0]!.split('|'); return { value: value!, legend: legend! }; }
      return { value: farm.say('a.prices'), lines: rows.slice(0, 6).map((r) => r.split('|').reverse().join(' : ')) };
    },
  },
  {
    id: 'sellable',
    heard: (s) => /\b(disponibles?|dispo|a vendre|peux vendre|puis vendre|men naa jaay|mena jaay)\b/.test(s),
    async answer(farm, words) {
      const date = dayIn(words, numbers(words), farm.today, true)?.date ?? farm.today;
      const breed = await askedBreed(farm, words);
      const list = (await breeds(farm)).filter((b) => b.active && (!breed || b.id === breed.id));
      const lines: string[] = [];
      for (const b of list) for (const r of await farm.get<AvailabilityRow[]>('/availability', { breedId: b.id, date }))
        // Une part prévue n'est pas encore là : elle est toujours annoncée comme prévision.
        if (r.available > 0) lines.push(`${farm.number(r.available)} × ${serverText(r.label)} · ${b.name}${r.includesForecast ? ` (${farm.say('forecast')})` : ''}`);
      return lines.length ? { value: farm.say('a.sellable'), legend: farm.day(date), lines: lines.slice(0, 6) } : { value: farm.say('a.nothingToSell'), legend: farm.day(date) };
    },
  },
  {
    id: 'orders',
    heard: (s) => /\b(commandes?|livraisons?|livrer|komand|komaand)\b/.test(s),
    async answer(farm) {
      const rows = await farm.get<Order[]>('/orders', { status: 'open' });
      return { value: farm.say('a.orders', { n: rows.length }), lines: rows.slice(0, MAX_LINES).map((o) => `${o.customerName} · ${farm.day(o.wantedOn)}`) };
    },
  },
  {
    id: 'month',
    heard: (s) => /\b(gagne[a-z]*|benefice|depense[a-z]*|recettes?|argent|xaalis|ce mois|ventes?)\b/.test(s),
    async answer(farm) {
      const m = await farm.get<MoneySummary>('/money/summary', { month: farm.today.slice(0, 7) });
      return { value: farm.money(m.balanceMinor), legend: farm.say('a.month'), lines: [farm.say('a.received', { m: farm.money(m.receivedMinor) }), farm.say('a.spent', { m: farm.money(m.spentMinor) })] };
    },
  },
  {
    id: 'places',
    heard: (s) => /\b(places?|couveuses?|incubateurs?|barab)\b/.test(s),
    async answer(farm) {
      const rows = (await farm.get<Incubator[]>('/incubators')).filter((i) => i.status === 'ACTIVE');
      return { value: farm.number(sum(rows, (i) => i.free)), legend: farm.say('a.places'), lines: rows.slice(0, MAX_LINES).map((i) => `${i.name} · ${farm.number(i.free)} / ${farm.number(i.capacity)}`) };
    },
  },
  {
    id: 'hatches',
    heard: (s) => /\b(eclos[a-z]*|eclosions?|naissances?|mirage|mirer|juddu)\b/.test(s),
    async answer(farm) {
      const rows = (await batches(farm)).filter((b) => b.present > 0).sort((a, b) => a.calendar.hatchStartOn.localeCompare(b.calendar.hatchStartOn));
      if (!rows.length) return { value: farm.say('none.batch') };
      return {
        value: farm.day(rows[0]!.calendar.hatchStartOn), legend: farm.say('a.nextHatch', { code: rows[0]!.code }),
        lines: rows.slice(0, MAX_LINES).map((b) => `${b.code} · ${farm.day(b.calendar.hatchStartOn)}${b.expectedChicks ? ` · ${farm.say('a.expected', { n: b.expectedChicks.value })}` : ''}`),
      };
    },
  },
  {
    id: 'laid',
    heard: (s) => /\b(ponte|pondu|pondent|ramasse[a-z]*|nenn|for)\b/.test(s) || SAID.egg.test(s) && /\b(hier|demb|tey|aujourd|semaine|ayubes)\b/.test(s),
    async answer(farm, words) {
      const breed = await askedBreed(farm, words);
      if (said(words, /\b(semaine|ayubes|ayibes)\b/)) {
        const rows = (await farm.get<LayingDay[]>('/eggs/laying', { days: 7 })).filter((d) => !breed || d.breedId === breed.id);
        return rows.length ? { value: farm.number(sum(rows, (d) => d.collected)), legend: farm.say('a.laidWeek') } : { value: farm.say('a.noLaying') };
      }
      const date = dayIn(words, numbers(words), farm.today)?.date ?? farm.today;
      const rows = (await farm.get<EggCollection[]>('/egg-collections', { date })).filter((c) => !breed || c.breedId === breed.id);
      // Pas de saisie n'est pas zéro œuf.
      if (!rows.length) return { value: farm.say('a.noLaying'), legend: farm.day(date) };
      const all = await breeds(farm);
      return { value: farm.number(sum(rows, (c) => c.collected)), legend: farm.say('a.laid', { day: farm.day(date) }), lines: rows.length > 1 ? rows.slice(0, MAX_LINES).map((c) => `${all.find((b) => b.id === c.breedId)?.name ?? ''} · ${c.collected}`) : [] };
    },
  },
  {
    id: 'eggs',
    heard: (s) => SAID.egg.test(s),
    async answer(farm) {
      const s = await farm.get<EggStockSummary>('/eggs/stock');
      return { value: farm.number(s.total), legend: farm.say('a.eggs'), lines: [farm.say('a.hatching', { n: s.hatchable }), farm.say('a.table', { n: s.table }), ...(s.soon ? [farm.say('a.soon', { n: s.soon })] : [])] };
    },
  },
  {
    id: 'vaccines',
    heard: (s) => /\b(vaccin[a-z]*|naq)\b/.test(s),
    async answer(farm) {
      const rows = await farm.get<Vaccination[]>('/vaccinations', { state: 'open' });
      return rows.length ? { value: farm.say('a.vaccines', { n: rows.length }), lines: rows.slice(0, MAX_LINES).map((v) => `${v.vaccine} · ${v.lotCode} · ${farm.day(v.dueOn)}`) } : { value: farm.say('none.vaccination') };
    },
  },
  {
    id: 'sick',
    heard: (s) => /\b(malad[a-z]*|sante|feebar|febar|wer)\b/.test(s),
    async answer(farm) {
      const rows = await farm.get<HealthEpisode[]>('/health/episodes', { state: 'open' });
      return rows.length ? { value: farm.say('a.sick', { n: rows.length }), lines: rows.slice(0, MAX_LINES).map((e) => `${serverText(e.target.label)} · ${e.symptoms.map(serverText).join(', ')}`) } : { value: farm.say('none.episode') };
    },
  },
  {
    id: 'dead',
    heard: (s) => SAID.dead.test(s),
    async answer(farm) {
      const rows = (await lots(farm)).filter((l) => l.deaths > 0);
      return { value: farm.number(sum(rows, (l) => l.deaths)), legend: farm.say('a.dead'), lines: rows.sort((a, b) => b.deaths - a.deaths).slice(0, MAX_LINES).map((l) => `${l.code} · ${l.deaths}`) };
    },
  },
  {
    id: 'breeders',
    heard: (s) => /\b(reproduct[a-z]*|coqs?|sekk?|pondeuses?)\b/.test(s),
    async answer(farm) {
      const all = await breeds(farm);
      const rows = (await pools(farm)).filter((p) => p.status === 'ACTIVE');
      return { value: farm.number(sum(rows, (p) => p.total)), legend: farm.say('a.breeders'), lines: rows.slice(0, MAX_LINES).map((p) => `${all.find((b) => b.id === p.breedId)?.name ?? ''} · ${farm.say('males', { n: p.males })}, ${farm.say('females', { n: p.females })}`) };
    },
  },
  {
    id: 'birds',
    heard: (s) => SAID.bird.test(s) || /\b(lots?|bandes?|animaux)\b/.test(s),
    async answer(farm, words) {
      const breed = await askedBreed(farm, words);
      const rows = (await lots(farm)).filter((l) => !breed || l.breedId === breed.id);
      return { value: farm.number(sum(rows, (l) => l.current)), legend: farm.say('a.birds', { n: rows.length }), lines: rows.slice(0, MAX_LINES).map((l) => `${l.code} · ${l.current} · ${farm.say('a.age', { n: l.ageDays })}`) };
    },
  },
  {
    id: 'stock',
    heard: (s) => /\b(stocks?|sacs?|saaku|aliments?|dundu|vitamines?|medicaments?|litiere)\b/.test(s),
    async answer(farm, words) {
      const all = await farm.get<StockItem[]>('/stock-items');
      const named = all.filter((i) => nameAt(words, i.name));
      const rows = named.length ? named : said(words, /\b(aliments?|dundu|sacs?|saaku)\b/) ? all.filter((i) => i.kind === 'FEED') : all;
      if (!rows.length) return { value: farm.say('none.item') };
      const left = (i: StockItem) => i.openQty !== null ? `${farm.number(i.openQty)} ${farm.label('unit', i.unit)}` : `${farm.number(i.pendingCount + i.openCount)} ${farm.label('unit', i.unit)}`;
      return rows.length === 1 ? { value: left(rows[0]!), legend: rows[0]!.name } : { value: farm.say('a.stock'), lines: rows.slice(0, 6).map((i) => `${i.name} · ${left(i)}`) };
    },
  },
  {
    id: 'who',
    heard: (s) => /\b(qui a|activite|kan moo|kan mo|kana)\b/.test(s),
    async answer(farm) {
      const rows = await farm.get<ActivityItem[]>('/activity');
      return { value: farm.say('a.activity'), lines: rows.slice(0, MAX_LINES).map((a) => `${serverText(a.actor.name)} · ${serverText(a.action)}`) };
    },
  },
  {
    id: 'tasks',
    heard: (s) => /\b(faire|programme|taches?|urgent|retard|alertes?|quoi de neuf|liggeey|liggey|def tey)\b/.test(s),
    async answer(farm) {
      const t = await farm.get<TodaySummary>('/today', { from: addDays(farm.today as LocalDate, 0) });
      const todo = t.tasks.filter((x) => x.status !== 'DONE');
      return todo.length ? { value: farm.say('a.tasks', { n: todo.length }), lines: todo.slice(0, MAX_LINES).map((x) => serverText(x.label)) } : { value: farm.say('a.allDone') };
    },
  },
];

/** Sujet de la question, ou `null` si elle n'est pas comprise. */
export function topicOf(text: string): string | null {
  const s = plain(text);
  return TOPICS.find((t) => t.heard(s))?.id ?? null;
}

export function answer(id: string, text: string, farm: Farm): Promise<Answer> {
  return TOPICS.find((t) => t.id === id)!.answer(farm, plain(text).split(' '));
}
