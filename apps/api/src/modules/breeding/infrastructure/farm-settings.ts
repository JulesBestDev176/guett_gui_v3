import type { FarmSettings } from '@guettgui/contracts';
import { Context } from '../../../core/context';
import type { Db } from '../../../core/prisma.service';
import { farmSettings } from '../../identity/application/farm-view';

/** Paramètres de l'élevage courant (valeurs de départ complétées, jamais de constante métier). */
export async function readFarmSettings(db: Db, farmId: string = Context.farmId()): Promise<FarmSettings> {
  const f = await db.farm.findUniqueOrThrow({ where: { id: farmId }, select: { settings: true } });
  return farmSettings(f.settings);
}
