import { addDays, type LocalDate } from '@guettgui/domain';
import { fromArabic } from './arabic';

/** Lecture d'une phrase dictée en français, en wolof ou en arabe. Tout se passe sur le téléphone, donc aussi hors ligne. */

/** Sans accents, majuscules ni ponctuation : la dictée n'est pas régulière. L'arabe est ramené aux mots français connus. */
export function plain(text: string): string {
  return fromArabic(text).toLowerCase().replace(/œ/g, 'oe').replace(/ŋ/g, 'n').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
}

/** « ñaar », « naar » et « nar » se valent : le wolof dicté double ou non ses lettres. */
export const squash = (word: string) => word.replace(/(.)\1+/g, '$1');

/** Nombre lu dans la phrase, avec sa place : chaque question réclame le sien. */
export interface Num {
  value: number;
  /** Premier mot et mot suivant la fin. */
  from: number;
  to: number;
  /** « un » ou « benn » seul : souvent un article, on ne s'y fie que si le mot voisin confirme. */
  weak: boolean;
}

const SMALL: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
};
const TENS: Record<string, number> = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
/** Clés sans lettres doublées ; la forme en -i relie le nombre à ce qui est compté (« ñaari nen »). */
const WOLOF: Record<string, number> = { ben: 1, beni: 1, nar: 2, nari: 2, net: 3, neti: 3, nent: 4, nenti: 4, jurom: 5, juromi: 5, fanwer: 30 };
const TEN = /^fuki?$/;
const HUNDRED = /^(cents?|temeri?)$/;
const THOUSAND = /^(mile|mil|juni?i?|june)$/;
/** « ak » (wolof) et « et » relient les parties d'un nombre. */
const AND = /^(ak|et)$/;

/** Tous les nombres de la phrase, en chiffres, en français ou en wolof. */
export function numbers(words: string[]): Num[] {
  const found: Num[] = [];
  let i = 0;
  while (i < words.length) {
    const n = readNumber(words, i);
    if (n) {
      found.push(n);
      i = n.to;
    } else i++;
  }
  return found;
}

