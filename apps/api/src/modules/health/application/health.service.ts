import type { PageWindow } from '../../../core/pagination';
import { Inject, Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import type { episodeInput, treatmentInput, vaccinationDoneInput } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import type { z } from 'zod';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { DomainEvents, type DomainEventMap } from '../../../core/domain-events';
import { notFound } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import type { HealthEpisode as EpisodeRow, Vaccination as VaccinationRow } from '../../../generated/prisma/client';
import { STARTER_SEVERE_SYMPTOMS, STARTER_VACCINATION_PLAN, type VaccinationStep } from '../starter-values';
import { TARGET_LABELS, type TargetLabels } from '../target-labels';
import { HealthView } from './health.view';

export type EpisodeInput = z.infer<typeof episodeInput>;
export type TreatmentInput = z.infer<typeof treatmentInput>;
export type VaccinationDoneInput = z.infer<typeof vaccinationDoneInput>;
export interface CloseEpisodeInput {
  date?: string;
  diagnosis?: string;
}

const NO_LABEL = '—';

@Injectable()
export class HealthService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: HealthView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly time: FarmTime,
    @Optional() @Inject(TARGET_LABELS) private readonly targets: TargetLabels | null,
  ) {}

  onModuleInit(): void {
    this.events.on('flock.chicksTransferred', (db, p) => this.onChicksTransferred(db, p));
  }

  // ---------------- Épisodes ----------------

  async listEpisodes(window?: PageWindow, state?: string): Promise<HealthEpisode[]> {
    await this.meta.load();
    const rows = await this.prisma.healthEpisode.findMany({ where: { farmId: Context.farmId(), ...(state === 'open' ? { endedOn: null } : state === 'done' ? { endedOn: { not: null } } : {}) },
      orderBy: state === 'done' ? [{ endedOn: 'desc' }, { id: 'desc' }] : [{ startedOn: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      ...window });
    return this.episodes(this.prisma, rows);
  }

  async getEpisode(id: string): Promise<HealthEpisode> {
    await this.meta.load();
    const row = (await this.prisma.healthEpisode.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Épisode');
    return (await this.episodes(this.prisma, [row]))[0]!;
  }

  async createEpisode(i: EpisodeInput): Promise<HealthEpisode> {
    await this.meta.load();
    const label = (await this.labels([{ targetKind: i.target.kind, targetRef: i.target.ref }])).get(i.target.ref) ?? notFound('Cible du signalement');
    const row = await this.prisma.tx(async (db) => {
      const e = await db.healthEpisode.create({
        data: { ...created(), targetKind: i.target.kind, targetRef: i.target.ref, startedOn: fromLocal(i.startedOn), endedOn: null, symptoms: i.symptoms, suspicion: i.suspicion ?? null, diagnosis: null, note: i.note ?? null },
      });
      await this.audit.log(db, { entityType: 'HealthEpisode', entityId: e.id, summary: `a signalé un problème de santé sur ${label}`, route: `/sante/episodes/${e.id}` });
      return e;
    });
    return (await this.episodes(this.prisma, [row]))[0]!;
  }

  /** Traitement : produit et dose **saisis** avec l'origine du conseil ; aucune dose n'est calculée (R-S-2, R-S-3). */
  async addTreatment(id: string, i: TreatmentInput): Promise<HealthEpisode> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const e = await this.findEpisode(db, id);
      await db.treatment.create({
        data: { ...created(), episodeId: e.id, date: fromLocal(i.date), productName: i.productName, dose: i.dose, adviceSource: i.adviceSource, durationDays: i.durationDays ?? null, withdrawalDays: i.withdrawalDays ?? null },
      });
      await this.audit.log(db, { entityType: 'Treatment', entityId: e.id, summary: `a noté un traitement (${i.productName})`, route: `/sante/episodes/${e.id}` });
      return e;
    });
    return (await this.episodes(this.prisma, [row]))[0]!;
  }

  async closeEpisode(id: string, body: CloseEpisodeInput): Promise<HealthEpisode> {
    await this.meta.load();
    const today = await this.time.today();
    const row = await this.prisma.tx(async (db) => {
      const e = await this.findEpisode(db, id);
      checkVersion(e);
      const endedOn = body.date ?? today;
      const updated = await db.healthEpisode.update({ where: { id: e.id }, data: { endedOn: fromLocal(endedOn), diagnosis: body.diagnosis ?? e.diagnosis, ...touched() } });
      await this.audit.log(db, {
        entityType: 'HealthEpisode',
        entityId: e.id,
        summary: 'a clos un épisode de santé',
        route: `/sante/episodes/${e.id}`,
        action: 'UPDATE',
        changes: [{ field: 'endedOn', before: toLocal(e.endedOn), after: endedOn }],
      });
      return updated;
    });
    return (await this.episodes(this.prisma, [row]))[0]!;
  }

  // ---------------- Vaccinations ----------------

  /** Vaccinations des lots actifs, par échéance (toutes si les lots ne sont pas encore branchés). */
  async listVaccinations(window?: PageWindow, state?: string): Promise<Vaccination[]> {
    await this.meta.load();
    const rows = await this.prisma.vaccination.findMany({
      where: { farmId: Context.farmId(), ...(this.targets ? { lot: { status: 'ACTIVE' } } : {}),
        ...(state === 'open' ? { doneOn: null } : state === 'done' ? { doneOn: { not: null } } : {}) },
      orderBy: state === 'done' ? [{ doneOn: 'desc' }, { id: 'desc' }] : [{ dueOn: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      ...window,
    });
    return this.vaccinations(rows, false);
  }

  async vaccinationDone(id: string, i: VaccinationDoneInput): Promise<Vaccination> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const v = (await db.vaccination.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Vaccination');
      checkVersion(v);
      const updated = await db.vaccination.update({ where: { id: v.id }, data: { doneOn: fromLocal(i.date), doneBy: Context.userId(), ...touched() } });
      await this.targets?.recordLotVaccination?.(db, { lotId: v.lotId, date: i.date, vaccine: v.vaccine });
      const lotCode = (await this.targets?.lots([v.lotId]))?.get(v.lotId)?.code ?? '';
      await this.audit.log(db, { entityType: 'Vaccination', entityId: v.id, summary: `a vacciné ${lotCode} (${v.vaccine})`, route: '/sante', action: 'ACTION' });
      return updated;
    });
    return (await this.vaccinations([row], false))[0]!;
  }

  /**
   * Poussins arrivés dans un lot : note le vaccin fait à la sortie, puis planifie les étapes du plan
   * de l'élevage dont l'échéance est après la sortie et qui ne sont pas déjà planifiées ou faites.
   */
  private async onChicksTransferred(db: Db, p: DomainEventMap['flock.chicksTransferred']): Promise<void> {
    const userId = Context.maybe()?.userId ?? null;
    const author = { farmId: p.farmId, createdBy: userId, updatedBy: userId };
    if (p.vaccinatedWith) {
      await db.vaccination.create({ data: { ...author, lotId: p.lotId, vaccine: p.vaccinatedWith, dueOn: fromLocal(p.date), doneOn: fromLocal(p.date), doneBy: userId } });
    }
    const plan = await this.vaccinationPlan(db, p.farmId);
    const existing = await db.vaccination.findMany({ where: { farmId: p.farmId, lotId: p.lotId }, select: { vaccine: true, dueOn: true } });
    const known = new Set(existing.map((v) => `${v.vaccine.toLowerCase()}|${toLocal(v.dueOn)}`));
    const names = new Set(existing.map((v) => v.vaccine.toLowerCase()));
    for (const step of plan) {
      const due = addDays(p.hatchedOn, step.ageDays);
      const key = `${step.vaccine.toLowerCase()}|${due}`;
      if (known.has(key)) continue;
      if (due <= p.date) {
        // R-L-8 : la vaccination de sortie (étape déjà échue) proposée puis reportée reste une tâche ouverte ;
        // faite à la sortie ou déjà notée pour ce lot, elle ne revient pas.
        if (p.vaccinatedWith || names.has(step.vaccine.toLowerCase())) continue;
      }
      known.add(key);
      names.add(step.vaccine.toLowerCase());
      await db.vaccination.create({ data: { ...author, lotId: p.lotId, vaccine: step.vaccine, dueOn: fromLocal(due), doneOn: null, doneBy: null } });
    }
  }

  // ---------------- Aides (aussi utilisées par la façade) ----------------

  /** DTO d'épisodes : libellés des cibles, morts sur la période, traitements, gravité (requêtes groupées). */
  async episodes(db: Db | PrismaService, rows: EpisodeRow[]): Promise<HealthEpisode[]> {
    if (rows.length === 0) return [];
    const farmId = Context.farmId();
    const [labels, deaths, severe, treatments] = await Promise.all([
      this.labels(rows),
      this.deaths(rows),
      this.severeSymptoms(db, farmId),
      db.treatment.findMany({ where: { farmId, episodeId: { in: rows.map((r) => r.id) } }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }),
    ]);
    return rows.map((e) =>
      this.view.episode(e, { label: labels.get(e.targetRef) ?? NO_LABEL, deaths: deaths.get(e.id) ?? 0, severeSymptoms: severe, treatments: treatments.filter((t) => t.episodeId === e.id) }),
    );
  }

  /** DTO de vaccinations ; `activeOnly` retire celles des lots clos (si les lots sont branchés). */
  async vaccinations(rows: VaccinationRow[], activeOnly: boolean): Promise<Vaccination[]> {
    const lots = this.targets ? await this.targets.lots([...new Set(rows.map((v) => v.lotId))]) : null;
    return rows
      .filter((v) => !activeOnly || !lots || lots.get(v.lotId)?.active === true)
      .map((v) => this.view.vaccination(v, lots?.get(v.lotId)?.code ?? NO_LABEL));
  }

  private async labels(rows: Array<Pick<EpisodeRow, 'targetKind' | 'targetRef'>>): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (!this.targets) return out;
    const ids = (k: EpisodeRow['targetKind']) => [...new Set(rows.filter((r) => r.targetKind === k).map((r) => r.targetRef))];
    const [lotIds, poolIds] = [ids('LOT'), ids('BREEDER_POOL')];
    const [lots, pools] = await Promise.all([
      lotIds.length ? this.targets.lots(lotIds) : new Map<string, { code: string }>(),
      poolIds.length ? this.targets.pools(poolIds) : new Map<string, { breedName: string; males: number; females: number }>(),
    ]);
    lots.forEach((v, k) => out.set(k, v.code));
    pools.forEach((v, k) => out.set(k, `Reproducteurs ${v.breedName} (${v.males}♂ ${v.females}♀)`));
    return out;
  }

  private async deaths(rows: EpisodeRow[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const lotRows = rows.filter((r) => r.targetKind === 'LOT');
    if (!this.targets || lotRows.length === 0) return out;
    const counts = await this.targets.lotDeaths(lotRows.map((r) => ({ lotId: r.targetRef, from: toLocal(r.startedOn), to: toLocal(r.endedOn) })));
    lotRows.forEach((r, i) => out.set(r.id, counts[i] ?? 0));
    return out;
  }

  /** Signes graves de l'élevage (`settings.severeSymptoms`) ou valeurs de départ. */
  async severeSymptoms(db: Db | PrismaService, farmId: string): Promise<string[]> {
    const s = await this.settings(db, farmId);
    const list = s['severeSymptoms'];
    return Array.isArray(list) && list.every((x) => typeof x === 'string') ? (list as string[]) : STARTER_SEVERE_SYMPTOMS;
  }

  /** Plan de vaccination de l'élevage (`settings.vaccinationPlan`) ou plan de départ. */
  private async vaccinationPlan(db: Db, farmId: string): Promise<VaccinationStep[]> {
    const plan = (await this.settings(db, farmId))['vaccinationPlan'];
    if (!Array.isArray(plan)) return STARTER_VACCINATION_PLAN;
    return plan.filter((s): s is VaccinationStep => !!s && typeof s.vaccine === 'string' && s.vaccine.trim() !== '' && Number.isInteger(s.ageDays) && s.ageDays >= 0);
  }

  private async settings(db: Db | PrismaService, farmId: string): Promise<Record<string, unknown>> {
    // La ligne `farms` est la racine partagée : la lire est permis (pas une table d'un autre module).
    const f = await db.farm.findUnique({ where: { id: farmId }, select: { settings: true } });
    return f?.settings && typeof f.settings === 'object' && !Array.isArray(f.settings) ? (f.settings as Record<string, unknown>) : {};
  }

  private async findEpisode(db: Db, id: string): Promise<EpisodeRow> {
    return (await db.healthEpisode.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Épisode');
  }
}
