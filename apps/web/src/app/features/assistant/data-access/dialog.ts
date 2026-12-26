import type { LocalDate } from '@guettgui/domain';
import { dayIn, nameAt, numbers, plain, type Num } from './words';

/** Ce que l'assistant sait de l'élevage : lecture par l'API, formats et phrases dans la langue choisie. */
export interface Farm {
  today: LocalDate;
  me: { id: string; name: string } | null;
  currency: { code: string; minorUnits: number };
  firstVaccine?: string;
  get<T>(path: string, params?: Record<string, string | number | boolean>): Promise<T>;
  /** Phrase de l'assistant (`i18n/fr.json`, `i18n/wo.json`). */
  say(key: string, params?: Record<string, string | number>): string;
  /** Libellé d'un code déjà traduit dans l'application (`removal.CRACKED`). */
  label(group: string, code: string): string;
  money(minor: number): string;
  number(n: number): string;
  day(date: string): string;
}

export type Values = Record<string, unknown>;

export interface Choice {
  value: string;
  label: string;
  /** Noms sous lesquels on le dit ; le libellé par défaut. */
  names?: string[];
  /** Numéro sous lequel on le dit (« lot 31 »). */
  number?: number;
  /** Mots qui le désignent sans le nommer (« cassés »). */
  said?: RegExp;
}

interface Base {
  key: string;
  /** Question posée quand il manque ; clé de phrase. */
  ask: string;
  when?: (v: Values) => boolean;
  /** Champ à connaître d'abord : ses choix en dépendent. */
  needs?: string;
  /** Valeur prise si rien n'est dit : la question n'est alors pas posée. */
  otherwise?: (v: Values, farm: Farm) => unknown;
}
export type Field = Base & (
  | { kind: 'count'; near?: RegExp; min?: number }
  | { kind: 'money'; near?: RegExp; suggest?: (v: Values, farm: Farm) => Choice[] }
  | { kind: 'measure'; units: Array<{ said: RegExp; times: number }> }
  | { kind: 'day'; future?: boolean; suggest?: (v: Values, farm: Farm) => Choice[] }
  | { kind: 'text'; pick?: (raw: string) => string | null; suggest?: (v: Values, farm: Farm) => Choice[] }
  | { kind: 'choice'; from: (v: Values, farm: Farm) => Promise<Choice[]>; noun?: RegExp; none: string; /** Accepte un nom hors liste. */ free?: boolean; pick?: (raw: string) => string | null }
);

/** Saisie prête : ce qui est montré pour accord, puis ce qui est envoyé. */
export interface Ready {
  title: string;
  lines: string[];
  path: string;
  body: object;
  /** Nom de la saisie dans la file d'envoi ; absent si elle exige le réseau. */
  offline?: string;
  done: string;
}

export interface Action {
  id: string;
  /** Reconnaît la demande dans la phrase sans accents. */
  heard: (said: string) => boolean;
  fields: Field[];
  /** Vérifie et prépare la saisie, ou explique pourquoi elle est impossible. */
  prepare: (v: Values, farm: Farm) => Promise<Ready | { stop: string }>;
}

export type Step =
  | { kind: 'ask'; question: string; choices: Choice[] }
  | { kind: 'confirm'; ready: Ready }
  | { kind: 'stop'; text: string };

/** Unités parlées qui ne valent pas l'unité de la devise : en wolof, un « dërëm » fait 5 francs. */
const SPOKEN_MONEY: Record<string, Record<string, number>> = { XOF: { derem: 5, derom: 5 } };
const MONEY_WORD = /^(f|francs?|cfa|fcfa|farang|derem|derom|euros?)$/;
const FREE_NAME = 'new:';

/** Nom donné hors liste (nouveau client), ou `null` si c'est un choix de la liste. */
export const freeName = (value: unknown) => (typeof value === 'string' && value.startsWith(FREE_NAME) ? value.slice(FREE_NAME.length) : null);

class Phrase {
  readonly plain: string;
  readonly words: string[];
  readonly nums: Num[];
  private readonly used = new Set<number>();

  constructor(readonly raw: string) {
    this.plain = plain(raw);
    this.words = this.plain.split(' ').filter(Boolean);
    this.nums = numbers(this.words);
  }

