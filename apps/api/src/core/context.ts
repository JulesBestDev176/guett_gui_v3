import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@guettgui/contracts';
import type { MarketLanguage } from '@guettgui/domain';

/** Contexte d'une requête : qui agit, sur quel élevage. Propagé sans passer de paramètres (C-A-7). */
export interface RequestContext {
  requestId: string;
  userId: string | null;
  farmId: string | null;
  role: Role | null;
  /** Administrateur de la plateforme (PLATFORM_ADMINS) : seul droit sur les routes /platform. */
  platformAdmin?: boolean;
  /** Élevage né de l'ancienne boutique (ADR 0015) : l'application de gestion lui reste fermée jusqu'à sa première connexion. */
  marketOnly?: boolean;
  /** Valeur de l'en-tête If-Match (version attendue), si présent. */
  ifMatch: number | null;
  /** Langue choisie sur le site d'annonces (en-tête X-Language) ; l'application de gestion reste en français. */
  language: MarketLanguage;
  /** Noms des membres de l'élevage, chargés une fois par requête pour les blocs `meta`. */
  actors?: Map<string, string>;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const Context = {
  run<T>(ctx: RequestContext, fn: () => T): T {
    return storage.run(ctx, fn);
  },
  get(): RequestContext {
    const c = storage.getStore();
    if (!c) throw new Error('Contexte de requête absent');
    return c;
  },
  maybe(): RequestContext | undefined {
    return storage.getStore();
  },
  /** Élevage courant : toute requête métier en a un (R-T-1). */
  farmId(): string {
    const id = storage.getStore()?.farmId;
    if (!id) throw new Error('Requête métier sans élevage');
    return id;
  },
  userId(): string {
    const id = storage.getStore()?.userId;
    if (!id) throw new Error('Requête sans utilisateur');
    return id;
  },
};
