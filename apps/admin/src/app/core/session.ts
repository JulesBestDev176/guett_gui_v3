import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Me } from '@guettgui/contracts';
import { Api, ApiError } from './api';

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly name = signal<string | null>(null);

  async restore(): Promise<boolean> {
    if (this.name()) return true;
    try {
      if (!(await this.api.refresh())) return false;
      await this.open();
      return true;
    } catch {
      return false;
    }
  }

  async login(identifier: string, password: string): Promise<void> {
    const { accessToken } = await this.api.post<{ accessToken: string }>('/auth/login', { identifier, password });
    this.api.setToken(accessToken);
    try {
      await this.open();
    } catch (e) {
      await this.close();
      throw e instanceof ApiError && e.status === 403 ? new Error('Ce compte n’a pas accès au tableau de bord. Ajoutez-le à PLATFORM_ADMINS sur le serveur.') : e;
    }
  }

  async logout(): Promise<void> {
    await this.close();
    await this.router.navigateByUrl('/connexion');
  }

  /** L'API décide : sans droit de plateforme, cette lecture est refusée. */
  private async open(): Promise<void> {
    await this.api.get('/platform/settings');
    this.name.set((await this.api.get<Me>('/me')).user.fullName);
  }

  private async close(): Promise<void> {
    await this.api.post('/auth/logout').catch(() => null);
    this.api.setToken(null);
    this.name.set(null);
  }
}
