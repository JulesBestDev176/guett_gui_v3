import { computed, inject, linkedSignal } from '@angular/core';
import { QueryClient, injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { Api, ApiError } from './api';
import { Session } from '../auth/session';
import { Toasts } from '../ui/toast';
import { tr } from '../i18n/i18n';

/** Lecture GET mise en cache ; `key` doit décrire toute la requête. */
export function query<T>(key: () => readonly unknown[], path: () => string | null, params?: () => Record<string, string | number | boolean | null | undefined>) {
  const api = inject(Api);
  return injectQuery(() => {
    const p = path();
    const queryParams = params?.();
    return {
      queryKey: [...key(), queryParams ?? {}],
      queryFn: () => api.get<T>(p!, queryParams),
      enabled: p !== null,
    };
  });
}

export function pagedQuery<T>(
  key: () => readonly unknown[],
  path: () => string,
  params?: () => Record<string, string | number | boolean | null | undefined>,
  pageSize = 20,
) {
  const page = linkedSignal({ source: () => JSON.stringify(params?.() ?? {}), computation: () => 1 });
  const request = query<{ items: T[]; hasNext: boolean }>(
    key, path, () => ({ ...params?.(), page: page(), pageSize }),
  );
  return {
    data: computed(() => request.data()?.items),
    hasNext: computed(() => request.data()?.hasNext ?? false),
    isPending: () => request.isPending(), isError: () => request.isError(),
    // Lire une propriété du résultat évalue les options : à différer, sinon une clé liée à un input.required() casse à la construction.
    error: () => request.error(), refetch: () => request.refetch(),
    page,
  };
}

/**
 * Écriture : POST avec Idempotency-Key stable pendant les nouvelles tentatives,
 * puis rafraîchit les écrans. Les erreurs métier s'affichent en clair.
 */
export function command<I, O>(fn: (api: Api, input: I) => Promise<O>, opts: { success?: (o: O, i: I) => string | null; silentErrors?: boolean } = {}) {
  const api = inject(Api);
  const qc = inject(QueryClient);
  const toasts = inject(Toasts);
  const session = inject(Session);
  return injectMutation(() => ({
    mutationFn: (input: I) => fn(api, input),
    onSuccess: (o: O, i: I) => {
      void qc.invalidateQueries();
      const msg = opts.success?.(o, i);
      if (msg) toasts.show(msg);
    },
    onError: (e: unknown) => {
      if (e instanceof ApiError && e.code === 'SUBSCRIPTION_INACTIVE') void session.reload().catch(() => null);
      if (!opts.silentErrors) toasts.error(e instanceof ApiError ? e.message : tr('common.unexpected'));
    },
  }));
}
