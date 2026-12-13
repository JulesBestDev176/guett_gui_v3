import { Injectable } from '@nestjs/common';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { fromLocal, toLocal } from '../../core/dates';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { HealthService } from './application/health.service';

/** Ce que les autres modules (aujourd'hui, alertes, lots, bilans) peuvent demander au module santé. */
@Injectable()
export class HealthFacade {
  constructor(private readonly prisma: PrismaService, private readonly health: HealthService, private readonly meta: MetaService) {}

  /** Épisodes en cours (avec `severe` et le libellé de la cible) — alerte « signes graves ». */
  async openEpisodes(): Promise<HealthEpisode[]> {
    await this.meta.load();
    const rows = await this.prisma.healthEpisode.findMany({ where: { farmId: Context.farmId(), endedOn: null }, orderBy: { startedOn: 'desc' } });
    return this.health.episodes(this.prisma, rows);
  }

  /** Vaccinations non faites dont l'échéance est au plus tard `on` (lots actifs) — tâches du jour. */
  async vaccinationsDue(on: LocalDate): Promise<Vaccination[]> {
    await this.meta.load();
    const rows = await this.prisma.vaccination.findMany({ where: { farmId: Context.farmId(), doneOn: null, dueOn: { lte: fromLocal(on) } }, orderBy: { dueOn: 'asc' } });
    return this.health.vaccinations(rows, true);
  }

  /**
   * R-S-6 : premier jour de vente possible de chaque lot traité avec un produit à délai d'attente
   * (dernier jour de traitement + délai saisi). Seuls les lots encore en attente le `on` sont renvoyés.
   */
  async withdrawalUntil(lotIds: string[], on: LocalDate, db: Db | PrismaService = this.prisma): Promise<Map<string, { until: LocalDate; productName: string }>> {
    const out = new Map<string, { until: LocalDate; productName: string }>();
    if (lotIds.length === 0) return out;
    const farmId = Context.farmId();
    const episodes = await db.healthEpisode.findMany({ where: { farmId, targetKind: 'LOT', targetRef: { in: lotIds } }, select: { id: true, targetRef: true } });
    if (episodes.length === 0) return out;
    const treatments = await db.treatment.findMany({ where: { farmId, episodeId: { in: episodes.map((e) => e.id) }, withdrawalDays: { gt: 0 } } });
    for (const t of treatments) {
      const lotId = episodes.find((e) => e.id === t.episodeId)!.targetRef;
      const lastDay = addDays(toLocal(t.date) as LocalDate, Math.max(1, t.durationDays ?? 1) - 1);
      const until = addDays(lastDay, t.withdrawalDays!);
      const cur = out.get(lotId);
      if (on < until && (!cur || until > cur.until)) out.set(lotId, { until, productName: t.productName });
    }
    return out;
  }

  /** Ids des lots qui ont un épisode de santé en cours (filtrés sur `lotIds` si fourni). */
  async lotsWithOpenEpisode(lotIds?: string[]): Promise<Set<string>> {
    const rows = await this.prisma.healthEpisode.findMany({
      where: { farmId: Context.farmId(), endedOn: null, targetKind: 'LOT', ...(lotIds ? { targetRef: { in: lotIds } } : {}) },
      select: { targetRef: true },
      distinct: ['targetRef'],
    });
    return new Set(rows.map((r) => r.targetRef));
  }
}
