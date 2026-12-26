import { Injectable, inject, signal } from '@angular/core';
import type { AdAccess, AdCodeSent } from '@guettgui/contracts';
import { Api, ApiError } from './api';
import { Local } from './local';
import { Market } from './market';

interface Asked {
  phone: string;
  minutes: number;
  /** Instant à partir duquel un autre code peut être demandé. */
  again: number;
}

/** Annonceur reconnu par son numéro WhatsApp, sans compte. L'accès dure une journée sur cet appareil. */
@Injectable({ providedIn: 'root' })
export class Advertiser {
  private readonly api = inject(Api);
  private readonly local = inject(Local);
  private readonly market = inject(Market);
  readonly access = signal(this.stored());
  /** Code attendu : gardé pour la visite, car lire WhatsApp peut fermer la page sur un petit téléphone. */
  readonly asked = signal(this.local.read<Asked | null>('asked', null, 'sessionStorage'));

  private stored(): AdAccess | null {
    const a = this.local.read<AdAccess | null>('access', null);
    return a && Date.parse(a.expiresAt) > Date.now() ? a : null;
  }

  /** Ce numéro a-t-il déjà été reconnu ici ? */
  covers(phone: string) {
    return this.access()?.phone === this.market.e164(phone);
  }

  async ask(phone: string) {
    const r = await this.api.post<AdCodeSent>('/market/access/code', { phone });
    if (r.sent) this.wait({ phone, minutes: r.expiresInMinutes, again: Date.now() + r.resendInSeconds * 1000 });
    else this.keep(r.access);
  }
  async open(code: string) {
    this.keep(await this.api.post<AdAccess>('/market/access', { phone: this.asked()?.phone, code }));
  }
  wait(asked: Asked | null) {
    this.asked.set(asked);
    this.local.write('asked', asked, 'sessionStorage');
  }
  private keep(access: AdAccess | null) {
    this.access.set(access);
    this.local.write('access', access);
    if (access) this.wait(null);
  }
  leave() {
    this.keep(null);
  }

  /** Requête au nom de l'annonceur ; un accès refusé redemande le numéro. */
  async send<T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    try {
      return await this.api.send<T>(method, `/market/my-listings${path}`, body, { 'X-Advertiser-Token': this.access()?.token ?? '', ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}), ...headers });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) this.leave();
      throw e;
    }
  }
}