function readNumber(words: string[], from: number): Num | null {
  let total = 0;
  let group = 0;
  let pending: number | null = null;
  let i = from;
  let last = -1;
  /** Plus petit palier déjà lu : « 200 ak 3 » continue le nombre, « 24 ak 2 » en commence un autre. */
  let floor = Infinity;
  for (; i < words.length; i++) {
    const raw = words[i]!;
    const w = squash(raw);
    if (last >= 0 && AND.test(w)) {
      const next = words[i + 1] ? squash(words[i + 1]!) : '';
      const unit = SMALL[words[i + 1] ?? ''] ?? TENS[words[i + 1] ?? ''] ?? WOLOF[next] ?? (TEN.test(next) ? 10 : null);
      if (unit == null || floor <= unit || pending !== null && !(w === 'et' && pending >= 20)) break;
      continue;
    }
    if (/^\d+$/.test(raw)) {
      if (pending !== null || /^\d{4,}$/.test(raw) && last >= 0) break;
      pending = Number(raw);
      while (raw.length <= 3 && pending > 0 && /^\d{3}$/.test(words[i + 1] ?? '')) pending = pending * 1000 + Number(words[++i]);
      floor = 1;
    } else if (THOUSAND.test(w)) {
      total += (group + (pending ?? 0) || 1) * 1000;
      group = 0;
      pending = null;
      floor = 1000;
    } else if (HUNDRED.test(w)) {
      group += (pending || 1) * 100;
      pending = null;
      floor = 100;
    } else if (TEN.test(w)) {
      if (pending !== null && pending > 9) break;
      group += (pending || 1) * 10;
      pending = null;
      floor = 10;
    } else if (w in WOLOF) {
      const v = WOLOF[w]!;
      // juróom ñaar = 5 + 2 = 7
      if (pending === 5 && v < 5 && squash(words[last]!).startsWith('jurom')) pending += v;
      else if (pending === null) pending = v;
      else break;
      if (v === 30) {
        group += 30;
        pending = null;
        floor = 10;
      } else floor = 1;
    } else if (raw in TENS) {
      const v = TENS[raw]!;
      if (pending === 4 && v === 20) pending = 80;
      else if (pending === null) pending = v;
      else break;
      floor = 10;
    } else if (raw in SMALL) {
      const v = SMALL[raw]!;
      if (pending === null) pending = v;
      else if (pending >= 20 && pending % 10 === 0 && (v < 10 || pending === 60 || pending === 80)) pending += v;
      else if (pending % 10 === 0 && pending % 20 === 10 && pending >= 70 && v > 6 && v < 10) pending += v;
      else if (pending === 10 && v > 6 && v < 10) pending += v;
      else break;
      floor = 1;
    } else break;
    last = i;
  }
  if (last < 0) return null;
  const alone = last === from && /^(un|une|beni?|been)$/.test(squash(words[from]!));
  return { value: total + group + (pending ?? 0), from, to: last + 1, weak: alone };
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const WOLOF_DAYS: Record<string, number> = { diber: 0, altine: 1, talata: 2, alarba: 3, alxemes: 4, alxames: 4, ajuma: 5, aljuma: 5, gawu: 6, aser: 6 };
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

/** Jour dit dans la phrase, et les mots qu'il occupe (un « 12 » de date n'est pas une quantité). */
export function dayIn(words: string[], nums: Num[], today: LocalDate, future = false): { date: LocalDate; from: number; to: number } | null {
  for (const [i, w] of words.entries()) {
    const at = (days: number, from = i, to = i + 1) => ({ date: addDays(today, days), from, to });
    if (w === 'hier' && words[i - 1] === 'avant' || /^(avanthier|berkademb|barkidemb)$/.test(w)) return at(-2);
    if (w === 'hier' || w === 'demb') return at(-1);
    if (/^(tey|aujourd|aujourdhui)$/.test(w)) return at(0);
    if (w === 'apres' && words[i + 1] === 'demain') return at(2, i, i + 2);
    if (/^(demain|suba|elek|ellek)$/.test(w)) return at(1);
    const n = nums.find((x) => x.to === i);
    if (n && /^(jours?|fan)$/.test(w)) {
      const before = words[n.from - 1];
      if (before === 'dans') return at(n.value, n.from - 1);
      if (words[n.from - 2] === 'il' && before === 'a' || words[n.from - 3] === 'il') return at(-n.value, n.from - 3);
    }
    const month = MONTHS.indexOf(w);
    if (month >= 0 && n && n.value >= 1 && n.value <= 31) {
      const year = Number(today.slice(0, 4));
      const make = (y: number) => `${y}-${String(month + 1).padStart(2, '0')}-${String(n.value).padStart(2, '0')}` as LocalDate;
      const date = make(year);
      // Sans année : le jour le plus proche dans le sens attendu.
      return { date: future && date < today ? make(year + 1) : !future && date > today ? make(year - 1) : date, from: n.from, to: i + 1 };
    }
    const weekday = DAYS.indexOf(w) >= 0 ? DAYS.indexOf(w) : WOLOF_DAYS[squash(w)];
    if (weekday !== undefined) {
      const now = new Date(`${today}T12:00:00Z`).getUTCDay();
      return at(future ? (weekday - now + 7) % 7 || 7 : -((now - weekday + 7) % 7));
    }
  }
  return null;
}

/** Écart d'une ou deux lettres accepté dans un nom assez long : « rainbo » pour « Rainbow ». */
function close(a: string, b: string): boolean {
  if (a === b) return true;
  const allowed = b.length >= 8 ? 2 : b.length >= 5 ? 1 : 0;
  if (!allowed || Math.abs(a.length - b.length) > allowed) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]! <= allowed;
}

/** Où le nom est dit dans la phrase, ou `null`. */
export function nameAt(words: string[], name: string): { from: number; to: number } | null {
  const target = plain(name).split(' ').filter(Boolean).map(squash);
  if (!target.length) return null;
  const said = words.map(squash);
  const from = said.findIndex((_, i) => target.every((t, k) => said[i + k] !== undefined && close(said[i + k]!, t)));
  return from < 0 ? null : { from, to: from + target.length };
}

export const YES = /^(oui|ok|okay|d accord|vas y|enregistre|valide|confirme|c est bon|waaw|waw|wau|baax na|bax na|bind ko|denc ko)\b/;
export const NO = /^(non|annule|annuler|stop|laisse|deedeet|dedet|dedeet|bayyil|bayil)\b/;
