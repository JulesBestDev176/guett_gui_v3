import { describe, expect, it } from 'vitest';
import { maskDate, monthGrid, parseTyped, shiftMonth } from './calendar';

describe('calendrier de saisie', () => {
  it('place le 1er décembre 2026 sous mardi et grise les jours après la limite', () => {
    const g = monthGrid('2026-12', null, '2026-12-25');
    expect(g.blanks).toBe(1);
    expect(g.days).toHaveLength(31);
    expect(g.days.filter((d) => d.disabled).map((d) => d.day)).toEqual([26, 27, 28, 29, 30, 31]);
  });

  it('change de mois en passant l’année', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('met les barres pendant la frappe', () => {
    expect(['2', '251', '25122', '25122026'].map(maskDate)).toEqual(['2', '25/1', '25/12/2', '25/12/2026']);
  });

  it('distingue une date incomplète d’une date qui n’existe pas', () => {
    expect(parseTyped('25/12')).toBeNull();
    expect(parseTyped('31/02/2026')).toBe('invalid');
    expect(parseTyped('29/02/2028')).toBe('2028-02-29');
  });
});
