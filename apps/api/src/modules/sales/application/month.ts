import { fromLocal } from '../../../core/dates';

/** Bornes `[1er du mois, 1er du mois suivant[` d'un mois `YYYY-MM` en colonnes `date`. */
export function monthBounds(month: string): { gte: Date; lt: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { gte: fromLocal(`${month}-01`), lt: fromLocal(`${next}-01`) };
}

/** Dernier jour `YYYY-MM-DD` d'un mois `YYYY-MM`. */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}
