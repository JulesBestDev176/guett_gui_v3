/** Boutique en ligne (ADR 0015) : règles pures, sans base ni horloge. */
export const MARKET_ORDER_STATUSES = ['PLACED', 'CONFIRMED', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type MarketOrderStatus = (typeof MARKET_ORDER_STATUSES)[number];

/** R-BT-6 : étape suivante d'une commande. Un retrait à la ferme passe de « prête » à « livrée », sans route. */
export function nextMarketStatus(status: MarketOrderStatus, pickup: boolean): MarketOrderStatus | null {
  if (status === 'PLACED') return 'CONFIRMED';
  if (status === 'CONFIRMED') return 'READY';
  if (status === 'READY') return pickup ? 'DELIVERED' : 'SHIPPED';
  return status === 'SHIPPED' ? 'DELIVERED' : null;
}

/** R-BT-6 : le vendeur suit l'ordre des étapes, ou annule tant que rien n'est livré. */
export function canMoveMarketOrder(from: MarketOrderStatus, to: MarketOrderStatus, pickup: boolean): boolean {
  if (to === 'CANCELLED') return from !== 'DELIVERED' && from !== 'CANCELLED';
  return nextMarketStatus(from, pickup) === to;
}

/** R-BT-5 : la quantité a quitté le stock dès la confirmation, une annulation doit alors la rendre. */
export const holdsMarketStock = (status: MarketOrderStatus): boolean => status === 'CONFIRMED' || status === 'READY' || status === 'SHIPPED';

/** R-BT-9 : moyenne d'une liste, `null` tant qu'il n'y a rien à mesurer. */
export function averageOrNull(total: number, count: number, decimals = 0): number | null {
  if (count <= 0) return null;
  const k = 10 ** decimals;
  return Math.round((total / count) * k) / k;
}

/** Texte de recherche : minuscules, sans accents ni ligatures. */
export function searchable(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
}

export const marketSlug = (name: string): string => searchable(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'ferme';
