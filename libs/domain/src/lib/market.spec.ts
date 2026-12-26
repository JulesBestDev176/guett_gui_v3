import { describe, expect, it } from 'vitest';
import { adPeriod, adPrice, adState, categoryCode, minutesUntilDay, searchable } from './market';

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
  it('cherche sans accents et fabrique un code de catégorie', () => {
    expect(searchable('Œufs à couver', null, 'Thiès')).toBe('oeufs a couver thies');
    expect(categoryCode('Œufs à couver')).toBe('OEUFS_A_COUVER');
    expect(categoryCode('***')).toBe('');
  });
});
