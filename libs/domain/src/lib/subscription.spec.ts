import { describe, expect, it } from 'vitest';
import { addedSeatsPrice, addMonths, renewalPeriod, subscriptionPrice, subscriptionStatus, type SubscriptionTerms } from './subscription';

const policy = { graceDays: 7, reminderDays: 7 };
const paid = (endsOn: string): SubscriptionTerms => ({ kind: 'PAID', endsOn, suspended: false });

describe('Abonnement', () => {
  it('R-AB-1 l’état se déduit des dates : actif, rappel, délai, expiré', () => {
    const t = paid('2027-01-31');
    expect(subscriptionStatus(t, '2027-01-10', policy)).toMatchObject({ state: 'ACTIVE', writable: true, daysLeft: 21, remind: false, locksOn: '2027-02-08' });
    expect(subscriptionStatus(t, '2027-01-24', policy).remind).toBe(false);
    expect(subscriptionStatus(t, '2027-01-25', policy).remind).toBe(true);
    expect(subscriptionStatus(t, '2027-01-31', policy)).toMatchObject({ state: 'ACTIVE', daysLeft: 0 });
    expect(subscriptionStatus(t, '2027-02-01', policy)).toMatchObject({ state: 'GRACE', writable: true });
    expect(subscriptionStatus(t, '2027-02-07', policy)).toMatchObject({ state: 'GRACE', writable: true });
    expect(subscriptionStatus(t, '2027-02-08', policy)).toMatchObject({ state: 'EXPIRED', writable: false });
  });

  it('R-AB-1 l’essai suit les mêmes dates, l’offert n’a pas de fin', () => {
    expect(subscriptionStatus({ ...paid('2027-01-31'), kind: 'TRIAL' }, '2027-01-10', policy).state).toBe('TRIAL');
    expect(subscriptionStatus({ kind: 'FREE', endsOn: null, suspended: false }, '2030-01-01', policy)).toMatchObject({ state: 'FREE', writable: true, locksOn: null });
  });

  it('R-AB-2 une suspension bloque les saisies, même offert', () => {
    expect(subscriptionStatus({ ...paid('2027-01-31'), suspended: true }, '2027-01-10', policy)).toMatchObject({ state: 'SUSPENDED', writable: false });
    expect(subscriptionStatus({ kind: 'FREE', endsOn: null, suspended: true }, '2027-01-10', policy).writable).toBe(false);
  });

  it('R-AB-3 un renouvellement suit la période en cours, ou part d’aujourd’hui après le blocage', () => {
    expect(renewalPeriod(paid('2027-01-31'), '2027-01-20', 1, policy)).toEqual({ startsOn: '2027-02-01', endsOn: '2027-02-28' });
    expect(renewalPeriod(paid('2027-01-31'), '2027-02-05', 3, policy)).toEqual({ startsOn: '2027-02-01', endsOn: '2027-04-30' });
    expect(renewalPeriod(paid('2027-01-31'), '2027-03-10', 12, policy)).toEqual({ startsOn: '2027-03-10', endsOn: '2028-03-09' });
    expect(renewalPeriod({ kind: 'FREE', endsOn: null, suspended: false }, '2027-03-10', 1, policy)).toEqual({ startsOn: '2027-03-10', endsOn: '2027-04-09' });
  });

  it('ajoute des mois en respectant les mois courts et l’année', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2027-12-15', 1)).toBe('2028-01-15');
  });

  it('R-AB-4 prix = (base + collaborateurs) × mois − remise, arrondi à l’unité', () => {
    const tariff = { baseMinor: 2000, perSeatMinor: 1000 };
    expect(subscriptionPrice(tariff, 3, 1, 0)).toBe(5000);
    expect(subscriptionPrice(tariff, 3, 6, 10)).toBe(27000);
    expect(subscriptionPrice(tariff, 3, 12, 20)).toBe(48000);
    expect(addedSeatsPrice(tariff, 2, 15)).toBe(1000);
    expect(addedSeatsPrice(tariff, -1, 15)).toBe(0);
  });
});