  use(from: number, to: number) {
    for (let i = from; i < to; i++) this.used.add(i);
  }
  free(n: Num) {
    for (let i = n.from; i < n.to; i++) if (this.used.has(i)) return false;
    return true;
  }
  isMoney(n: Num) {
    return MONEY_WORD.test(this.words[n.to] ?? '');
  }
  /** Mots qui suivent un nombre, jusqu'au nombre suivant. */
  after(n: Num, count = 3): string {
    const next = this.nums.find((x) => x.from >= n.to)?.from ?? this.words.length;
    return this.words.slice(n.to, Math.min(n.to + count, next)).join(' ');
  }
  before(n: Num): string {
    return this.words[n.from - 1] ?? '';
  }
}

/** Une saisie en cours : elle lit ce qui est dit, demande ce qui manque, puis prépare l'enregistrement. */
export class Dialog {
  private readonly values: Values = {};
  private asked: Field | null = null;
  private choices: Choice[] = [];
  /** Choix restreints par ce qui a été dit (deux lots de la même race). */
  private readonly narrowed = new Map<string, Choice[]>();

  constructor(readonly action: Action, private readonly farm: Farm) {}

  async hear(raw: string): Promise<Step> {
    const phrase = new Phrase(raw);
    const asked = this.asked;
    if (asked) await this.read(asked, phrase, true);
    await this.readAll(phrase, !asked);
    return this.next();
  }

  /** Réponse touchée du doigt. */
  async choose(value: string): Promise<Step> {
    const f = this.asked;
    if (f) this.values[f.key] = f.kind === 'money' || f.kind === 'count' ? Number(value) : value;
    return this.next();
  }

  /** Correction avant accord (« non, 22 ») ; `null` si la phrase ne change rien. */
  async amend(raw: string): Promise<Step | null> {
    const phrase = new Phrase(raw);
    const before = JSON.stringify(this.values);
    const kept = { ...this.values };
    for (const f of this.order()) {
      if (f.when && !f.when(this.values)) continue;
      delete this.values[f.key];
      await this.read(f, phrase, false);
      this.values[f.key] ??= kept[f.key];
    }
    return JSON.stringify(this.values) === before ? null : this.next();
  }

  /** Les nombres rattachés à un mot précis sont lus avant la quantité principale. */
  private order(): Field[] {
    const rank = (f: Field) => (f.kind === 'day' ? 0 : f.kind === 'measure' ? 1 : f.kind === 'choice' ? 2 : f.kind === 'money' ? 3 : f.kind === 'count' ? (f.near ? 4 : 5) : 6);
    return [...this.action.fields].sort((a, b) => rank(a) - rank(b));
  }

  private async readAll(phrase: Phrase, first: boolean) {
    for (const f of this.order()) {
      if (this.values[f.key] !== undefined || (f.when && !f.when(this.values)) || (f.needs && this.values[f.needs] === undefined)) continue;
      if (f.kind === 'text' && !f.pick) continue;
      // Après une question, une réponse courte ne remplit pas aussi la quantité principale.
      if (!first && f.kind === 'count' && !f.near) continue;
      await this.read(f, phrase, false);
    }
  }

