import { HttpErrorResponse, type HttpInterceptorFn, HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SKIP_AUTH_REFRESH, TokenStore, signedOut } from './token.store';

let refreshing: Promise<string | null> | null = null;

/** Ajoute le jeton, et sur 401 tente un seul rafraîchissement avant de renvoyer vers la connexion. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBase)) return next(req);
  const store = inject(TokenStore);
  const http = inject(HttpClient);
  const router = inject(Router);
  const withToken = (t: string | null) => (t ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` }, withCredentials: true }) : req.clone({ withCredentials: true }));
  const isAuth = req.url.includes('/auth/');
  return next(withToken(store.token())).pipe(
    catchError((e: unknown) => {
      if (!(e instanceof HttpErrorResponse) || e.status !== 401 || isAuth || signedOut() || req.context.get(SKIP_AUTH_REFRESH)) return throwError(() => e);
      refreshing ??= new Promise<string | null>((resolve) => {
        http.post<{ accessToken: string }>(`${environment.apiBase}/auth/refresh`, {}, { withCredentials: true }).subscribe({
          next: (r) => resolve(r.accessToken),
          error: () => resolve(null),
        });
      }).finally(() => setTimeout(() => (refreshing = null)));
      return from(refreshing).pipe(
        switchMap((t) => {
          if (signedOut()) return throwError(() => e);
          store.set(t);
          if (!t) {
            void router.navigateByUrl('/connexion');
            return throwError(() => e);
          }
          return next(withToken(t));
        }),
      );
    }),
  );
};
