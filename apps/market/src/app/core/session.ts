import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { BuyerPage, MarketSession } from '@guettgui/contracts';
import { Api } from './api';
import { Local } from './local';
import { Orders } from './orders';

/** Personne connectée ; la boutique et l'application partagent le même compte et le même cookie. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly current = signal<MarketSession | null>(null);
  private readonly orders = inject(Orders);
  private opening: Promise<void> | null = null;
  readonly me = this.current.asReadonly();
  /** Espace où mène le bouton de l'en-tête. */
  readonly home = computed(() => {
    const me = this.current();
    return !me ? '/connexion' : me.shop ? '/vendeur' : me.admin ? '/admin' : '/compte';
  });

  /** Rouvre la session au premier appel seulement. */
  restore(): Promise<void> {
    this.opening ??= this.reload().catch(() => undefined);
    return this.opening;
  }

  /** Relit les droits : nécessaire après l'ouverture d'une boutique, qui ajoute un élevage au compte. */
  async reload() {
    this.current.set((await this.api.refresh()) ? await this.api.get<MarketSession>('/market/session') : null);
  }

  async enter(path: 'login' | 'register' | 'reset-password', body: unknown) {
    const { accessToken } = await this.api.post<{ accessToken: string }>(`/auth/market/${path}`, body);
    this.api.setToken(accessToken);
    this.current.set(await this.api.get<MarketSession>('/market/session'));
  }

  async logout() {
    await this.api.post('/auth/logout').catch(() => null);
    this.api.setToken(null);
    this.current.set(null);
    this.orders.forget();
    await this.router.navigateByUrl('/');
  }
}

/** Annonces aimées : sur l'appareil pour un visiteur, dans le compte une fois connecté. */
@Injectable({ providedIn: 'root' })
export class Favorites {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly local = inject(Local);
  readonly ids = signal<string[]>(this.local.read<string[]>('favorites', []));
  private owner: string | null = null;

  constructor() {
    effect(() => {
      const id = this.session.me()?.user.id ?? null;
      if (id !== this.owner) void this.adopt(id);
    });
  }

  has(id: string) {
    return this.ids().includes(id);
  }

  toggle(id: string) {
    this.ids.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [id, ...l].slice(0, 200)));
    this.save();
  }

  /** À la connexion, les favoris de l'appareil rejoignent ceux du compte ; à la déconnexion, l'appareil les oublie. */
  private async adopt(id: string | null) {
    const before = this.owner;
    this.owner = id;
    if (!id) {
      if (before) this.ids.set([]);
      return;
    }
    const mine = this.ids();
    const page = await this.api.get<BuyerPage>('/market/me').catch(() => null);
    if (!page || this.owner !== id) return;
    const saved = page.favorites.map((f) => f.id);
    this.ids.set([...new Set([...mine, ...saved])].slice(0, 200));
    this.local.write('favorites', []);
    if (mine.some((x) => !saved.includes(x))) this.save();
  }

  private save() {
    if (this.owner) void this.api.patch('/market/me', { favorites: this.ids() }).catch(() => undefined);
    else this.local.write('favorites', this.ids());
  }
}
