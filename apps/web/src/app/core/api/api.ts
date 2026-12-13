import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Problem } from '@guettgui/contracts';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export class ApiError extends Error {
  constructor(readonly status: number, readonly problem: Problem | null) {
    super(problem?.detail ?? (status === 0 ? 'Pas de connexion' : 'Erreur inattendue'));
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

  get<T>(path: string, query?: Query): Promise<T> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    return this.run(this.http.get<T>(environment.apiBase + path, { params }));
  }

  post<T>(path: string, body: unknown = {}, idempotencyKey: string = crypto.randomUUID()): Promise<T> {
    return this.run(this.http.post<T>(environment.apiBase + path, body, { headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }) }));
  }

  patch<T>(path: string, body: unknown, version?: number): Promise<T> {
    const headers = version !== undefined ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return this.run(this.http.patch<T>(environment.apiBase + path, body, { headers }));
  }

  private async run<T>(o: import('rxjs').Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o);
    } catch (e) {
      throw toApiError(e);
    }
  }
}
