import type { EggCollection, HealthEpisode, Housing, Incubator, LoadProposal, RearingLot, Vaccination } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import type { Action, Choice, Farm, Values } from '../dialog';
import {
  BATCH, INCUBATOR, LOT, SAID, batchChoices, breedChoices, breedName, coded, dayField, fixed, housingChoices, incubatorChoices, lotChoices, lots, notFuture, oneBatch, poolChoices, pools,
} from './common';
import { numbers } from '../words';
import { serverText } from '../../../../core/i18n/server-text';

const n = (v: Values, key: string) => Number(v[key] ?? 0);
const has = (said: string, ...all: RegExp[]) => all.every((r) => r.test(said));

const NOTE = /\b(note|noter|ajoute|ajouter|enregistre|enregistrer|ramasse[a-z]*|pondu|ponte|collecte|bindal|bind|for|foraat|dajale)\b/;

const laying: Action = {
  id: 'laying',
  heard: (s) => has(s, SAID.egg) && /\d|\b[a-z]/.test(s) && (NOTE.test(s) || /^(\d|[a-z -]+\b(oeufs?|nen|neen)\b)/.test(s)) || /\bponte\b/.test(s),
  fields: [
    { key: 'pool', kind: 'choice', ask: 'ask.pool', none: 'none.pool', from: (_v, farm) => poolChoices(farm) },
    { key: 'collected', kind: 'count', ask: 'ask.collected', min: 0 },
    { key: 'damaged', kind: 'count', ask: 'ask.damaged', near: SAID.broken, min: 0, otherwise: () => 0 },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const name = (await poolChoices(farm)).find((p) => p.value === v['pool'])?.label ?? '';
    // Sans réseau, la saisie du jour déjà faite reste inconnue : l'enregistrement la remplacera de la même façon.
    const before = (await farm.get<EggCollection[]>('/egg-collections', { date: String(v['date']) }).catch(() => [])).find((c) => c.poolId === v['pool']);
    const damaged = Math.min(n(v, 'damaged') || before?.damaged || 0, n(v, 'collected'));
    return {
      title: `${farm.say('eggs', { n: n(v, 'collected') })} · ${name}`,
      lines: [
        farm.day(String(v['date'])),
        ...(damaged ? [farm.say('laying.damaged', { n: damaged })] : []),
        ...(before ? [farm.say('laying.replaces', { n: before.collected })] : []),
      ],
      path: '/egg-collections',
      body: { date: v['date'], poolId: v['pool'], collected: v['collected'], damaged },
      offline: `Ponte ${name} : ${v['collected']} œufs`,
      done: farm.say('laying.done', { n: n(v, 'collected'), name }),
    };
  },
};

const EGG_OUT: Array<[string, string, RegExp]> = [
  ['HOUSEHOLD', 'out.HOUSEHOLD', /\b(mange[a-z]*|maison|famille|consomm[a-z]*|lekk|lekke|ker|keur)\b/],
  ['GIFT', 'out.GIFT', /\b(donnee?s?|offerts?|cadeau|maye|mayee?|joxe)\b/],
  ['EXPIRED', 'out.EXPIRED', /\b(vieux|perimes?|expires?|yagg?)\b/],
  ['CRACKED', 'out.CRACKED', /\b(feles?|felees?|xar)\b/],
  ['LOSS', 'out.LOSS', /\b(cassee?s?|perdue?s?|voles?|toj|tooj|reer)\b/],
  ['SOFT_SHELL', 'out.SOFT_SHELL', /\b(molles?|mou|nooy)\b/],
  ['SMALL', 'out.SMALL', /\b(petits?|tuuti)\b/],
  ['DIRTY', 'out.DIRTY', /\b(sales?|souilles?|tilim)\b/],
  ['DEFORMED', 'out.DEFORMED', /\b(deformes?|difformes?)\b/],
  ['OTHER', 'out.OTHER', /\b(autre|leneen)\b/],
];

