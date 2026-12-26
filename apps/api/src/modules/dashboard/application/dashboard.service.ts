import type { PageWindow } from '../../../core/pagination';
import { Injectable } from '@nestjs/common';
import type { ActivityItem, Alert, HistoryEntry, RateValue, TodaySummary, TodayTask } from '@guettgui/contracts';
import { addDays, capacityDiagnostic, isLocalDate, localDateOf, placeOccupancyDays, type LocalDate } from '@guettgui/domain';
import { createHash } from 'node:crypto';
import { AuditService } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import type { AuditLog } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { EggsFacade } from '../../eggs/facade';
import { FinanceFacade } from '../../finance/facade';
import { FlockFacade } from '../../flock/facade';
import { HatcheryFacade } from '../../hatchery/facade';
import { HealthFacade } from '../../health/facade';
import { InventoryFacade } from '../../inventory/facade';
import { SalesFacade } from '../../sales/facade';

/** Entrées du journal masquées aux lecteurs (administration de l'élevage). */
const ADMIN_ENTITIES = ['Membership', 'Invitation', 'FarmSettings', 'Subscription'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Effectif minimal pour afficher une mortalité de lots dans les bilans. */
const MIN_MORTALITY_DENOMINATOR = 20;

/** Identifiant stable (UUID de forme v5) d'une alerte calculée, pour le journal (colonne `entity_id` uuid). */
export function alertEntityId(farmId: string, key: string): string {
  const h = createHash('sha1').update(`${farmId}:alert:${key}`).digest('hex');
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

/** Écran « Aujourd'hui », alertes, fil d'activité, historique d'une fiche et bilans (lecture des façades). */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: FarmTime,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly breeding: BreedingFacade,
    private readonly eggs: EggsFacade,
    private readonly hatchery: HatcheryFacade,
    private readonly flock: FlockFacade,
    private readonly health: HealthFacade,
    private readonly inventory: InventoryFacade,
    private readonly finance: FinanceFacade,
    private readonly sales: SalesFacade,
  ) {}

  // ---------------- Alertes ----------------

  async alerts(): Promise<Alert[]> {
    const farmId = Context.farmId();
    const t = await this.time.today();
    const now = this.time.now().toISOString();
    const [states, expiring, pools, low, episodes, lots, withEpisode] = await Promise.all([
      this.prisma.alertState.findMany({ where: { farmId } }),
      this.eggs.expiringCounts(),
      this.breeding.activePools(),
      this.inventory.lowStock(),
      this.health.openEpisodes(),
      this.flock.activeLots(),
      this.health.lotsWithOpenEpisode(),
    ]);
    const list: Alert[] = [];
    const push = (code: string, ref: string, severity: Alert['severity'], title: string, route: string) => {
      const id = `${code}:${ref}`;
      const st = states.find((a) => a.alertKey === id);
      // Traitée (ou écartée) : masquée ; reportée : masquée jusqu'au lendemain.
      if (st && (st.status !== 'SNOOZED' || (st.until && st.until.toISOString().slice(0, 10) > t))) return;
      list.push({ id, code, severity, title, route, createdAt: now, status: 'OPEN' });
    };
    if (expiring.expiringTomorrow > 0) push('EGGS_EXPIRING', t, 'WARNING', `${expiring.expiringTomorrow} œufs ne seront plus bons à couver demain`, '/couveuses');
    if (expiring.expired > 0) push('EGGS_EXPIRED', t, 'INFO', `${expiring.expired} œufs trop vieux pour couver : à vendre ou consommer`, '/oeufs');
    for (const p of pools) if (p.noMale) push('POOL_NO_MALE', p.id, 'INFO', `Pool de reproducteurs sans coq : œufs non fécondés`, `/groupes/${p.id}`);
    for (const it of low) push('STOCK_LOW', it.id, 'WARNING', `Stock bas : ${it.name}`, '/stocks');
    for (const e of episodes) if (e.severe) push('HEALTH_SEVERE', e.id, 'CRITICAL', `Signes graves sur ${e.target.label} : appeler un vétérinaire`, `/sante/episodes/${e.id}`);
    for (const l of lots) if (l.healthAlert && !withEpisode.has(l.id)) push('MORTALITY', l.id, 'WARNING', `Mortalité élevée sur ${l.code}`, `/lots/${l.id}`);
    return list;
  }

  /** Alerte traitée ou reportée au lendemain (état par élevage et par clé d'alerte). */
  async setAlert(key: string, status: 'DONE' | 'SNOOZED'): Promise<{ ok: true }> {
    const farmId = Context.farmId();
    const userId = Context.userId();
    const t = await this.time.today();
    const until = status === 'SNOOZED' ? new Date(`${addDays(t, 1)}T00:00:00.000Z`) : null;
    const handledAt = this.time.now();
    await this.prisma.tx(async (db) => {
      await db.alertState.upsert({
        where: { farmId_alertKey: { farmId, alertKey: key } },
        create: { farmId, alertKey: key, status, until, handledBy: userId, handledAt },
        update: { status, until, handledBy: userId, handledAt },
      });
      await this.audit.log(db, { entityType: 'Alert', entityId: alertEntityId(farmId, key), summary: status === 'DONE' ? 'a traité une alerte' : 'a reporté une alerte', route: '/alertes', action: 'ACTION' });
    });
    return { ok: true };
  }

  // ---------------- Tâches et « Aujourd'hui » ----------------

  async tasks(): Promise<TodayTask[]> {
    const t = await this.time.today();
    const [activePools, collected, batches, incubators, orders, vaccinations, pending] = await Promise.all([
      this.breeding.activePools(),
      this.eggs.poolsCollectedOn(t),
      this.hatchery.openBatches(),
      this.hatchery.incubators(),
      this.sales.ordersToDeliver(t),
      this.health.vaccinationsDue(t),
      this.finance.pendingConfirmation(),
    ]);
    const out: TodayTask[] = [];
    const done = activePools.filter((p) => collected.has(p.id));
    out.push({ id: `LAYING:${t}`, kind: 'LAYING', label: 'Ponte', detail: `${done.length} / ${activePools.length} pools`, route: '/oeufs/ponte', status: done.length === activePools.length ? 'DONE' : 'TODO', time: null });
    for (const b of batches) {
      const cal = b.calendar;
      const inc = b.incubatorName;
      const candled = b.candlings.length > 0;
      if (!candled && cal.candlingOn <= t) out.push({ id: `CANDLING:${b.id}`, kind: 'CANDLING', label: `Mirage · ${inc}`, detail: `n° ${b.number}`, route: `/chargements/${b.id}/mirage`, status: cal.candlingOn < t ? 'LATE' : 'TODO', time: null });
      if (candled && b.hatched === 0 && cal.hatchStartOn <= t) out.push({ id: `HATCH:${b.id}`, kind: 'HATCH', label: `Éclosions · ${inc}`, detail: `n° ${b.number}`, route: `/chargements/${b.id}/eclosions`, status: 'TODO', time: null });
      const firstHatch = b.hatches.map((h) => h.date).sort()[0] ?? t;
      if (b.readyToTransfer > 0 && addDays(firstHatch as LocalDate, 1) <= t) out.push({ id: `TRANSFER:${b.id}`, kind: 'TRANSFER', label: `Sortir ${b.readyToTransfer} poussins`, detail: inc, route: `/sorties/nouvelle?batch=${b.id}`, status: 'TODO', time: null });
      if (cal.closeOn <= t) out.push({ id: `CLOSE:${b.id}`, kind: 'CLOSE', label: `Clôturer n° ${b.number}`, detail: inc, route: `/chargements/${b.id}/cloture`, status: cal.closeOn < t ? 'LATE' : 'TODO', time: null });
    }
    for (const i of incubators) {
      const next = i.turningToday.find((x) => !x.done);
      if (next) out.push({ id: `TURNING:${i.id}:${next.time}`, kind: 'TURNING', label: `Retourner · ${i.name}`, detail: null, route: '/couveuses', status: 'TODO', time: next.time });
    }
    for (const o of orders) {
      out.push({ id: `DELIVERY:${o.id}`, kind: 'DELIVERY', label: `Livrer ${o.customerName}`.trim(), detail: o.code, route: `/ventes/commandes/${o.id}`, status: o.wantedOn < t ? 'LATE' : 'TODO', time: null });
    }
    for (const v of vaccinations) {
      out.push({ id: `VACCINATION:${v.id}`, kind: 'VACCINATION', label: `Vacciner ${v.lotCode} · ${v.vaccine}`, detail: null, route: '/sante', status: v.dueOn < t ? 'LATE' : 'TODO', time: null });
    }
    for (const e of pending) {
      out.push({ id: `RECURRING_EXPENSE:${e.id}`, kind: 'RECURRING_EXPENSE', label: `Confirmer : ${e.description ?? 'dépense'}`, detail: null, route: '/argent', status: 'TODO', time: null });
    }
    return out;
  }

  async today(fromParam?: string): Promise<TodaySummary> {
    await this.meta.load();
    const t = await this.time.today();
    const tz = await this.time.timezone();
    const since = new Date(this.time.now().getTime() - 3 * 86_400_000);
    const from = fromParam && isLocalDate(fromParam) && fromParam <= t ? fromParam : addDays(t, -1);
    const [all, alerts, eggsInStock, incubators, liveCount, batches, toCollect, recent, activity] = await Promise.all([
      this.tasks(),
      this.alerts(),
      this.eggs.stockTotal(),
      this.hatchery.incubators(),
      this.flock.liveCount(),
      this.hatchery.openBatches(),
      this.sales.toCollectMinor(),
      this.prisma.auditLog.findMany({ where: { farmId: Context.farmId(), at: { gte: since }, entityType: 'TurningCheck' }, orderBy: { at: 'desc' } }),
      this.prisma.auditLog.findMany({
        where: { farmId: Context.farmId(),
          ...(from !== '0001-01-01' ? { at: { gte: new Date(addDays(from, -1) + 'T00:00:00Z') } } : {}),
          ...(Context.get().role === 'VIEWER' ? { entityType: { notIn: ADMIN_ENTITIES } } : {}),
        },
        orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 6,
      }),
    ]);
    const local = recent.map((a) => ({ a, day: localDateOf(a.at, tz) }));
    return {
      date: t,
      kpis: {
        eggsInStock,
        freePlaces: incubators.filter((i) => i.status === 'ACTIVE').reduce((a, i) => a + i.free, 0),
        chicks: liveCount + batches.reduce((a, b) => a + Math.max(0, b.readyToTransfer), 0),
        toCollectMinor: toCollect,
      },
      urgent: alerts.filter((a) => a.severity !== 'INFO'),
      tasks: all.filter((x) => x.status !== 'DONE').sort((a, b) => (a.status === 'LATE' ? -1 : 0) - (b.status === 'LATE' ? -1 : 0)),
      doneCount: all.filter((x) => x.status === 'DONE').length + local.filter((x) => x.day === t && x.a.entityType === 'TurningCheck').length,
      activity: activity.filter((x) => localDateOf(x.at, tz) >= from).map((x) => this.activityItem(x)),
    };
  }

  // ---------------- Journal ----------------

  async activity(memberId: string | undefined, limit: string | undefined, alertsOnly = false, window?: PageWindow): Promise<ActivityItem[]> {
    await this.meta.load();
    const n = Number(limit ?? 50);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        farmId: Context.farmId(),
        ...(memberId && UUID.test(memberId) ? { actorId: memberId } : {}),
        ...(alertsOnly ? { entityType: 'Alert' } : Context.get().role === 'VIEWER' ? { entityType: { notIn: ADMIN_ENTITIES } } : {}),
      },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      ...window,
      take: window?.take ?? (Number.isFinite(n) && n > 0 ? Math.min(200, Math.floor(n)) : 50),
    });
    return rows.map((a) => this.activityItem(a));
  }

  async history(type: string, id: string): Promise<HistoryEntry[]> {
    await this.meta.load();
    if (!UUID.test(id)) return [];
    if (Context.get().role === 'VIEWER' && ADMIN_ENTITIES.includes(type)) return [];
    const rows = await this.prisma.auditLog.findMany({ where: { farmId: Context.farmId(), entityType: type, entityId: id }, orderBy: { at: 'desc' } });
    return rows.map((a) => ({ id: a.id, at: a.at.toISOString(), actor: this.meta.actor(a.actorId), action: a.action, summary: a.summary, reason: a.reason, changes: (a.changes ?? []) as HistoryEntry['changes'] }));
  }

  private activityItem(a: AuditLog): ActivityItem {
    return { id: a.id, at: a.at.toISOString(), actor: this.meta.actor(a.actorId), action: a.summary, entityType: a.entityType, entityId: a.entityId, route: a.route };
  }

  // ---------------- Bilans ----------------

  async overview(fromParam?: string, toParam?: string) {
    const t = await this.time.today();
    const to = toParam && isLocalDate(toParam) && toParam < t ? toParam : t;
    const from = fromParam && isLocalDate(fromParam) && fromParam <= to ? fromParam : addDays(to, -90);
    const breeds = await this.breeding.breeds();
    const ids = breeds.map((b) => b.id);
    const [rates, mortality, eggs, sold, totalPlaces, laying, calibration] = await Promise.all([
      this.hatchery.breedRates(ids, from, to),
      this.flock.mortalityByBreedSince(from, to),
      this.eggs.collectedByBreedSince(from, to),
      this.sales.deliveredByBreed(from, to),
      this.hatchery.activeCapacity(),
      Promise.all(ids.map((id) => this.eggs.layingPerDay(id))),
      this.hatchery.breedRates(ids),
    ]);
    const byBreed = breeds.map((b) => {
      const r = rates.get(b.id)!;
      const m = mortality.get(b.id) ?? { initial: 0, deaths: 0 };
      const mort: RateValue = m.initial >= MIN_MORTALITY_DENOMINATOR
        ? ({ value: m.deaths / m.initial, numerator: m.deaths, denominator: m.initial, reason: null } as unknown as RateValue)
        : { value: null, numerator: m.deaths, denominator: m.initial, reason: 'TOO_FEW' };
      return { breedId: b.id, name: b.name, eggs: eggs.get(b.id) ?? 0, fertility: r.fertility, hatch: r.hatch, mortality: mort, salesMinor: sold.get(b.id)?.amount ?? 0, birdsSold: sold.get(b.id)?.birds ?? 0 };
    });
    const settings = await this.breeding.settings();
    const baseline = ids[0] ? calibration.get(ids[0]) : undefined;
    const fert = baseline?.fertility.value ?? settings.defaultFertilityPercent / 100;
    const hatch = baseline?.hatch.value ?? settings.defaultHatchPercent / 100;
    const usablePerDay = laying.reduce((a, x) => a + x, 0);
    const p = breeds[0]?.params;
    const capacity = p
      ? capacityDiagnostic({ totalPlaces, utilisation: settings.incubatorUtilisationPercent / 100, fertility: fert, hatchRate: hatch, usableEggsPerDay: usablePerDay, transferDay: p.hatchStartDay + 1, candlingDay: p.candlingDay })
      : null;
    return {
      from, to, byBreed, capacity,
      occupancyDays: p ? placeOccupancyDays(fert, p.hatchStartDay + 1, p.candlingDay) : null,
      expectedNextMonth: { kind: 'forecast' as const, value: Math.floor(usablePerDay * 30 * fert * hatch), reliability: 'WEAK_HISTORY' as const },
    };
  }
}
