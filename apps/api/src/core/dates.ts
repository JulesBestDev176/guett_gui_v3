import type { LocalDate } from '@guettgui/domain';

/** Colonnes `date` PostgreSQL ↔ jour local `YYYY-MM-DD` (jamais de fuseau implicite). */
export function toLocal(d: Date): LocalDate;
export function toLocal(d: Date | null): LocalDate | null;
export function toLocal(d: Date | null): LocalDate | null {
  return d ? (d.toISOString().slice(0, 10) as LocalDate) : null;
}

export function fromLocal(s: string): Date;
export function fromLocal(s: string | null | undefined): Date | null;
export function fromLocal(s: string | null | undefined): Date | null {
  return s ? new Date(`${s}T00:00:00.000Z`) : null;
}

export function iso(d: Date): string;
export function iso(d: Date | null): string | null;
export function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}
