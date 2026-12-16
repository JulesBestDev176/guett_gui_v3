import type { AgeBracketDto, Breed, Customer, PaymentMethod } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';

export const breedsQuery = () => query<Breed[]>(() => ['breeds'], () => '/breeds');
export const bracketsQuery = () => query<AgeBracketDto[]>(() => ['age-brackets'], () => '/age-brackets');
export const methodsQuery = () => query<PaymentMethod[]>(() => ['payment-methods'], () => '/payment-methods');
export const customersQuery = (q: () => string = () => '') => query<Customer[]>(() => ['customers', q()], () => '/customers', () => ({ q: q() }));
export const channelsQuery = () => query<Array<{ id: string; code: string; label: string; active: boolean }>>(() => ['customer-channels'], () => '/customer-channels');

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
    ...sorted.map((b) => ({ key: b.id, label: b.label, product: 'BIRD' as const, ageBracketId: b.id })),
    { key: 'HATCHING_EGG', label: 'Œufs à couver', product: 'HATCHING_EGG' as const, ageBracketId: null },
    { key: 'TABLE_EGG', label: 'Œufs à manger', product: 'TABLE_EGG' as const, ageBracketId: null },
  ];
}

/** Lien WhatsApp avec un texte prêt à envoyer (aucune donnée envoyée par l'application). */
export function whatsappLink(text: string, phone?: string | null): string {
  const to = phone ? phone.replace(/\D/g, '') : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
