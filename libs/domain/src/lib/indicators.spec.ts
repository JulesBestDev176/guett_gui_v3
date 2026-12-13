import { aggregateRates, percent, rate } from './indicators';

describe('indicators', () => {
  it('R-T-8 dénominateur nul ⇒ null et raison, jamais 0 %', () => {
    const r = rate(0, 0);
    expect(r.value).toBeNull();
    expect(r.reason).toBe('NO_DATA');
  });
  it('R-T-8 exemple de référence : 40/48 = 83 %, 20/30 = 67 %', () => {
    expect(percent(rate(40, 48))).toBe(83);
    expect(percent(rate(20, 30))).toBe(67);
  });
  it('agrège par somme des numérateurs', () => {
    expect(aggregateRates([rate(1, 2), rate(3, 8)]).value).toBe(0.4);
  });
});
