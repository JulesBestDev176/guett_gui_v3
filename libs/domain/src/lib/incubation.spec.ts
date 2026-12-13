import {
  batchCalendar, canRemove, checkCandling, checkClose, checkHatch, checkLoad, eggsPresent,
  incubationDay, needsTurning, occupancy, placesFreedByCandling, turningSlots,
} from './incubation';
import { STARTER_BREED_PARAMS as P } from './settings';

describe('incubation', () => {
  it('R-I-4 R-I-5 calendrier J7 / J21 / J22 / J24', () => {
    const c = batchCalendar('2026-12-05', P);
    expect(c.candlingOn).toBe('2026-12-12');
    expect(c.hatchStartOn).toBe('2026-12-26');
    expect(c.transferOn).toBe('2026-12-27');
    expect(c.closeOn).toBe('2026-12-29');
  });
  it('R-I-5 deux chargements ⇒ deux calendriers', () => {
    expect(batchCalendar('2026-12-01', P).candlingOn).not.toBe(batchCalendar('2026-12-05', P).candlingOn);
    expect(incubationDay('2026-12-05', '2026-12-12')).toBe(7);
  });
  it('R-I-1 occupation', () => {
    expect(occupancy([{ loaded: 12, removed: 3, hatched: 0, transferred: 0 }, { loaded: 10, removed: 0, hatched: 8, transferred: 8 }])).toBe(11);
  });
  it('R-I-2 capacité exacte acceptée, +1 refusé sauf forçage admin', () => {
    expect(checkLoad({ capacity: 56, occupied: 44, quantity: 12, incubatorActive: true })).toBeNull();
    expect(checkLoad({ capacity: 56, occupied: 44, quantity: 13, incubatorActive: true })).toBe('CAPACITY_EXCEEDED');
    expect(checkLoad({ capacity: 56, occupied: 44, quantity: 13, incubatorActive: true, adminOverride: true })).toBeNull();
  });
  it('R-I-3 couveuse non active refusée', () => {
    expect(checkLoad({ capacity: 56, occupied: 0, quantity: 1, incubatorActive: false })).toBe('INCUBATOR_NOT_ACTIVE');
  });
  it('R-E-1 somme du mirage', () => {
    expect(checkCandling({ examined: 12, fertile: 9, clear: 2, dead: 1, doubtful: 0 }, 12)).toBeNull();
    expect(checkCandling({ examined: 12, fertile: 9, clear: 2, dead: 0, doubtful: 0 }, 12)).toBe('SUM_MISMATCH');
    expect(checkCandling({ examined: 13, fertile: 13, clear: 0, dead: 0, doubtful: 0 }, 12)).toBe('EXAMINED_GT_PRESENT');
    expect(placesFreedByCandling({ examined: 12, fertile: 9, clear: 2, dead: 1, doubtful: 0 })).toBe(3);
  });
  it('R-E-3 retraits + éclos ≤ chargés', () => {
    const c = { loaded: 12, removed: 3, hatched: 8, transferred: 0 };
    expect(canRemove(c, 1)).toBe(true);
    expect(canRemove(c, 2)).toBe(false);
    expect(eggsPresent(c)).toBe(1);
  });
  it('R-E-5 éclosion cohérente', () => {
    expect(checkHatch({ alive: 7, weak: 1, deadAtHatch: 1, hatched: 9 })).toBe(true);
  });
  it('R-E-6 clôture équilibrée', () => {
    expect(checkClose({ loaded: 20, removed: 3, hatched: 14, transferred: 14 }, 3)).toBe(true);
    expect(checkClose({ loaded: 20, removed: 3, hatched: 14, transferred: 14 }, 2)).toBe(false);
  });
  it('R-I-11 retournements jusqu’au jour d’arrêt', () => {
    expect(turningSlots(3)).toEqual(['08:00', '13:00', '18:00']);
    expect(needsTurning(17, P)).toBe(true);
    expect(needsTurning(18, P)).toBe(false);
  });
});
