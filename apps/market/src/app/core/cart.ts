import { Injectable, computed, inject, signal } from '@angular/core';
import type { ListingCard, MarketOrderView, MarketZone, ShopPublic } from '@guettgui/contracts';
import { Api } from './api';
import { Local } from './local';

export interface CartGroup {
  shop: ShopPublic;
  lines: Array<{ listing: ListingCard; quantity: number }>;
  zone: MarketZone | null;
  subtotal: number;
  total: number;
}

/** Panier gardé sur l'appareil. Les prix et les stocks viennent toujours de l'API au moment d'afficher. */
@Injectable({ providedIn: 'root' })
export class Cart {
  private readonly api = inject(Api);
  private readonly local = inject(Local);
  private readonly quantities = signal<Record<string, number>>(this.local.read('cart', {}));
  private readonly zones = signal<Record<string, string | null>>(this.local.read('zones', {}));
  private readonly listings = signal<ListingCard[]>([]);
  private readonly shops = signal<ShopPublic[]>([]);
  readonly count = computed(() => Object.values(this.quantities()).reduce((a, b) => a + b, 0));
  /** Dernières commandes envoyées, pour la page de confirmation. */
  readonly placed = signal<MarketOrderView[]>([]);

  readonly groups = computed<CartGroup[]>(() =>
    this.shops().flatMap((shop) => {
      const lines = this.listings().filter((l) => l.shop.id === shop.id && this.quantities()[l.id]).map((listing) => ({ listing, quantity: this.quantities()[listing.id]! }));
      if (!lines.length) return [];
      const chosen = this.zones()[shop.id];
      // Sans choix, la première zone ; `null` est un choix : le retrait à la ferme.
      const zone = chosen === null ? null : (shop.zones.find((z) => z.id === chosen) ?? shop.zones[0] ?? null);
      const subtotal = lines.reduce((t, l) => t + l.quantity * l.listing.priceMinor, 0);
      return [{ shop, lines, zone, subtotal, total: subtotal + (zone?.feeMinor ?? 0) }];
    }));
  readonly total = computed(() => this.groups().reduce((t, g) => t + g.total, 0));

  /** Relit les annonces. Renvoie vrai si le panier a dû changer (annonce retirée, stock plus bas). */
  async refresh(): Promise<boolean> {
    const ids = Object.keys(this.quantities());
    const listings = ids.length ? await this.api.post<ListingCard[]>('/market/listings/by-id', { ids }) : [];
    const slugs = [...new Set(listings.map((l) => l.shop.slug))];
    const shops = await Promise.all(slugs.map((s) => this.api.get<ShopPublic>(`/market/shops/${s}`)));
    const before = this.quantities();
    const after = Object.fromEntries(listings.flatMap((l) => { const q = Math.min(before[l.id] ?? 0, l.stock); return q > 0 ? [[l.id, q]] : []; }));
    this.listings.set(listings);
    this.shops.set(shops);
    const changed = ids.some((id) => after[id] !== before[id]);
    if (changed) this.save(after);
    return changed;
  }

  /** Ajoute dans la limite du stock ; renvoie faux si rien n'a pu être ajouté. */
  add(listing: ListingCard, quantity = 1): boolean {
    const now = this.quantities()[listing.id] ?? 0;
    const next = Math.min(listing.stock, now + quantity);
    if (next <= now) return false;
    this.save({ ...this.quantities(), [listing.id]: next });
    return true;
  }

  set(listing: ListingCard, quantity: number) {
    const { [listing.id]: _old, ...rest } = this.quantities();
    this.save(quantity < 1 ? rest : { ...rest, [listing.id]: Math.min(quantity, listing.stock) });
  }

  chooseZone(shopId: string, zoneId: string | null) {
    this.zones.update((z) => ({ ...z, [shopId]: zoneId }));
    this.local.write('zones', this.zones());
  }

  clear() {
    this.save({});
  }

  private save(q: Record<string, number>) {
    this.quantities.set(q);
    this.local.write('cart', q);
  }
}
