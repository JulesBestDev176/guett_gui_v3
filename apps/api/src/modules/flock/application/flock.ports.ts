import { Injectable } from '@nestjs/common';

/** Sujets réservés (commandes ouvertes) par lot — fourni par le module ventes. */
export type ReservedFn = (lotIds: string[]) => Promise<Map<string, number>>;
/** Lots ayant un épisode de santé en cours — fourni par le module santé. */
export type OngoingEpisodesFn = (lotIds: string[]) => Promise<Set<string>>;

/** Points d'extension : les modules en aval y branchent leurs lectures (pas de cycle entre modules). */
@Injectable()
export class FlockPorts {
  reserved: ReservedFn = async () => new Map();
  ongoingEpisodes: OngoingEpisodesFn = async () => new Set();
}
