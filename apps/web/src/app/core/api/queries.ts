import { inject } from '@angular/core';
import { QueryClient, injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { Api, ApiError } from './api';
import { Toasts } from '../ui/toast';

/** Lecture GET mise en cache ; `key` doit décrire toute la requête. */
export function query<T>(key: () => readonly unknown[], path: () => string | null, params?: () => Record<string, string | number | boolean | null | undefined>) {
  const api = inject(Api);
  return injectQuery(() => {
    const p = path();
    return {
      queryKey: [...key(), params?.() ?? {}],
      queryFn: () => api.get<T>(p!, params?.()),
      enabled: p !== null,
    };
  });
}

/**
 * Écriture : POST avec Idempotency-Key stable pendant les nouvelles tentatives,
 * puis rafraîchit les écrans. Les erreurs métier s'affichent en clair.
 */
export function command<I, O>(fn: (api: Api, input: I) => Promise<O>, opts: { success?: (o: O, i: I) => string | null; silentErrors?: boolean } = {}) {
  const api = inject(Api);
  const qc = inject(QueryClient);
  const toasts = inject(Toasts);
  return injectMutation(() => ({
    mutationFn: (input: I) => fn(api, input),
    onSuccess: (o: O, i: I) => {
      void qc.invalidateQueries();
      const msg = opts.success?.(o, i);
      if (msg) toasts.show(msg);
    },
    onError: (e: unknown) => {
      if (!opts.silentErrors) toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    },
  }));
}
