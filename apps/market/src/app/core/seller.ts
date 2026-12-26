import { Injectable, inject } from '@angular/core';
import type { AdCard, AdContact } from '@guettgui/contracts';
import { Api } from './api';
import { injectT } from './i18n';
import { whatsapp } from './market';

/** Joindre le vendeur. Son numéro ne sort du serveur qu'à la demande, annonce par annonce (R-PA-6). */
@Injectable({ providedIn: 'root' })
export class Seller {
  private readonly api = inject(Api);
  private readonly t = injectT();

  async phone(id: string): Promise<string> {
    return (await this.api.post<AdContact>(`/market/listings/${id}/contact`)).phone;
  }

  /** Ouvre WhatsApp avec le message prêt ; la page reste ouverte quand le navigateur le permet. */
  chat(phone: string, { id, title }: Pick<AdCard, 'id' | 'title'>) {
    const link = new URL(`annonces/${id}`, document.baseURI).href;
    const url = whatsapp(phone, this.t('listing.message', { title, link }));
    if (!window.open(url, '_blank')) location.assign(url);
  }
}
