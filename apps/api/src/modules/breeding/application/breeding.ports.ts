import { Injectable } from '@nestjs/common';
import type { LocalDate } from '@guettgui/domain';
import type { Db } from '../../../core/prisma.service';

/** Origine des œufs d'un lot d'élevage : groupe et jour de ponte (pour les pères probables). */
export interface SireSource {
  groupId: string;
  date: LocalDate;
}

/** Fournit, par lot d'élevage, les collectes d'origine (branché par le module flock). */
export type SireSourcesFn = (db: Db, lotIds: string[]) => Promise<Map<string, SireSource[]>>;

/**
 * Points d'extension du module : les modules en aval (flock) y branchent leurs lectures
 * sans que breeding dépende d'eux (pas de cycle entre modules).
 */
@Injectable()
export class BreedingPorts {
  sireSources: SireSourcesFn = async () => new Map();
}
