import { HttpClient, HttpContext, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Problem } from '@guettgui/contracts';
import { firstValueFrom } from 'rxjs';
import { SKIP_AUTH_REFRESH, TokenStore } from '../auth/token.store';
import { environment } from '../../../environments/environment';
import { tr } from '../i18n/i18n';
import { serverText } from '../i18n/server-text';

export class ApiError extends Error {
  constructor(readonly status: number, readonly problem: Problem | null) {
    super(problem?.detail ? serverText(problem.detail) : (status === 0 ? tr('common.noConnection') : tr('common.unexpected')));
  }
  get code() {
    return this.problem?.code ?? (this.status === 0 ? 'OFFLINE' : 'UNKNOWN');
  }
  get offline() {
    return this.status === 0;
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (e instanceof HttpErrorResponse) return new ApiError(e.status, (e.error && typeof e.error === 'object' ? e.error : null) as Problem | null);
  return new ApiError(-1, null);
}

type Query = Record<string, string | number | boolean | null | undefined>;

/** Client REST unique : préfixe, Idempotency-Key sur chaque POST (C-A-4), If-Match, erreurs problem+json. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly tokens = inject(TokenStore);

  get<T>(path: string, query?: Query, skipAuthRefresh = false): Promise<T> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    // Bypass also applies while an older installed service worker still controls the page.
    return this.run(this.http.get<T>(environment.apiBase + path, { params, headers: new HttpHeaders({ 'ngsw-bypass': 'true' }), context: new HttpContext().set(SKIP_AUTH_REFRESH, skipAuthRefresh) }));
  }

  get accessToken() {
    return this.tokens.token();
  }

  post<T>(path: string, body: unknown = {}, idempotencyKey: string = crypto.randomUUID(), skipAuthRefresh = false): Promise<T> {
    return this.run(this.http.post<T>(environment.apiBase + path, body, { headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey, 'ngsw-bypass': 'true' }), context: new HttpContext().set(SKIP_AUTH_REFRESH, skipAuthRefresh) }));
  }

  patch<T>(path: string, body: unknown, version?: number): Promise<T> {
    const headers = new HttpHeaders({ 'ngsw-bypass': 'true', ...(version !== undefined ? { 'If-Match': `"${version}"` } : {}) });
    return this.run(this.http.patch<T>(environment.apiBase + path, body, { headers }));
  }

  delete<T = void>(path: string): Promise<T> {
    return this.run(this.http.delete<T>(environment.apiBase + path, { headers: new HttpHeaders({ 'ngsw-bypass': 'true' }) }));
  }

  private async run<T>(o: import('rxjs').Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o);
    } catch (e) {
      throw toApiError(e);
    }
  }
}
