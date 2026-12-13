import { candlingInput, eggCollectionInput, orderInput } from '../index';

describe('contracts', () => {
  it('refuse les champs inconnus (C-A-5)', () => {
    expect(eggCollectionInput.safeParse({ date: '2026-12-12', groupId: '0193b3c0-0000-7000-8000-000000000001', collected: 5, farmId: 'x' }).success).toBe(false);
  });
  it('R-P-1 abîmés ≤ ramassés', () => {
    expect(eggCollectionInput.safeParse({ date: '2026-12-12', groupId: '0193b3c0-0000-7000-8000-000000000001', collected: 2, damaged: 3 }).success).toBe(false);
  });
  it('R-E-1 somme du mirage', () => {
    expect(candlingInput.safeParse({ date: '2026-12-12', examined: 12, fertile: 9, clear: 2, dead: 0, doubtful: 0 }).success).toBe(false);
  });
  it('une commande exige un client', () => {
    expect(orderInput.safeParse({ wantedOn: '2026-12-16', lines: [{ breedId: '0193b3c0-0000-7000-8000-000000000001', product: 'BIRD', ageBracketId: null, quantity: 4 }] }).success).toBe(false);
  });
});