  private async read(f: Field, p: Phrase, asked: boolean): Promise<void> {
    const set = (value: unknown, n?: { from: number; to: number }) => {
      this.values[f.key] = value;
      if (n) p.use(n.from, n.to);
    };
    const free = p.nums.filter((n) => p.free(n));
    switch (f.kind) {
      case 'day': {
        const d = dayIn(p.words, p.nums, this.farm.today, f.future);
        if (d) set(d.date, d);
        return;
      }
      case 'measure': {
        for (const n of free) {
          const unit = f.units.find((u) => u.said.test(p.words[n.to] ?? ''));
          if (unit) return set(n.value * unit.times, { from: n.from, to: n.to + 1 });
        }
        if (asked && free[0]) set(free[0].value * f.units[0]!.times, free[0]);
        return;
      }
      case 'money': {
        const n = f.near ? free.find((x) => f.near!.test(p.before(x)) || f.near!.test(p.after(x))) : (free.find((x) => p.isMoney(x)) ?? null);
        const amount = n ?? (asked ? free[0] : undefined);
        if (!amount || amount.value <= 0) return;
        const times = SPOKEN_MONEY[this.farm.currency.code]?.[p.words[amount.to] ?? ''] ?? 1;
        return set(amount.value * times * 10 ** this.farm.currency.minorUnits, { from: amount.from, to: amount.to + (p.isMoney(amount) ? 1 : 0) });
      }
      case 'count': {
        const n = f.near
          ? (free.find((x) => f.near!.test(p.after(x))) ?? free.find((x) => f.near!.test(p.before(x))))
          : free.find((x) => !x.weak && !p.isMoney(x));
        const count = n ?? (asked ? free[0] : f.near ? undefined : free.find((x) => !p.isMoney(x) && p.after(x, 1) && x.weak));
        if (count && count.value >= (f.min ?? 1)) return set(count.value, count);
        if (asked && (f.min ?? 1) === 0 && /\b(aucun|aucune|rien|zero|dara|amul)\b/.test(p.plain)) set(0);
        return;
      }
      case 'text': {
        const text = f.pick?.(p.raw) ?? (asked ? p.raw.trim() : null);
        if (text) set(text);
        return;
      }
      case 'choice': {
        const all = this.narrowed.get(f.key) ?? await f.from(this.values, this.farm);
        const picked = this.pick(f, all, p, asked);
        if (picked.length === 1) return set(picked[0]!.value);
        if (picked.length > 1 && picked.length < all.length) this.narrowed.set(f.key, picked);
        if (picked.length || !f.free) return;
        const name = f.pick?.(p.raw) ?? (asked ? p.raw.trim() : null);
        if (name) set(FREE_NAME + name);
      }
    }
  }

  private pick(f: Extract<Field, { kind: 'choice' }>, all: Choice[], p: Phrase, asked: boolean): Choice[] {
    const free = p.nums.filter((n) => p.free(n));
    const code = free.find((n) => f.noun?.test(p.before(n)) || (n.from > 1 && /^(numero|n|no)$/.test(p.before(n)))) ?? (asked ? free[0] : undefined);
    const byNumber = code ? all.filter((c) => c.number === code.value) : [];
    if (code && byNumber.length) {
      p.use(code.from, code.to);
      return byNumber;
    }
    // Le nom le plus long l'emporte : « 1 jour » ne doit pas masquer « 21 jours ».
    const named = all.flatMap((c) => {
      const spots = (c.names ?? [c.label]).flatMap((n) => nameAt(p.words, n) ?? []);
      return spots.length ? [{ c, spots, size: spots.reduce((a, s) => a + s.to - s.from, 0) }] : [];
    });
    const best = Math.max(0, ...named.map((x) => x.size));
    if (best) {
      const winners = named.filter((x) => x.size === best);
      for (const s of winners.flatMap((w) => w.spots)) p.use(s.from, s.to);
      return winners.map((w) => w.c);
    }
    return all.filter((c) => c.said?.test(p.plain));
  }

  private async next(): Promise<Step> {
    for (const f of this.action.fields) {
      if (this.values[f.key] !== undefined || (f.when && !f.when(this.values))) continue;
      this.choices = [];
      if (f.kind === 'choice') {
        const all = await f.from(this.values, this.farm);
        if (!all.length && !f.free) return { kind: 'stop', text: this.farm.say(f.none) };
        this.choices = this.narrowed.get(f.key) ?? all;
        // Un seul choix possible : il est pris, et la confirmation le montre.
        if (this.choices.length === 1 && !f.free && !f.otherwise) {
          this.values[f.key] = this.choices[0]!.value;
          continue;
        }
      } else if ('suggest' in f && f.suggest) this.choices = f.suggest(this.values, this.farm);
      const otherwise = await f.otherwise?.(this.values, this.farm);
      if (otherwise !== undefined) {
        this.values[f.key] = otherwise;
        continue;
      }
      this.asked = f;
      return { kind: 'ask', question: this.farm.say(f.ask), choices: this.choices };
    }
    this.asked = null;
    const ready = await this.action.prepare(this.values, this.farm);
    return 'stop' in ready ? { kind: 'stop', text: ready.stop } : { kind: 'confirm', ready };
  }
}
