import { Injectable } from '@angular/core';
import type { Problem } from '@guettgui/contracts';

const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(readonly status: number, problem: Problem | null) {
    super(problem?.detail ?? (status === 0 ? 'L’API ne répond pas. Vérifiez votre connexion et l’adresse de l’API.' : `L’API a répondu une erreur ${status}.`));
  }
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Erreur inattendue');

/** Client REST : jeton en mémoire seulement (SEC-3), renouvelé une fois sur 401, Idempotency-Key sur chaque POST (C-A-4). */
@Injectable({ providedIn: 'root' })
export class Api {
  private token: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  get<T>(path: string) {
    return this.send<T>('GET', path);
  }
  post<T>(path: string, body: unknown = {}) {
    return this.send<T>('POST', path, body, { 'Idempotency-Key': crypto.randomUUID() });
  }
  put<T>(path: string, body: unknown, version: number) {
    return this.send<T>('PUT', path, body, { 'If-Match': `"${version}"` });
  }

  /** Le cookie httpOnly rouvre la session ; un seul appel à la fois, car il ne sert qu'une fois. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.fetch('POST', '/auth/refresh', {}, {})
      .then(async (r) => {
        this.token = r.ok ? ((await r.json()) as { accessToken: string }).accessToken : null;
        return r.ok;
      })
      .finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async send<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    let r = await this.fetch(method, path, body, headers);
    if (r.status === 401 && !path.startsWith('/auth/') && (await this.refresh())) r = await this.fetch(method, path, body, headers);
    if (!r.ok) throw new ApiError(r.status, (await r.json().catch(() => null)) as Problem | null);
    const text = await r.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  private async fetch(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Response> {
    try {
      return await fetch(BASE + path, {
        method,
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, null);
    }
  }
}
