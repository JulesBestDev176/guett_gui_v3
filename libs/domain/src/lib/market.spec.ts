import { describe, expect, it } from 'vitest';
import { averageOrNull, canMoveMarketOrder, holdsMarketStock, marketSlug, nextMarketStatus, searchable } from './market';

describe('Boutique en ligne', () => {
  it('R-BT-6 une commande suit ses étapes, et un retrait saute la route', () => {
    expect(nextMarketStatus('READY', false)).toBe('SHIPPED');
    expect(nextMarketStatus('READY', true)).toBe('DELIVERED');
    expect(nextMarketStatus('DELIVERED', false)).toBeNull();
    expect(canMoveMarketOrder('PLACED', 'DELIVERED', false)).toBe(false);
    expect(canMoveMarketOrder('SHIPPED', 'CANCELLED', false)).toBe(true);
    expect(canMoveMarketOrder('DELIVERED', 'CANCELLED', false)).toBe(false);
  });
  it('R-BT-5 seule une commande confirmée et non livrée tient du stock à rendre', () => {
    expect((['PLACED', 'CONFIRMED', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const).filter(holdsMarketStock)).toEqual(['CONFIRMED', 'READY', 'SHIPPED']);
  });
  it('R-BT-9 pas de moyenne sans donnée', () => {
    expect(averageOrNull(0, 0)).toBeNull();
    expect(averageOrNull(14, 3, 1)).toBe(4.7);
  });
  it('cherche sans accents et fabrique une adresse lisible', () => {
    expect(searchable('Œufs à couver', null, 'Thiès')).toBe('oeufs a couver thies');
    expect(marketSlug('Bergerie d’Élimane & fils')).toBe('bergerie-d-elimane-fils');
    expect(marketSlug('***')).toBe('ferme');
  });
});
