import { Injectable, inject } from '@angular/core';
import type { Problem } from '@guettgui/contracts';
import { Language } from './i18n';

const BASE = '/api/v1';
/** `small` : version légère, pour les listes et les vignettes. */
export const photoUrl = (id: string, small = false) => `${BASE}/market/photos/${id}${small ? '?size=small' : ''}`;

export class ApiError extends Error {
  constructor(readonly status: number, readonly problem: Problem | null) {
    super(problem?.detail ?? '');
  }
}

/** Client REST de l'administration et des pages publiques : jeton en mémoire seulement (SEC-3), renouvelé une fois sur 401, Idempotency-Key sur chaque POST (C-A-4). */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly language = inject(Language);
  private token: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  get<T>(path: string, query: Record<string, string | number | boolean | null | undefined> = {}) {
    const qs = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === null || v === undefined || v === '' || v === false ? [] : [[k, String(v)]])));
    return this.send<T>('GET', path + (qs.size ? `?${qs}` : ''));
  }
  /** `key` : à fournir pour qu'un nouvel essai de la même action ne la refasse pas. */
  post<T>(path: string, body: unknown = {}, key: string = crypto.randomUUID()) {
    return this.send<T>('POST', path, body, { 'Idempotency-Key': key });
  }
  patch<T>(path: string, body: unknown, version?: number) {
    return this.send<T>('PATCH', path, body, version === undefined ? {} : { 'If-Match': `"${version}"` });
  }

  /** Le cookie httpOnly rouvre la session ; un seul appel à la fois, car il ne sert qu'une fois. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.fetch('POST', '/auth/market/refresh', {}, {})
      .then(async (r) => {
        this.token = r.ok ? ((await r.json()) as { accessToken: string }).accessToken : null;
        return r.ok;
      })
      .finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  async send<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    let r = await this.fetch(method, path, body, headers);
    if (r.status === 401 && this.token && !path.startsWith('/auth/') && (await this.refresh())) r = await this.fetch(method, path, body, headers);
    if (!r.ok) throw new ApiError(r.status, (await r.json().catch(() => null)) as Problem | null);
    const text = await r.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  private async fetch(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Response> {
    try {
      return await fetch(BASE + path, {
        method,
        headers: { 'X-Language': this.language.current, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, null);
    }
  }
}
