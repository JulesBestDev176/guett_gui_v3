import type { LocalDate } from '@guettgui/domain';
import type { Db } from '../../core/prisma.service';

/**
 * Ce que le module santé doit savoir des cibles (lots, animaux, groupes) qui vivent dans d'autres
 * modules (C-A-9). Fourni plus tard par ces modules via le jeton `TARGET_LABELS` ; en son absence,
 * le module santé se dégrade (libellé « — », 0 mort, toutes les vaccinations listées).
 * Toutes les méthodes filtrent par l'élevage courant (`Context.farmId()`).
 */
export interface TargetLabels {
  /** Lots d'élevage par id : code, effectif actuel, lot encore actif. */
  lots(ids: string[]): Promise<Map<string, { code: string; current: number; active: boolean }>>;
  /** Reproducteurs par id : numéro de bague. */
  animals(ids: string[]): Promise<Map<string, { tag: string }>>;
  /** Groupes de reproducteurs par id : nom. */
  groups(ids: string[]): Promise<Map<string, { name: string }>>;
  /** Morts déclarées dans chaque lot entre `from` et `to` inclus (`to` null = jusqu'à aujourd'hui), même ordre que l'entrée. */
  lotDeaths(windows: Array<{ lotId: string; from: LocalDate; to: LocalDate | null }>): Promise<number[]>;
  /** Facultatif : note l'événement « vaccination » dans l'historique du lot (dans la transaction de l'appelant). */
  recordLotVaccination?(db: Db, e: { lotId: string; date: LocalDate; vaccine: string }): Promise<void>;
}

/** Jeton d'injection de `TargetLabels` (à fournir par le module des lots, avec `@Global` ou un import). */
export const TARGET_LABELS = Symbol('TARGET_LABELS');
