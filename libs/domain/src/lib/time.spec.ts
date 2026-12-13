import { addDays, diffDays, fixedClock, isLocalDate, localDateOf, today } from './time';

describe('time', () => {
  it('R-T-7 jour local à Dakar à 23:59 UTC reste le même jour', () => {
    expect(localDateOf(new Date('2026-12-14T23:59:00Z'), 'Africa/Dakar')).toBe('2026-12-14');
  });
  it('R-T-12 jour local à Paris avec heure d’été bascule au lendemain', () => {
    expect(localDateOf(new Date('2026-07-01T22:30:00Z'), 'Europe/Paris')).toBe('2026-07-02');
  });
  it('R-T-7 diffDays traverse le changement d’heure sans erreur', () => {
    expect(diffDays('2026-03-30', '2026-03-28')).toBe(2);
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });
  it('today utilise la Clock injectée', () => {
    expect(today(fixedClock('2026-12-14T08:00:00Z'), 'Africa/Dakar')).toBe('2026-12-14');
  });
  it('valide les dates locales', () => {
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('2026-02-28')).toBe(true);
  });
});
