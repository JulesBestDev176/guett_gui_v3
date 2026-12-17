import type { PageWindow } from '../../../core/pagination';
import { isLocalDate } from '@guettgui/domain';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EXPENSE_STOCK_KINDS, type Expense, type ExpenseInput, type RecurringExpense } from '@guettgui/contracts';
import type { z } from 'zod';
import type { recurringExpenseInput } from '@guettgui/contracts';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal } from '../../../core/dates';
import { DomainEvents } from '../../../core/domain-events';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { InventoryFacade } from '../../inventory/facade';
import { FinanceView } from './finance.view';
import { formatFarmMoney } from './money-format';

export type RecurringExpenseInput = z.infer<typeof recurringExpenseInput>;
export interface ConfirmExpenseInput {
  amountMinor?: number;
  skip?: boolean;
}

/** Bornes `[début, fin]` d'un mois `YYYY-MM` en colonnes `date`. */
export function monthRange(month: string): { gte: Date; lt: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { gte: fromLocal(`${month}-01`), lt: fromLocal(`${next}-01`) };
}

@Injectable()
export class FinanceService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: FinanceView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly inventory: InventoryFacade,
  ) {}

  onModuleInit(): void {
    // Achat d'un reproducteur → dépense confirmée « Achat <bague> » (même transaction).
    this.events.on('breeding.animalPurchased', async (db, p) => {
      if (!(p.amountMinor > 0)) return;
      const userId = Context.maybe()?.userId ?? null;
      const e = await db.expense.create({
        data: {
          farmId: p.farmId,
          createdBy: userId,
          updatedBy: userId,
          date: fromLocal(p.date),
          category: 'BREEDERS',
          amountMinor: p.amountMinor,
          description: `Achat ${p.tag}`,
          supplierName: p.supplierName,
          paidBy: userId,
          status: 'CONFIRMED',
          allocationKind: 'GENERAL',
        },
      });
      await this.audit.log(db, { entityType: 'Expense', entityId: e.id, summary: `a noté une dépense de ${await formatFarmMoney(db, p.farmId, p.amountMinor)}`, route: '/argent' }, userId, p.farmId);
    });
  }

  async list(month: string | undefined, window?: PageWindow): Promise<Expense[]> {
    await this.meta.load();
    const rows = await this.prisma.expense.findMany({
      where: { farmId: Context.farmId(), ...(month && isLocalDate(month) ? { date: fromLocal(month) }
          : month && /^\d{4}-\d{2}$/.test(month) ? { date: monthRange(month) }
          : month && /^[1-9]\d{3}$/.test(month) ? { date: { gte: fromLocal(`${month}-01-01`), lte: fromLocal(`${month}-12-31`) } }
          : {}) },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      ...window,
    });
    return rows.map((e) => this.view.expense(e));
  }

  /** Dépense confirmée ; un achat lié à un article crée aussi l'entrée en stock, même transaction (R-D-4). */
  async create(i: ExpenseInput): Promise<Expense> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      if (i.paidById && !await db.membership.findFirst({ where: { farmId, userId: i.paidById, status: 'ACTIVE' } })) {
        unprocessable('VALIDATION_FAILED', 'Choisissez un membre actif de l’élevage');
      }
      const expectedKind = EXPENSE_STOCK_KINDS[i.category as keyof typeof EXPENSE_STOCK_KINDS];
      if (i.stock && 'newItem' in i.stock && expectedKind && i.stock.newItem.kind !== expectedKind) {
        unprocessable('VALIDATION_FAILED', 'Le type de l’article doit correspondre au motif');
      }
      const item = i.stock
        ? 'newItem' in i.stock ? await this.inventory.createForPurchase(db, i.stock.newItem) : await this.inventory.requireItem(db, i.stock.stockItemId)
        : null;
      if (expectedKind && item && item.kind !== expectedKind) unprocessable('VALIDATION_FAILED', 'Choisissez un article du type correspondant');
      const e = await db.expense.create({
        data: {
          ...created(),
          date: fromLocal(i.date),
          category: i.category,
          amountMinor: i.amountMinor,
          description: i.description ?? null,
          supplierName: i.supplierName ?? null,
          paidBy: i.paidById ?? Context.userId(),
          status: 'CONFIRMED',
          allocationKind: i.allocation.kind,
          allocationRef: i.allocation.ref,
          stockItemId: item?.id ?? null,
          funding: i.funding ?? null,
        },
      });
      if (i.stock && item) await this.inventory.purchase(db, { stockItemId: item.id, date: i.date, quantity: i.stock.quantity, costMinor: i.amountMinor, expenseId: e.id });
      await this.audit.log(db, { entityType: 'Expense', entityId: e.id, summary: `a noté une dépense de ${await formatFarmMoney(db, farmId, i.amountMinor)}`, route: '/argent' });
      return e;
    });
    return this.view.expense(row);
  }

  /** Confirme (ou ignore pour ce mois) une dépense du mois générée par un modèle (R-D-2). */
  async confirm(id: string, body: ConfirmExpenseInput): Promise<Expense> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const e = await this.find(db, id);
      checkVersion(e);
      // Seule une dépense mensuelle en attente se confirme ou se saute (une dépense annulée reste annulée).
      if (e.status !== 'PENDING_CONFIRMATION') conflict('INVALID_STATE', 'Cette dépense n’est plus en attente de confirmation');
      const updated = await db.expense.update({
        where: { id: e.id },
        data: { status: body.skip ? 'CANCELLED' : 'CONFIRMED', ...(body.amountMinor ? { amountMinor: body.amountMinor } : {}), paidBy: Context.userId(), ...touched() },
      });
      const changes = [{ field: 'status', before: e.status, after: updated.status }];
      if (updated.amountMinor !== e.amountMinor) changes.push({ field: 'amountMinor', before: e.amountMinor as never, after: updated.amountMinor as never });
      await this.audit.log(db, { entityType: 'Expense', entityId: e.id, summary: body.skip ? 'a ignoré une dépense du mois' : 'a confirmé une dépense du mois', route: '/argent', action: 'UPDATE', changes });
      return updated;
    });
    return this.view.expense(row);
  }

  /** Annulation = statut + motif, jamais de suppression. */
  async cancel(id: string, reason: string | null): Promise<Expense> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const e = await this.find(db, id);
      checkVersion(e);
      const updated = await db.expense.update({ where: { id: e.id }, data: { status: 'CANCELLED', cancelReason: reason, ...touched() } });
      await this.audit.log(db, { entityType: 'Expense', entityId: e.id, summary: 'a annulé une dépense', route: '/argent', action: 'UPDATE', reason, changes: [{ field: 'status', before: e.status, after: 'CANCELLED' }] });
      return updated;
    });
    return this.view.expense(row);
  }

  async listRecurring(): Promise<RecurringExpense[]> {
    await this.meta.load();
    const rows = await this.prisma.recurringExpense.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((x) => this.view.recurring(x));
  }

  async createRecurring(i: RecurringExpenseInput): Promise<RecurringExpense> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const x = await db.recurringExpense.create({ data: { ...created(), label: i.label, category: i.category, amountMinor: i.amountMinor, dayOfMonth: i.dayOfMonth, active: true } });
      await this.audit.log(db, { entityType: 'RecurringExpense', entityId: x.id, summary: `a ajouté la dépense du mois « ${x.label} »`, route: '/argent' });
      return x;
    });
    return this.view.recurring(row);
  }

  /**
   * Génère, pour le mois, les dépenses « à confirmer » des modèles actifs dont le jour est passé.
   * Idempotent grâce à `unique(farmId, recurringId, period)` (R-D-2) : un rejeu ne crée rien.
   */
  async generatePendingRecurring(db: Db, today: string, month: string = today.slice(0, 7)): Promise<number> {
    const farmId = Context.farmId();
    const models = await db.recurringExpense.findMany({ where: { farmId, active: true } });
    const due = models
      .map((rec) => ({ rec, day: `${month}-${String(rec.dayOfMonth).padStart(2, '0')}` }))
      .filter((x) => x.day <= today);
    if (due.length === 0) return 0;
    const r = await db.expense.createMany({
      data: due.map(({ rec, day }) => ({
        farmId,
        createdBy: null,
        updatedBy: null,
        date: fromLocal(day),
        category: rec.category,
        amountMinor: rec.amountMinor,
        description: rec.label,
        supplierName: null,
        paidBy: null,
        status: 'PENDING_CONFIRMATION' as const,
        recurringId: rec.id,
        period: month,
        allocationKind: 'GENERAL' as const,
      })),
      skipDuplicates: true,
    });
    return r.count;
  }

  private async find(db: Db, id: string) {
    return (await db.expense.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Dépense');
  }
}