const eggExit: Action = {
  id: 'eggExit',
  // « 24 œufs dont 2 cassés » est une ponte ; « 2 œufs cassés » est une sortie.
  heard: (s) => has(s, SAID.egg) && /\b(sors|sort[a-z]*|sortie|enleve[a-z]*|retire[a-z]*|jete[a-z]*|mange[a-z]*|donne[a-z]*|perdus?|genne|genneel|gennel|lekk|maye|sanni)\b/.test(s) || SAID.egg.test(s) && SAID.broken.test(s) && numbers(s.split(' ')).length < 2 && !/\b(couveuses?|chargement|pondu|ponte|ramasse[a-z]*)\b/.test(s),
  fields: [
    { key: 'type', kind: 'choice', ask: 'ask.outReason', none: 'none.pool', from: async (_v, farm) => fixed(farm, EGG_OUT) },
    { key: 'breed', kind: 'choice', ask: 'ask.breed', none: 'none.eggs', from: async (_v, farm) => {
      const inStock = new Set((await farm.get<EggCollection[]>('/egg-collections', { inStock: true })).filter((c) => c.available > 0).map((c) => c.breedId));
      return (await breedChoices(farm)).filter((b) => inStock.has(b.value));
    } },
    { key: 'quantity', kind: 'count', ask: 'ask.eggs' },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const rows = (await farm.get<EggCollection[]>('/egg-collections', { inStock: true }))
      .filter((c) => c.breedId === v['breed'] && c.available > 0 && c.date <= String(v['date'])).sort((a, b) => a.date.localeCompare(b.date));
    const items = takeOldest(rows.map((c) => ({ id: c.id, available: c.available })), n(v, 'quantity'));
    if (!items) return { stop: farm.say('short.eggs', { n: rows.reduce((a, c) => a + c.available, 0) }) };
    return {
      title: farm.say('out.title', { n: n(v, 'quantity'), name: await breedName(farm, String(v['breed'])) }),
      lines: [farm.say(`out.${v['type']}`), farm.day(String(v['date'])), farm.say('out.oldest')],
      path: '/egg-exits',
      body: { date: v['date'], type: v['type'], items: items.map((i) => ({ collectionId: i.id, quantity: i.quantity })) },
      offline: 'Sortie d’œufs',
      done: farm.say('out.done', { n: n(v, 'quantity') }),
    };
  },
};

/** Répartit une quantité en commençant par les plus anciens ; `null` s'il en manque. */
export function takeOldest<T extends { id: string; available: number }>(rows: T[], quantity: number): Array<{ id: string; quantity: number }> | null {
  let left = quantity;
  const taken: Array<{ id: string; quantity: number }> = [];
  for (const r of rows) {
    const q = Math.min(left, r.available);
    if (q > 0) taken.push({ id: r.id, quantity: q });
    left -= q;
  }
  return left > 0 ? null : taken;
}

const load: Action = {
  id: 'load',
  heard: (s) => /\b(charge[a-z]*|mets?|mettre|remplir|remplis|dugal|yeb|def|defal)\b/.test(s) && /\b(couveuses?|incubateurs?|machine)\b/.test(s),
  fields: [
    { key: 'incubator', kind: 'choice', ask: 'ask.incubator', none: 'none.places', noun: INCUBATOR, from: (_v, farm) => incubatorChoices(farm, (i) => i.status === 'ACTIVE' && i.free > 0) },
    { key: 'breed', kind: 'choice', ask: 'ask.breed', none: 'none.breed', from: (_v, farm) => breedChoices(farm) },
    { key: 'quantity', kind: 'count', ask: 'ask.eggs' },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const p = await farm.get<LoadProposal>(`/incubators/${v['incubator']}/load-proposal`, { breedId: String(v['breed']) });
    const wanted = n(v, 'quantity');
    if (wanted > p.free) return { stop: farm.say('short.places', { n: p.free }) };
    const rows = p.rows.filter((r) => r.freshness !== 'EXPIRED' && r.date <= String(v['date']));
    const taken = takeOldest(rows.map((r) => ({ id: r.collectionId, available: r.available })), wanted);
    if (!taken) return { stop: farm.say('short.hatching', { n: rows.reduce((a, r) => a + r.available, 0) }) };
    const name = (await incubatorChoices(farm, () => true)).find((i) => i.value === v['incubator'])?.label ?? '';
    // Le calendrier du serveur part d'aujourd'hui ; un chargement déjà fait décale tout d'autant.
    const shift = Math.round((Date.parse(String(v['date'])) - Date.parse(farm.today)) / 86400000);
    return {
      title: farm.say('load.title', { n: wanted, name }),
      lines: [await breedName(farm, String(v['breed'])), farm.day(String(v['date'])), farm.say('load.hatch', { day: farm.day(addDays(p.calendarIfToday.hatchStartOn as LocalDate, shift)) })],
      path: `/incubators/${v['incubator']}/batches`,
      body: { date: v['date'], breedId: v['breed'], sources: taken.map((t) => ({ collectionId: t.id, quantity: t.quantity })) },
      done: farm.say('load.done', { n: wanted, name }),
    };
  },
};

const turning: Action = {
  id: 'turning',
  heard: (s) => /\b(retourn[a-z]*|tourne[a-z]*|walbati|walbatiku|walbatina)\b/.test(s),
  fields: [{ key: 'incubator', kind: 'choice', ask: 'ask.incubator', none: 'none.turning', noun: INCUBATOR, from: (_v, farm) => incubatorChoices(farm, (i) => i.occupied > 0 && i.turningToday.some((t) => !t.done)) }],
  async prepare(v, farm) {
    const i = (await farm.get<Incubator[]>('/incubators')).find((x) => x.id === v['incubator'])!;
    const time = i.turningToday.find((t) => !t.done)?.time;
    if (!time) return { stop: farm.say('none.turning') };
    return { title: farm.say('turning.title', { name: i.name }), lines: [time], path: `/incubators/${i.id}/turnings`, body: { date: farm.today, time }, offline: `Retournement ${i.name} ${time}`, done: farm.say('turning.done', { name: i.name }) };
  },
};

