import { Injectable } from '@nestjs/common';
import type { Db } from '../../../core/prisma.service';

/** Poussins déjà sortis vers des lots, par chargement (branché par le module flock). */
export type TransferredFn = (db: Db, batchIds: string[]) => Promise<Map<string, number>>;
/** Sujets réservés (commandes ouvertes) par chargement — fourni par le module ventes. */
export type ReservedByBatchFn = (batchIds: string[]) => Promise<Map<string, number>>;

/** Points d'extension : flock y branche ses lectures sans que hatchery dépende de lui. */
@Injectable()
export class HatcheryPorts {
  transferred: TransferredFn = async () => new Map();
  reservedByBatch: ReservedByBatchFn = async () => new Map();
}
