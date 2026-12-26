import { describe, expect, it } from 'vitest';
import { adPeriod, adPrice, adState, categoryCode, dateLocale, marketLanguage, minutesUntilDay, paymentLink, searchable, statsWindow } from './market';

describe('Site d’annonces', () => {
  it('R-PA-2 le montant suit le prix du mois, la durée et la remise', () => {
    expect(adPrice(1000, 1, 0)).toBe(1000);
    expect(adPrice(1000, 6, 0)).toBe(6000);
    expect(adPrice(1000, 3, 10)).toBe(2700);
    expect(adPrice(0, 12, 0)).toBe(0);
  });
  it('R-PA-3 la durée part de la confirmation, et une prolongation s’ajoute à la fin', () => {
    expect(adPeriod(null, '2027-01-10', 1)).toEqual({ startsOn: '2027-01-10', endsOn: '2027-02-09' });
    expect(adPeriod('2027-02-09', '2027-02-09', 2)).toEqual({ startsOn: '2027-02-10', endsOn: '2027-04-09' });
    expect(adPeriod('2027-02-09', '2027-02-20', 1)).toEqual({ startsOn: '2027-02-20', endsOn: '2027-03-19' });
  });
  it('R-PA-4 l’état se déduit des dates et du dernier paiement', () => {
    const open = { decision: 'OPEN', endsOn: null, lastPayment: 'PENDING' } as const;
    expect(adState(open, '2027-01-10')).toBe('WAITING');
    expect(adState({ ...open, lastPayment: 'REFUSED' }, '2027-01-10')).toBe('REFUSED');
    const paid = { ...open, endsOn: '2027-02-09', lastPayment: 'CONFIRMED' } as const;
    expect(adState(paid, '2027-02-09')).toBe('ONLINE');
    expect(adState(paid, '2027-02-10')).toBe('ENDED');
    expect(adState({ ...paid, lastPayment: 'PENDING' }, '2027-02-01')).toBe('ONLINE');
    expect(adState({ ...paid, lastPayment: 'PENDING' }, '2027-02-10')).toBe('WAITING');
    expect(adState({ ...paid, decision: 'BLOCKED' }, '2027-02-01')).toBe('BLOCKED');
  });
  it('R-PA-8 un message ne part jamais la nuit', () => {
    expect(minutesUntilDay('10:30')).toBe(0);
    expect(minutesUntilDay('00:05')).toBe(535);
    expect(minutesUntilDay('21:00')).toBe(720);
  });
  it('R-PA-11 compare une période à la précédente, de même longueur', () => {
    const week = statsWindow('2027-03-03', 'week');
    expect(week).toMatchObject({ from: '2027-02-25', before: { from: '2027-02-18', to: '2027-02-24' } });
    expect([week.points.length, week.points.at(-1)]).toEqual([7, '2027-03-03']);
    expect(statsWindow('2027-03-03', 'month').points).toHaveLength(30);
    const year = statsWindow('2027-03-31', 'year');
    expect(year).toMatchObject({ from: '2026-04-01', before: { from: '2025-04-01', to: '2026-03-31' } });
    expect([year.points[0], year.points.at(-1), year.points.length]).toEqual(['2026-04', '2027-03', 12]);
  });
  it('R-PA-2 le lien de paiement porte le montant exact', () => {
    expect(paymentLink('https://pay.wave.com/m/M_x/c/sn', 3000)).toEqual({ url: 'https://pay.wave.com/m/M_x/c/sn?amount=3000', wave: true });
    expect(paymentLink('https://exemple.test/payer', 3000)).toEqual({ url: 'https://exemple.test/payer', wave: false });
    expect(paymentLink('', 3000)).toBeNull();
    expect(paymentLink('javascript:alert(1)', 3000)).toBeNull();
  });
  it('cherche sans accents et fabrique un code de catégorie', () => {
    expect(searchable('Œufs à couver', null, 'Thiès')).toBe('oeufs a couver thies');
    expect(categoryCode('Œufs à couver')).toBe('OEUFS_A_COUVER');
    expect(categoryCode('***')).toBe('');
  });

  it('R-PA-13 une langue inconnue donne le français, et les dates arabes gardent les chiffres 0-9', () => {
    expect([marketLanguage('ar'), marketLanguage('de'), marketLanguage(undefined)]).toEqual(['ar', 'fr', 'fr']);
    const day = (l: 'fr' | 'ar') => new Intl.DateTimeFormat(dateLocale(l, 'fr-SN'), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date('2026-12-26T00:00:00Z'));
    expect([day('fr'), day('ar')]).toEqual(['26 décembre', '26 ديسمبر']);
  });
});
