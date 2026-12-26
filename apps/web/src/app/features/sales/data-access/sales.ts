import { inject } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { AgeBracketDto, AvailabilityRow, Breed, Customer, Order, PaymentMethod } from '@guettgui/contracts';
import { Api } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import type { ArtName } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

export const breedsQuery = () => query<Breed[]>(() => ['breeds'], () => '/breeds');
export const bracketsQuery = () => query<AgeBracketDto[]>(() => ['age-brackets'], () => '/age-brackets');
export const methodsQuery = () => query<PaymentMethod[]>(() => ['payment-methods'], () => '/payment-methods');
export const customersQuery = (q: () => string = () => '') => query<Customer[]>(() => ['customers', q()], () => '/customers', () => ({ q: q() }));
export const channelsQuery = () => query<Array<{ id: string; code: string; label: string; active: boolean }>>(() => ['customer-channels'], () => '/customer-channels');

/** Ce qui est vendable à une date, toutes races réunies (l'API répond race par race). */
export function allAvailabilityQuery(breeds: () => Breed[] | undefined, date: () => string) {
  const api = inject(Api);
  return injectQuery(() => {
    const ids = (breeds() ?? []).filter((b) => b.active).map((b) => b.id);
    return {
      queryKey: ['availability', 'all', ids, date()],
      queryFn: async () => (await Promise.all(ids.map((breedId) => api.get<AvailabilityRow[]>('/availability', { breedId, date: date() })))).flat(),
      enabled: breeds() !== undefined,
    };
  });
}

/** Article vendu : produit + tranche d'âge éventuelle. */
export interface Article {
  key: string;
  label: string;
  product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG';
  ageBracketId: string | null;
}

export function articlesFrom(brackets: AgeBracketDto[]): Article[] {
  const sorted = [...brackets].sort((a, b) => a.minDays - b.minDays);
  return [
    ...sorted.map((b) => ({ key: b.id, label: serverText(b.label), product: 'BIRD' as const, ageBracketId: b.id })),
    { key: 'HATCHING_EGG', label: tr('common.hatchingEggs'), product: 'HATCHING_EGG' as const, ageBracketId: null },
    { key: 'TABLE_EGG', label: tr('common.tableEggs'), product: 'TABLE_EGG' as const, ageBracketId: null },
  ];
}

/** Lien WhatsApp avec un texte prêt à envoyer (aucune donnée envoyée par l'application). */
export function whatsappLink(text: string, phone?: string | null): string {
  const to = phone ? phone.replace(/\D/g, '') : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Dessin d'un article vendu. */
export function productArt(product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG' | undefined): ArtName {
  return product === 'HATCHING_EGG' ? 'egg' : product === 'TABLE_EGG' ? 'egg-brown' : 'chick';
}

/** « 12 œufs à couver, 5 Goliath 1 jour ». */
export function orderSummary(o: Order): string {
  return o.lines.map((l) => `${l.quantity} ${serverText(l.label)}`).join(', ');
}