const candling: Action = {
  id: 'candling',
  heard: (s) => /\b(mirage|mire[a-z]*)\b/.test(s),
  fields: [
    { key: 'batch', kind: 'choice', ask: 'ask.batch', none: 'none.candling', noun: BATCH, from: (_v, farm) => batchChoices(farm, (b) => b.present > 0 && b.calendar.candlingOn <= farm.today) },
    { key: 'clear', kind: 'count', ask: 'ask.clear', near: /\b(clairs?|vides?|non fecondes?|blancs?|weex)\b/, min: 0 },
    { key: 'dead', kind: 'count', ask: 'ask.deadEggs', near: SAID.dead, min: 0 },
    { key: 'doubtful', kind: 'count', ask: 'ask.doubtful', near: /\bdouteux\b/, min: 0, otherwise: () => 0 },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const b = await oneBatch(farm, v['batch']);
    const out = n(v, 'clear') + n(v, 'dead') + n(v, 'doubtful');
    if (out > b.present) return { stop: farm.say('short.batch', { n: b.present }) };
    return {
      title: farm.say('candling.title', { code: b.code }),
      lines: [farm.say('candling.fertile', { n: b.present - out }), farm.say('candling.clear', { n: n(v, 'clear') }), farm.say('candling.dead', { n: n(v, 'dead') }), ...(n(v, 'doubtful') ? [farm.say('candling.doubtful', { n: n(v, 'doubtful') })] : []), farm.day(String(v['date']))],
      path: `/batches/${b.id}/candlings`,
      body: { date: v['date'], examined: b.present, fertile: b.present - out, clear: v['clear'], dead: v['dead'], doubtful: v['doubtful'] },
      offline: 'Mirage',
      done: farm.say('candling.done', { n: n(v, 'clear') + n(v, 'dead') }),
    };
  },
};

const REMOVAL: Array<[string, RegExp]> = [
  ['CRACKED', /\b(feles?|felees?|cassee?s?|toj|tooj)\b/], ['INFERTILE', /\b(clairs?|vides?|non fecondes?)\b/], ['CONTAMINATED', /\b(pourris?|sentent|nebb?)\b/], ['EARLY_DEATH', /\bmorts? tot\b/],
  ['LATE_DEATH', /\bmorts? tard\b/], ['DEAD_IN_SHELL', /\b(coquille)\b/], ['MID_DEATH', /\b(en cours)\b/], ['OTHER', /\b(autre|leneen)\b/],
];

