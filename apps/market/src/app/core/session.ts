import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { MarketSession } from '@guettgui/contracts';
import { Api } from './api';

/** Personne connectée pour administrer le site, avec son compte de l'application. Publier une annonce ne demande pas de compte. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly current = signal<MarketSession | null>(null);
  private opening: Promise<void> | null = null;
  readonly me = this.current.asReadonly();

  /** Rouvre la session au premier appel seulement. */
  restore(): Promise<void> {
    this.opening ??= this.reload().catch(() => undefined);
    return this.opening;
  }

  private async reload() {
    this.current.set((await this.api.refresh()) ? await this.api.get<MarketSession>('/market/session') : null);
  }

  async enter(path: 'login' | 'reset-password', body: unknown) {
    const { accessToken } = await this.api.post<{ accessToken: string }>(`/auth/market/${path}`, body);
    this.api.setToken(accessToken);
    this.current.set(await this.api.get<MarketSession>('/market/session'));
  }

  async logout() {
    await this.api.post('/auth/logout').catch(() => null);
    this.api.setToken(null);
    this.current.set(null);
    await this.router.navigateByUrl('/');
  }
}
