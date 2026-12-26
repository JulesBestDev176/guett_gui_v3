import { Injectable, inject } from '@angular/core';
import type { MarketOrderView } from '@guettgui/contracts';
import { Api } from './api';
import { Local } from './local';

/** Commandes ouvertes sur cet appareil : le téléphone donné sert de clé de lecture (R-BT-7). */
@Injectable({ providedIn: 'root' })
export class Orders {
  private readonly api = inject(Api);
  private readonly local = inject(Local);

  remember(orders: MarketOrderView[]) {
    const known = this.local.read<Record<string, string>>('orders', {});
    const next = { ...known, ...Object.fromEntries(orders.map((o) => [o.code, o.phone])) };
    this.local.write('orders', Object.fromEntries(Object.entries(next).slice(-60)));
  }
  phoneOf(code: string): string | null {
    return this.local.read<Record<string, string>>('orders', {})[code] ?? null;
  }
  forget() {
    this.local.write('orders', {});
  }

  async find(code: string, phone: string): Promise<MarketOrderView> {
    const order = await this.api.post<MarketOrderView>('/market/orders/lookup', { code, phone });
    this.remember([order]);
    return order;
  }
}
