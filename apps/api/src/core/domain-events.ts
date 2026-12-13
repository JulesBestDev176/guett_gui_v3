import { Injectable } from '@nestjs/common';
import type { Db } from './prisma.service';

/**
 * Réactions entre modules **dans la même transaction** (ex. : la durée des lots d'œufs change →
 * le module œufs ferme les lots ouverts). Un module ne touche pas aux tables d'un autre (C-A-9).
 */
export interface DomainEventMap {
  /** La durée des lots d'œufs change : le module œufs ferme les lots ouverts la veille (R-P-2b). */
  'farm.eggLotDaysChanged': { farmId: string; effectiveFrom: string };
  /** Un reproducteur acheté : le module finance enregistre la dépense correspondante. */
  'breeding.animalPurchased': { farmId: string; animalId: string; tag: string; breedId?: string; date: string; amountMinor: number; supplierName: string | null };
  /** Des poussins arrivent dans un lot : le module santé note le vaccin fait et planifie les suivants. */
  'flock.chicksTransferred': { farmId: string; lotId: string; hatchedOn: string; date: string; quantity: number; vaccinatedWith: string | null };
}

type Handler<K extends keyof DomainEventMap> = (db: Db, payload: DomainEventMap[K]) => Promise<void>;

@Injectable()
export class DomainEvents {
  private readonly handlers = new Map<keyof DomainEventMap, Array<Handler<never>>>();

  on<K extends keyof DomainEventMap>(name: K, handler: Handler<K>): void {
    const list = this.handlers.get(name) ?? [];
    list.push(handler as Handler<never>);
    this.handlers.set(name, list);
  }

  async emit<K extends keyof DomainEventMap>(db: Db, name: K, payload: DomainEventMap[K]): Promise<void> {
    for (const h of this.handlers.get(name) ?? []) await (h as Handler<K>)(db, payload);
  }
}
