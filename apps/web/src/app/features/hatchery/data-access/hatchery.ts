import { inject } from '@angular/core';
import type { Breed, IncubationBatch, Incubator } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';

export function breedsQuery() {
  return query<Breed[]>(() => ['breeds'], () => '/breeds');
}

export function incubatorsQuery() {
  return query<Incubator[]>(() => ['incubators'], () => '/incubators');
}

export function batchQuery(id: () => string) {
  return query<IncubationBatch>(() => ['batch', id()], () => `/batches/${id()}`);
}

/** Libellé court d'un évènement du calendrier de couvaison. */
export function eventLabel(kind: 'CANDLING' | 'HATCH' | 'TRANSFER' | 'CLOSE'): string {
  return { CANDLING: 'Mirage', HATCH: 'Éclosion', TRANSFER: 'Sortie des poussins', CLOSE: 'Clôture' }[kind];
}

export function useFormat() {
  return inject(Format);
}
