import { HttpErrorResponse, HttpResponse, type HttpEvent, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { type Observable, delay, from, mergeMap, of, throwError } from 'rxjs';
import { CLOCK } from '../time/clock';
import type { MockServer } from './server';

let server: Promise<MockServer> | null = null;

/** Le serveur démo (routes, données, règles) n'est téléchargé qu'au premier appel. */
function mockServer(now: () => Date): Promise<MockServer> {
  server ??= import('./boot').then((m) => m.bootMockServer(now));
  return server;
}

const PREFIX = '/api/v1';

/**
 * Mode démo : répond aux appels `/api/v1/…` depuis le navigateur, avec les mêmes
 * routes, règles et erreurs que l'API. Désactivé dès que `environment.mockApi` est faux.
 */
export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  const url = new URL(req.urlWithParams, location.origin);
  if (!url.pathname.startsWith(PREFIX)) return next(req);
  const clock = inject(CLOCK);
  const headers: Record<string, string | null> = {};
  for (const k of req.headers.keys()) headers[k.toLowerCase()] = req.headers.get(k);
  return from(mockServer(() => clock.now())).pipe(
    delay(120 + Math.random() * 160),
    mergeMap((s): Observable<HttpEvent<unknown>> => {
      if (!navigator.onLine) return throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline', url: req.url }));
      const res = s.handle({ method: req.method, path: url.pathname.slice(PREFIX.length), query: url.searchParams, body: structuredClone(req.body), headers });
      const body = structuredClone(res.body);
      if (res.status >= 400) return throwError(() => new HttpErrorResponse({ status: res.status, error: body, url: req.url }));
      return of(new HttpResponse({ status: res.status, body, url: req.url }));
    }),
  );
};
