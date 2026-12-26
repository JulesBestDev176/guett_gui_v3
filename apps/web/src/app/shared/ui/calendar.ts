import type { LocalDate } from '@guettgui/domain';

/** Case du calendrier : une date, touchable ou non. */
export interface DayCell {
  date: string;
  day: number;
  disabled: boolean;
}

/** Jours d'un mois (« 2026-12 ») et nombre de cases vides avant le 1er, la semaine commençant le lundi. */
export function monthGrid(month: string, min: string | null, max: string | null): { blanks: number; days: DayCell[] } {
  const [y = 0, m = 1] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = Array.from({ length: count }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    return { date, day: i + 1, disabled: !allowed(date, min, max) };
  });
  return { blanks, days };
}

export function allowed(date: string, min: string | null, max: string | null): boolean {
  return (!min || date >= min) && (!max || date <= max);
}

export function shiftMonth(month: string, by: number): string {
  const [y = 0, m = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Met les barres au fil de la frappe : « 2512 » → « 25/12 ». */
export function maskDate(text: string): string {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** Lit « JJ/MM/AAAA ». `null` tant que la date est incomplète, `'invalid'` si elle n'existe pas (31/02). */
export function parseTyped(text: string): LocalDate | 'invalid' | null {
  const d = text.replace(/\D/g, '');
  if (d.length < 8) return null;
  const iso = `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
  const time = Date.parse(`${iso}T12:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === iso ? (iso as LocalDate) : 'invalid';
}
