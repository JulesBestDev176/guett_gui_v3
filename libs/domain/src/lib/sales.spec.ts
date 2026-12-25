import { availability, birdReservations, bracketFor, customerBalance, eggAvailability, expectedChicks, orderStatusFromDeliveries, resolvePrice, serveReservations, type PriceItem } from './sales';

const brackets = [
  { id: 'd1', code: '1J', label: '1 jour', minDays: 0, maxDays: 3 },
  { id: 'w1', code: '1S', label: '1 semaine', minDays: 4, maxDays: 13 },
  { id: 'm1', code: '1M', label: '1 mois', minDays: 14, maxDays: 59 },
  { id: 'ad', code: 'AD', label: 'Adulte', minDays: 60, maxDays: null },
];

describe('sales', () => {
  it('R-V-2 tranche d’âge aux bornes', () => {
    expect(bracketFor(brackets, '2026-12-01', '2026-12-04')?.code).toBe('1J');
    expect(bracketFor(brackets, '2026-12-01', '2026-12-05')?.code).toBe('1S');
    expect(bracketFor(brackets, '2026-01-01', '2026-12-05')?.code).toBe('AD');
  });
  it('R-V-1 prix par race puis repli toutes races, le plus récent valide', () => {
    const items: PriceItem[] = [
      { breedId: null, product: 'BIRD', ageBracketId: 'd1', sex: 'MIXED', unitPriceMinor: 1500, validFrom: '2026-01-01', validTo: null },
      { breedId: 'gol', product: 'BIRD', ageBracketId: 'd1', sex: 'MIXED', unitPriceMinor: 1800, validFrom: '2026-01-01', validTo: null },
      { breedId: 'gol', product: 'BIRD', ageBracketId: 'd1', sex: 'MIXED', unitPriceMinor: 2000, validFrom: '2026-11-01', validTo: null },
    ];
    expect(resolvePrice(items, { breedId: 'gol', product: 'BIRD', ageBracketId: 'd1', sex: 'MIXED', on: '2026-12-01' })?.unitPriceMinor).toBe(2000);
    expect(resolvePrice(items, { breedId: 'gol', product: 'BIRD', ageBracketId: 'd1', sex: 'MIXED', on: '2026-06-01' })?.unitPriceMinor).toBe(1800);
    expect(resolvePrice(items, { breedId: 'rbw', product: 'BIRD', ageBracketId: 'd1', sex: 'FEMALE', on: '2026-06-01' })?.unitPriceMinor).toBe(1500);
  });
  it('R-V-3 R-V-4 disponible certain + prévu − réservé', () => {
    expect(availability(0, 14, 6)).toMatchObject({ available: 8, includesForecast: true });
    expect(availability(17, 0, 6)).toMatchObject({ available: 11, includesForecast: false });
    expect(availability(2, 0, 6).available).toBe(0);
  });
  it('R-V-3 R-V-4 une réservation ne pèse que sur sa source', () => {
    const line = (id: string, kind: 'LOT' | 'BATCH' | 'WAITLIST' | null, hatchedOn: string | null) => ({ id, product: 'BIRD' as const, ageBracketId: 'd1', remaining: 6, kind, hatchedOn });
    const lines = [line('à venir', 'BATCH', '2026-12-28'), line('présent', 'LOT', '2026-12-24'), line('attente', 'WAITLIST', null), line('ancienne', null, null)];
    const held = (bracket: string, on: string) => birdReservations(lines, brackets, bracket, on).map((l) => l.id);
    expect(held('d1', '2026-12-25')).toEqual(['présent', 'ancienne']);
    expect(held('d1', '2026-12-29')).toEqual(['à venir', 'ancienne']);
    expect(held('w1', '2026-12-29')).toEqual(['présent']);
  });
  it('R-V-11 chaque œuf compte une seule fois, à couver ou à manger', () => {
    const q = { stock: 87, hatchable: 64, layingForecast: 0, reservedHatching: 0, reservedTable: 0 };
    expect(eggAvailability(q)).toMatchObject({ hatching: { available: 64 }, table: { available: 23 } });
    // 30 œufs à manger réservés : les 23 trop vieux, puis 7 pris sur les œufs à couver.
    expect(eggAvailability({ ...q, reservedTable: 30 })).toMatchObject({ hatching: { available: 57 }, table: { available: 0 } });
    expect(eggAvailability({ ...q, reservedHatching: 10 })).toMatchObject({ hatching: { available: 54 }, table: { available: 23 } });
  });
  it('R-V-4 poussins attendus arrondis vers le bas', () => {
    expect(expectedChicks(12, 0.85, 0.82, false)).toBe(8);
    expect(expectedChicks(9, 0.85, 0.82, true)).toBe(7);
  });
  it('R-V-6 statut selon livraisons', () => {
    expect(orderStatusFromDeliveries([{ ordered: 10, delivered: 4 }], 'CONFIRMED')).toBe('PARTIALLY_DELIVERED');
    expect(orderStatusFromDeliveries([{ ordered: 10, delivered: 10 }], 'PARTIALLY_DELIVERED')).toBe('DELIVERED');
  });
  it('R-V-8 réservations servies par ordre de commande', () => {
    const r = serveReservations([{ orderedAt: '2', quantity: 5 }, { orderedAt: '1', quantity: 5 }], 7);
    expect(r.served.map((x) => x.served)).toEqual([5, 2]);
    expect(r.shortage).toBe(3);
  });
  it('R-V-9 solde client et avance', () => {
    expect(customerBalance(8000, 3000)).toBe(5000);
    expect(customerBalance(0, 3000)).toBe(-3000);
  });
});
