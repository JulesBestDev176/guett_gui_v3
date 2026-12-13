import {
  canSellAs, closeLotOnSettingChange, eggAge, eggFreshness, eggLotCode, fertilityOf,
  isValidForIncubation, lotPeriodFor, proposeFifo, usableEggs,
} from './eggs';
import { STARTER_EGG_SETTINGS as S } from './settings';

describe('eggs', () => {
  it('R-P-1 aptes = collectés − défauts, jamais négatif', () => {
    expect(usableEggs(5, [1, 0])).toBe(4);
    expect(() => usableEggs(2, [3])).toThrow();
  });
  it('R-P-2 nouveau lot de N = 7 jours puis rattachement', () => {
    const first = lotPeriodFor('2026-12-01', 7);
    expect(first.period.endDate).toBe('2026-12-07');
    expect(lotPeriodFor('2026-12-07', 7, first.period).isNew).toBe(false);
    expect(lotPeriodFor('2026-12-08', 7, first.period).isNew).toBe(true);
  });
  it('R-P-2 avec N = 2 jours', () => {
    const lot = lotPeriodFor('2026-12-01', 2).period;
    expect(lot.endDate).toBe('2026-12-02');
    expect(lotPeriodFor('2026-12-03', 2, lot).isNew).toBe(true);
  });
  it('R-P-2b changer N clôt le lot ouvert la veille', () => {
    const lot = lotPeriodFor('2026-12-01', 7).period;
    expect(closeLotOnSettingChange(lot, '2026-12-04').endDate).toBe('2026-12-03');
  });
  it('R-P-3 code de lot', () => {
    expect(eggLotCode('GOL', 2026, 12)).toBe('L-GOL-2026-012');
    expect(eggLotCode('GOL', 2026, 12, 'G2')).toBe('L-GOL-2026-012-G2');
  });
  it('R-P-4 âge en jours', () => {
    expect(eggAge('2026-12-01', '2026-12-08')).toBe(7);
  });
  it('R-P-6 œuf de 7 jours accepté, 8 jours refusé', () => {
    expect(isValidForIncubation('2026-12-01', '2026-12-08', 'FERTILE_EXPECTED', S)).toBe(true);
    expect(isValidForIncubation('2026-12-01', '2026-12-09', 'FERTILE_EXPECTED', S)).toBe(false);
  });
  it('R-P-7 états frais / bientôt / périmé', () => {
    expect(eggFreshness(2, S)).toBe('FRESH');
    expect(eggFreshness(5, S)).toBe('SOON');
    expect(eggFreshness(8, S)).toBe('EXPIRED');
  });
  it('R-P-8 proposition FIFO des plus anciens', () => {
    const r = proposeFifo(
      [
        { id: 'b', collectedOn: '2026-12-07', available: 5, fertility: 'FERTILE_EXPECTED' },
        { id: 'a', collectedOn: '2026-12-06', available: 4, fertility: 'FERTILE_EXPECTED' },
        { id: 'old', collectedOn: '2026-12-01', available: 3, fertility: 'FERTILE_EXPECTED' },
      ],
      8,
      '2026-12-12',
      (c, age) => isValidForIncubation(c.collectedOn, '2026-12-12', c.fertility, S) && age >= 0,
    );
    expect(r.allocations.map((a) => [a.collectionId, a.quantity])).toEqual([['a', 4], ['b', 4]]);
    expect(r.missing).toBe(0);
  });
  it('R-P-10 sans mâle ⇒ non fécondé, jamais en couveuse', () => {
    expect(fertilityOf(0)).toBe('NON_FERTILE');
    expect(isValidForIncubation('2026-12-10', '2026-12-11', 'NON_FERTILE', S)).toBe(false);
  });
  it('R-P-11 vente à couver ≤ 7 j fécondé ; consommation ≤ 21 j', () => {
    expect(canSellAs('HATCHING_EGG', 3, 'NON_FERTILE', S)).toBe(false);
    expect(canSellAs('HATCHING_EGG', 8, 'FERTILE_EXPECTED', S)).toBe(false);
    expect(canSellAs('TABLE_EGG', 15, 'NON_FERTILE', S)).toBe(true);
    expect(canSellAs('TABLE_EGG', 22, 'NON_FERTILE', S)).toBe(false);
  });
  it('R-P-9 la proposition ne dépasse jamais le disponible', () => {
    const r = proposeFifo([{ id: 'a', collectedOn: '2026-12-10', available: 2, fertility: 'FERTILE_EXPECTED' }], 5, '2026-12-11', () => true);
    expect(r.allocations[0]?.quantity).toBe(2);
    expect(r.missing).toBe(3);
  });
});
