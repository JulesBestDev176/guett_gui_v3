import { addDays, isLocalDate } from '@guettgui/domain';

export type PurchaseAgeUnit = 'days' | 'months';

/** Une date invalide ou un âge invalide renvoie null. Un âge absent reste inconnu. */
export function estimateHatchDate(date: string, age: number | null, unit: PurchaseAgeUnit): string | null | undefined {
  if (age === null) return undefined;
  if (!isLocalDate(date) || !Number.isSafeInteger(age) || age < 0) return null;
  if (age > (unit === 'days' ? 36500 : 1200)) return null;
  if (unit === 'days') return addDays(date, -age);

  const birth = new Date(date + 'T00:00:00Z');
  const day = birth.getUTCDate();
  birth.setUTCDate(1);
  birth.setUTCMonth(birth.getUTCMonth() - age);
  const endOfMonth = new Date(birth);
  endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
  birth.setUTCDate(Math.min(day, endOfMonth.getUTCDate()));
  return birth.toISOString().slice(0, 10);
}