const removal: Action = {
  id: 'removal',
  heard: (s) => /\b(retire[a-z]*|enleve[a-z]*|sors|sort[a-z]*|genne|genneel)\b/.test(s) && /\b(couveuses?|chargement|incubateur|machine)\b/.test(s) && !SAID.chick.test(s),
  fields: [
    { key: 'batch', kind: 'choice', ask: 'ask.batch', none: 'none.batch', noun: BATCH, from: (_v, farm) => batchChoices(farm, (b) => b.present > 0) },
    { key: 'quantity', kind: 'count', ask: 'ask.eggs' },
    { key: 'reason', kind: 'choice', ask: 'ask.why', none: 'none.batch', from: async (_v, farm) => coded(farm, 'removal', REMOVAL) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const b = await oneBatch(farm, v['batch']);
    if (n(v, 'quantity') > b.present) return { stop: farm.say('short.batch', { n: b.present }) };
    return {
      title: farm.say('removal.title', { n: n(v, 'quantity'), code: b.code }), lines: [farm.label('removal', String(v['reason'])), farm.day(String(v['date']))],
      path: `/batches/${b.id}/removals`, body: { date: v['date'], quantity: v['quantity'], reason: v['reason'] }, offline: 'Retrait d’œufs', done: farm.say('out.done', { n: n(v, 'quantity') }),
    };
  },
};

const hatch: Action = {
  id: 'hatch',
  heard: (s) => /\b(eclos[a-z]*|eclosion|eclosions|naissance[s]?|nes|juddu|juddoo|juddunanu)\b/.test(s),
  fields: [
    { key: 'batch', kind: 'choice', ask: 'ask.batch', none: 'none.batch', noun: BATCH, from: (_v, farm) => batchChoices(farm, (b) => b.present > 0 && b.day > 0) },
    { key: 'alive', kind: 'count', ask: 'ask.alive', min: 0 },
    { key: 'weak', kind: 'count', ask: 'ask.weak', near: /\bfaibles?\b/, min: 0, otherwise: () => 0 },
    { key: 'dead', kind: 'count', ask: 'ask.deadChicks', near: SAID.dead, min: 0, otherwise: () => 0 },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const b = await oneBatch(farm, v['batch']);
    const total = n(v, 'alive') + n(v, 'weak') + n(v, 'dead');
    if (!total) return { stop: farm.say('nothing') };
    if (total > b.present) return { stop: farm.say('short.batch', { n: b.present }) };
    return {
      title: farm.say('hatch.title', { n: n(v, 'alive'), code: b.code }),
      lines: [...(n(v, 'weak') ? [farm.say('hatch.weak', { n: n(v, 'weak') })] : []), ...(n(v, 'dead') ? [farm.say('hatch.dead', { n: n(v, 'dead') })] : []), farm.day(String(v['date'])), ...(String(v['date']) < b.calendar.hatchStartOn ? [farm.say('hatch.early', { day: farm.day(b.calendar.hatchStartOn) })] : [])],
      path: `/batches/${b.id}/hatches`, body: { date: v['date'], alive: v['alive'], weak: v['weak'], deadAtHatch: v['dead'] }, offline: 'Éclosion', done: farm.say('hatch.done', { n: n(v, 'alive') + n(v, 'weak') }),
    };
  },
};

const closeBatch: Action = {
  id: 'closeBatch',
  heard: (s) => /\b(cloture[a-z]*|termine[a-z]*|ferme[a-z]*|fini[a-z]*|tej|jeexal)\b/.test(s) && /\b(chargement|couveuses?|couvee)\b/.test(s),
  fields: [
    { key: 'batch', kind: 'choice', ask: 'ask.batch', none: 'none.batch', noun: BATCH, from: (_v, farm) => batchChoices(farm, () => true) },
    { key: 'reason', kind: 'choice', ask: 'ask.closeWhy', none: 'none.batch', from: async (_v, farm) => coded(farm, 'removal', REMOVAL.filter(([code]) => ['DEAD_IN_SHELL', 'LATE_DEATH', 'INFERTILE', 'CONTAMINATED', 'OTHER'].includes(code))) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const b = await oneBatch(farm, v['batch']);
    if (b.readyToTransfer > 0) return { stop: farm.say('close.chicks', { n: b.readyToTransfer }) };
    // Clôturer avant la date demande un motif écrit : la page le recueille.
    if (String(v['date']) < b.calendar.closeOn) return { stop: farm.say('close.early', { day: farm.day(b.calendar.closeOn) }) };
    return {
      title: farm.say('close.title', { code: b.code }), lines: b.present ? [`${farm.say('eggs', { n: b.present })} · ${farm.label('removal', String(v['reason']))}`] : [],
      path: `/batches/${b.id}/close`, body: { date: v['date'], breakdown: b.present ? [{ reason: v['reason'], quantity: b.present }] : [] }, done: farm.say('close.done', { code: b.code }),
    };
  },
};

const transfer: Action = {
  id: 'transfer',
  heard: (s) => SAID.chick.test(s) && /\b(sors|sort[a-z]*|sortie|transf[a-z]*|enleve[a-z]*|genne|genneel|gennel|toxal)\b/.test(s) || /\bpoussiniere\b/.test(s) && /\b(mets?|transf[a-z]*|sors|sort[a-z]*)\b/.test(s),
  fields: [
    { key: 'batch', kind: 'choice', ask: 'ask.batch', none: 'none.transfer', noun: BATCH, from: (_v, farm) => batchChoices(farm, (b) => b.readyToTransfer > 0) },
    { key: 'quantity', kind: 'count', ask: 'ask.chicks' },
    { key: 'housing', kind: 'choice', ask: 'ask.housing', none: 'none.housing', from: (v, farm) => housingChoices(farm, (h) => (h.kind === 'BROODER' || h.kind === 'GROWER') && h.free >= n(v, 'quantity')) },
    { key: 'vaccinated', kind: 'choice', ask: 'ask.vaccinated', none: 'none.batch', from: async (_v, farm) => fixed(farm, [['no', 'no', /\b(non|pas|deedeet|dedet)\b/], ['yes', 'yes', /\b(oui|waaw|waw|vaccines?)\b/]]) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const b = await oneBatch(farm, v['batch']);
    if (n(v, 'quantity') > b.readyToTransfer) return { stop: farm.say('short.chicks', { n: b.readyToTransfer }) };
    const h = (await farm.get<Housing[]>('/housings')).find((x) => x.id === v['housing'])!;
    if (h.free < n(v, 'quantity')) return { stop: farm.say('none.housing') };
    const yes = v['vaccinated'] === 'yes';
    return {
      title: farm.say('transfer.title', { n: n(v, 'quantity'), name: h.name }),
      lines: [b.code, yes ? farm.say('transfer.vaccine', { name: farm.firstVaccine ?? '' }).trim() : farm.say('transfer.noVaccine'), farm.day(String(v['date']))],
      path: '/transfers',
      body: { date: v['date'], sources: [{ batchId: b.id, quantity: v['quantity'] }], target: { kind: 'NEW', housingId: h.id }, vaccinate: yes, ...(yes && farm.firstVaccine ? { vaccineName: farm.firstVaccine } : {}) },
      done: farm.say('transfer.done', { n: n(v, 'quantity'), name: h.name }),
    };
  },
};

const CAUSES: Array<[string, RegExp]> = [
  ['Écrasé', /\b(ecrase[a-z]*)\b/], ['Faiblesse', /\b(faibles?|faiblesse)\b/], ['Maladie', /\b(malad[a-z]*|feebar|febar)\b/], ['Prédateur', /\b(predateur|chat|chien|muus|xaj|vol)\b/], ['Chaleur', /\b(chaleur|chaud|tangoor|tang)\b/],
];
const BREEDER = /\b(reproduct[a-z]*|reproducteurs?|ponde[a-z]*|coqs?|sekk?)\b/;

/** Un décès se note dans un lot, ou dans un groupe de reproducteurs. */
async function animalChoices(farm: Farm): Promise<Choice[]> {
  return [
    ...(await lotChoices(farm)).map((c) => ({ ...c, value: `LOT:${c.value}` })),
    ...(await poolChoices(farm)).map((c) => ({ ...c, value: `BREEDER_POOL:${c.value}`, label: farm.say('breeders.of', { name: c.label }), names: [c.label], said: BREEDER })),
  ];
}
const isPool = (v: Values, key: string) => String(v[key]).startsWith('BREEDER_POOL:');
const refOf = (v: Values, key: string) => String(v[key]).split(':')[1]!;
const sexChoices = (farm: Farm) => coded(farm, 'sex', [['MALE', SAID.male], ['FEMALE', SAID.female]]);

const death: Action = {
  id: 'death',
  heard: (s) => SAID.dead.test(s) && !SAID.egg.test(s),
  fields: [
    { key: 'where', kind: 'choice', ask: 'ask.deathWhere', none: 'none.lot', noun: LOT, from: (_v, farm) => animalChoices(farm) },
    { key: 'quantity', kind: 'count', ask: 'ask.dead' },
    { key: 'sex', kind: 'choice', ask: 'ask.sex', none: 'none.lot', when: (v) => isPool(v, 'where'), from: async (_v, farm) => sexChoices(farm) },
    { key: 'cause', kind: 'choice', ask: 'ask.why', none: 'none.lot', when: (v) => !isPool(v, 'where'), otherwise: () => null, from: async () => CAUSES.map(([value, said]) => ({ value, label: serverText(value), said })) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const id = refOf(v, 'where');
    const label = (await animalChoices(farm)).find((c) => c.value === v['where'])?.label.split(' · ')[0] ?? '';
    const lines = [label, ...(v['cause'] ? [String(v['cause'])] : []), farm.day(String(v['date']))];
    const title = farm.say('death.title', { n: n(v, 'quantity') });
    const done = farm.say('death.done', { n: n(v, 'quantity'), name: label });
    if (isPool(v, 'where')) return { title, lines, path: `/breeder-pools/${id}/exits`, body: { date: v['date'], type: 'DEATH', sex: v['sex'], quantity: v['quantity'] }, done };
    const lot = (await lots(farm)).find((l) => l.id === id)!;
    if (n(v, 'quantity') > lot.current) return { stop: farm.say('short.lot', { n: lot.current }) };
    return { title, lines, path: `/rearing-lots/${id}/deaths`, body: { date: v['date'], quantity: v['quantity'], ...(v['cause'] ? { cause: v['cause'] } : {}) }, offline: `${v['quantity']} décès ${lot.code}`, done };
  },
};

const oneLot = async (farm: Farm, v: Values) => (await lots(farm)).find((l) => l.id === v['lot'])!;
const lotField = { key: 'lot', kind: 'choice' as const, ask: 'ask.lot', none: 'none.lot', noun: LOT, from: (_v: Values, farm: Farm) => lotChoices(farm) };

const move: Action = {
  id: 'move',
  heard: (s) => /\b(deplace[a-z]*|change[a-z]* de batiment|toxal|toxale)\b/.test(s) && !SAID.chick.test(s) || /\bdeplace[a-z]*\b/.test(s),
  fields: [lotField, { key: 'housing', kind: 'choice', needs: 'lot', ask: 'ask.housing', none: 'none.housing', from: async (v, farm) => { const l = await oneLot(farm, v); return housingChoices(farm, (h) => h.id !== l.housingId && h.free >= l.current); } }, dayField],
  async prepare(v, farm) {
    const l = await oneLot(farm, v);
    const h = (await farm.get<Housing[]>('/housings')).find((x) => x.id === v['housing'])!;
    return { title: farm.say('move.title', { code: l.code, name: h.name }), lines: [farm.say('birds', { n: l.current }), farm.day(String(v['date']))], path: `/rearing-lots/${l.id}/move`, body: { date: v['date'], housingId: h.id }, done: farm.say('move.done', { code: l.code, name: h.name }) };
  },
};

const weigh: Action = {
  id: 'weigh',
  heard: (s) => /\b(pese[a-z]*|pesee|poids|peese|diisaay|diisay)\b/.test(s),
  fields: [
    lotField,
    { key: 'grams', kind: 'measure', ask: 'ask.grams', units: [{ said: /^(g|grammes?)$/, times: 1 }, { said: /^(kg|kilos?|kilogrammes?)$/, times: 1000 }] },
    { key: 'sample', kind: 'count', ask: 'ask.sample' },
    dayField,
  ],
  async prepare(v, farm) {
    const l = await oneLot(farm, v);
    if (n(v, 'sample') > l.current) return { stop: farm.say('short.lot', { n: l.current }) };
    const avg = Math.round(n(v, 'grams') / n(v, 'sample'));
    return { title: farm.say('weigh.title', { g: farm.number(avg), code: l.code }), lines: [farm.say('weigh.detail', { n: n(v, 'sample'), g: farm.number(n(v, 'grams')) }), farm.day(String(v['date']))], path: `/rearing-lots/${l.id}/weighings`, body: { date: v['date'], sampleSize: v['sample'], totalGrams: v['grams'] }, done: farm.say('weigh.done', { code: l.code }) };
  },
};

const adjust: Action = {
  id: 'adjust',
  heard: (s) => /\b(recompt[a-z]*|corrige[a-z]*|effectif|waññi|wanni)\b/.test(s) && !/\b(ponte|oeufs?)\b/.test(s),
  fields: [lotField, { key: 'count', kind: 'count', ask: 'ask.realCount', min: 0 }, dayField],
  async prepare(v, farm) {
    const l = await oneLot(farm, v);
    const delta = n(v, 'count') - l.current;
    if (!delta) return { stop: farm.say('adjust.same', { n: l.current }) };
    return { title: farm.say('adjust.title', { code: l.code, n: n(v, 'count') }), lines: [farm.say('adjust.before', { n: l.current }), farm.day(String(v['date']))], path: `/rearing-lots/${l.id}/adjust`, body: { date: v['date'], delta, reason: 'Recomptage' }, done: farm.say('adjust.done', { code: l.code, n: n(v, 'count') }) };
  },
};

const malesFemales = [
  { key: 'males', kind: 'count' as const, ask: 'ask.males', near: SAID.male, min: 0 },
  { key: 'females', kind: 'count' as const, ask: 'ask.females', near: SAID.female, min: 0 },
];
const pairLines = (v: Values, farm: Farm) => [farm.say('males', { n: n(v, 'males') }), farm.say('females', { n: n(v, 'females') })];

const bySex = (id: 'split' | 'promote', heard: RegExp): Action => ({
  id,
  heard: (s) => heard.test(s),
  fields: [lotField, ...malesFemales, dayField],
  async prepare(v, farm) {
    const l = await oneLot(farm, v);
    const total = n(v, 'males') + n(v, 'females');
    if (!total) return { stop: farm.say('nothing') };
    if (total > l.current) return { stop: farm.say('short.lot', { n: l.current }) };
    return { title: farm.say(`${id}.title`, { code: l.code }), lines: [...pairLines(v, farm), farm.day(String(v['date']))], path: `/rearing-lots/${l.id}/${id}`, body: { date: v['date'], males: v['males'], females: v['females'] }, done: farm.say(`${id}.done`, { code: l.code }) };
  },
});

const FATES: Array<[string, string, RegExp]> = [['SOLD', 'fate.SOLD', SAID.sell], ['DEAD', 'fate.DEAD', SAID.dead], ['CULLED', 'fate.CULLED', /\b(reform[a-z]*|abattu[a-z]*|mange[a-z]*|rey|reyy)\b/]];
const closeLot: Action = {
  id: 'closeLot',
  heard: (s) => /\b(cloture[a-z]*|ferme[a-z]*|termine[a-z]*|tej)\b/.test(s) && /\b(lots?|bande)\b/.test(s),
  fields: [lotField, { key: 'fate', kind: 'choice', ask: 'ask.fate', none: 'none.lot', from: async (_v, farm) => fixed(farm, FATES) }, dayField],
  async prepare(v, farm) {
    const l: RearingLot = await oneLot(farm, v);
    return { title: farm.say('closeLot.title', { code: l.code }), lines: [`${farm.say('birds', { n: l.current })} · ${farm.say(`fate.${v['fate']}`)}`, farm.day(String(v['date']))], path: `/rearing-lots/${l.id}/close`, body: { date: v['date'], remainderFate: v['fate'] }, done: farm.say('close.done', { code: l.code }) };
  },
};

const breedersIn: Action = {
  id: 'breedersIn',
  heard: (s) => /\breproduct[a-z]*\b/.test(s) && (SAID.buy.test(s) || /\b(ajoute[a-z]*|nouveaux?)\b/.test(s)),
  fields: [
    { key: 'breed', kind: 'choice', ask: 'ask.breed', none: 'none.breed', from: (_v, farm) => breedChoices(farm) },
    ...malesFemales,
    { key: 'type', kind: 'choice', ask: 'ask.origin', none: 'none.breed', from: async (_v, farm) => fixed(farm, [['PURCHASE', 'origin.PURCHASE', SAID.buy], ['BORN', 'origin.BORN', /\b(nes? ici|nes|juddu)\b/]]) },
    { key: 'age', kind: 'measure', ask: 'ask.age', when: (v) => v['type'] === 'PURCHASE', units: [{ said: /^(mois|weer)$/, times: 30 }, { said: /^(semaines?|ayubes|ayibes)$/, times: 7 }, { said: /^(jours?|fan)$/, times: 1 }] },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    if (!n(v, 'males') && !n(v, 'females')) return { stop: farm.say('nothing') };
    const born = v['type'] === 'PURCHASE' ? addDays(v['date'] as LocalDate, -n(v, 'age')) : undefined;
    const name = await breedName(farm, String(v['breed']));
    return { title: farm.say('breedersIn.title', { name }), lines: [...pairLines(v, farm), farm.say(`origin.${v['type']}`), farm.day(String(v['date']))], path: `/breeds/${v['breed']}/breeder-pool/add`, body: { date: v['date'], type: v['type'], males: v['males'], females: v['females'], ...(born ? { hatchedOn: born } : {}) }, done: farm.say('breedersIn.done', { name }) };
  },
};

const breedersOut: Action = {
  id: 'breedersOut',
  heard: (s) => /\breproduct[a-z]*\b/.test(s) && (SAID.sell.test(s) || /\b(reform[a-z]*|sors|sort[a-z]*|retire[a-z]*|genne)\b/.test(s)) || /\breform[a-z]*\b/.test(s),
  fields: [
    { key: 'pool', kind: 'choice', ask: 'ask.pool', none: 'none.pool', from: (_v, farm) => poolChoices(farm) },
    { key: 'quantity', kind: 'count', ask: 'ask.birds' },
    { key: 'sex', kind: 'choice', ask: 'ask.sex', none: 'none.pool', from: async (_v, farm) => sexChoices(farm) },
    { key: 'type', kind: 'choice', ask: 'ask.outReason', none: 'none.pool', from: async (_v, farm) => fixed(farm, [['SALE', 'fate.SOLD', SAID.sell], ['CULLED', 'fate.CULLED', /\breform[a-z]*\b/]]) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const p = (await pools(farm)).find((x) => x.id === v['pool'])!;
    const there = v['sex'] === 'MALE' ? p.males : p.females;
    if (n(v, 'quantity') > there) return { stop: farm.say('short.group', { n: there }) };
    const name = await breedName(farm, p.breedId);
    return { title: farm.say('breedersOut.title', { n: n(v, 'quantity'), name }), lines: [farm.label('sex', String(v['sex'])), farm.say(v['type'] === 'SALE' ? 'fate.SOLD' : 'fate.CULLED'), farm.day(String(v['date']))], path: `/breeder-pools/${p.id}/exits`, body: { date: v['date'], type: v['type'], sex: v['sex'], quantity: v['quantity'] }, done: farm.say('breedersOut.done', { n: n(v, 'quantity') }) };
  },
};

const SIGNS: Array<[string, RegExp]> = [
  ['Diarrhée', /\b(diarrhee|diarre|biir)\b/], ['Abattement', /\b(abattu[a-z]*|abattement|fatigue[a-z]*|sonn)\b/], ['Mange peu', /\b(mangent? (peu|pas|plus)|appetit|bari lekk|lekkul|lekkuñu|lekkunu)\b/],
  ['Tousse', /\b(tousse[a-z]*|toux|seqet)\b/], ['Boite', /\b(boite[a-z]*|boitent|soox)\b/], ['Perd ses plumes', /\bplumes?\b/],
];

const sick: Action = {
  id: 'sick',
  heard: (s) => /\b(malades?|maladie|feebar|febar|tousse[a-z]*|diarrhee|boite[a-z]*|tawat)\b/.test(s),
  fields: [
    { key: 'where', kind: 'choice', ask: 'ask.deathWhere', none: 'none.lot', noun: LOT, from: (_v, farm) => animalChoices(farm) },
    { key: 'sign', kind: 'choice', free: true, ask: 'ask.sign', none: 'none.lot', from: async () => SIGNS.map(([value, said]) => ({ value, label: serverText(value), said })) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const label = (await animalChoices(farm)).find((c) => c.value === v['where'])?.label.split(' · ')[0] ?? '';
    const sign = String(v['sign']).replace(/^new:/, '').slice(0, 80);
    return { title: farm.say('sick.title', { name: label }), lines: [serverText(sign), farm.day(String(v['date']))], path: '/health/episodes', body: { target: { kind: isPool(v, 'where') ? 'BREEDER_POOL' : 'LOT', ref: refOf(v, 'where') }, startedOn: v['date'], symptoms: [sign] }, done: farm.say('sick.done') };
  },
};

const episodes = (farm: Farm) => farm.get<HealthEpisode[]>('/health/episodes', { state: 'open' });
const episodeField = { key: 'episode', kind: 'choice' as const, ask: 'ask.episode', none: 'none.episode', from: async (_v: Values, farm: Farm) => (await episodes(farm)).map((e) => ({ value: e.id, label: `${serverText(e.target.label)} · ${e.symptoms[0] ?? ''}`, names: [e.target.label] })) };

/** Le produit et la dose sont ceux que la personne dit : l'assistant n'en propose jamais (ADR 0008). */
const treat: Action = {
  id: 'treat',
  heard: (s) => /\b(traite[a-z]*|soigne[a-z]*|medicament|garab|faj|fajal)\b/.test(s) && !SAID.buy.test(s) && !/\b(depense|stock)\b/.test(s),
  fields: [
    episodeField,
    { key: 'product', kind: 'text', ask: 'ask.product' },
    { key: 'dose', kind: 'text', ask: 'ask.dose' },
    { key: 'source', kind: 'choice', ask: 'ask.advice', none: 'none.episode', from: async (_v, farm) => coded(farm, 'advice', [['VETERINARIAN', /\b(veterinaire|veto|docteur)\b/], ['PACKAGE_LEAFLET', /\bnotice\b/], ['VALIDATED_PROTOCOL', /\bprotocole\b/], ['INTERNAL_EXPERIENCE', /\b(habitude|moi|man)\b/]]) },
    dayField,
  ],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    return { title: String(v['product']).slice(0, 120), lines: [String(v['dose']), farm.label('advice', String(v['source'])), farm.day(String(v['date']))], path: `/health/episodes/${v['episode']}/treatments`, body: { date: v['date'], productName: String(v['product']).slice(0, 120), dose: String(v['dose']).slice(0, 120), adviceSource: v['source'] }, done: farm.say('treat.done') };
  },
};

const healed: Action = {
  id: 'healed',
  heard: (s) => /\b(gueris?|guerie?s?|guerison|wer|weer na)\b/.test(s),
  fields: [episodeField, dayField],
  async prepare(v, farm) {
    const e = (await episodes(farm)).find((x) => x.id === v['episode'])!;
    return { title: farm.say('healed.title', { name: serverText(e.target.label) }), lines: [e.symptoms.map(serverText).join(', '), farm.day(String(v['date']))], path: `/health/episodes/${e.id}/close`, body: { date: v['date'] }, done: farm.say('healed.done') };
  },
};

const vaccinated: Action = {
  id: 'vaccinated',
  heard: (s) => /\b(vaccin[a-z]*|naq|naqq?)\b/.test(s) && !SAID.buy.test(s),
  fields: [{ key: 'vaccination', kind: 'choice', ask: 'ask.vaccination', none: 'none.vaccination', noun: LOT, from: async (_v, farm) => (await farm.get<Vaccination[]>('/vaccinations', { state: 'open' })).map((x) => ({ value: x.id, label: `${x.vaccine} · ${x.lotCode}`, names: [x.vaccine, x.lotCode], number: Number(/(\d+)$/.exec(x.lotCode)?.[1]) })) }, dayField],
  async prepare(v, farm) {
    const late = notFuture(v, farm);
    if (late) return late;
    const x = (await farm.get<Vaccination[]>('/vaccinations', { state: 'open' })).find((y) => y.id === v['vaccination'])!;
    return { title: farm.say('vaccine.title', { name: x.vaccine }), lines: [x.lotCode, farm.day(String(v['date']))], path: `/vaccinations/${x.id}/done`, body: { date: v['date'] }, done: farm.say('vaccine.done') };
  },
};

/** Du plus précis au plus général : la première action reconnue l'emporte. */
export const FARM_ACTIONS: Action[] = [
  candling, turning, closeBatch, closeLot, load, transfer, removal, hatch, breedersIn, breedersOut, healed, vaccinated, treat, sick, death,
  bySex('split', /\b(separe[a-z]*|par sexe|xaaj|xajale)\b/), bySex('promote', /\b(garde[a-z]*|garder|dencal)\b.*\b(reproduct[a-z]*|ponte)\b/), move, weigh, adjust, eggExit, laying,
];
