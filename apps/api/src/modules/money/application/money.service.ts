import { Injectable } from '@nestjs/common';
import { cashSummary, type CashContributionInput, type CashOpeningInput, type MoneySummary } from '@guettgui/contracts';
import { isLocalDate } from '@guettgui/domain';
import { AuditService } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { conflict, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import { FinanceFacade } from '../../finance/facade';
import { IdentityFacade } from '../../identity/facade';
import { lastDayOf } from '../../sales/application/month';
import { SalesFacade } from '../../sales/facade';

/** Synthèse « Argent » du mois : encaissé (ventes) − dépensé (finances), restes à encaisser, par membre. */
@Injectable()
export class MoneyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: FarmTime,
    private readonly meta: MetaService,
    private readonly finance: FinanceFacade,
    private readonly sales: SalesFacade,
    private readonly identity: IdentityFacade,
    private readonly audit: AuditService,
  ) {}

  async openCash(input: CashOpeningInput) {
    const farmId = Context.farmId();
    const date = fromLocal(await this.time.today());
    await this.prisma.tx(async (db) => {
      const result = await db.cashOpening.createMany({
        data: { farmId, date, amountMinor: input.amountMinor, createdBy: Context.userId() },
        skipDuplicates: true,
      });
      if (!result.count) conflict('INVALID_STATE', 'La caisse a déjà un solde d’ouverture.');
      await this.audit.log(db, { entityType: 'CashOpening', entityId: farmId, summary: 'a compté le solde d’ouverture de la caisse',
        action: 'CREATE', route: '/argent/caisse' });
    });
    return this.cash();
  }

  async contribute(input: CashContributionInput) {
    const farmId = Context.farmId();
    const date = fromLocal(await this.time.today());
    await this.prisma.tx(async (db) => {
      const opening = await db.cashOpening.findUnique({ where: { farmId } });
      if (!opening) conflict('INVALID_STATE', 'Enregistre d’abord le solde d’ouverture.');
      const member = await db.membership.findFirst({ where: { farmId, userId: input.memberId, status: 'ACTIVE' } });
      if (!member) unprocessable('VALIDATION_FAILED', 'Choisis un associé actif de l’élevage.');
      const contribution = await db.cashContribution.create({
        data: { farmId, memberId: input.memberId, date, amountMinor: input.amountMinor,
          note: input.note || null, createdBy: Context.userId() },
      });
      await this.audit.log(db, { entityType: 'CashContribution', entityId: contribution.id,
        summary: 'a enregistré un apport en espèces', action: 'CREATE', route: '/argent/caisse' });
    });
    return this.cash();
  }

  async cash() {
    const until = fromLocal(await this.time.today());
    const [opening, personal, historical] = await Promise.all([
      this.prisma.cashOpening.findUnique({ where: { farmId: Context.farmId() } }),
      this.finance.personalExpenseTotal(until),
      this.prisma.cashContribution.findMany({
        where: { farmId: Context.farmId(), historical: true },
        include: { member: { select: { fullName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);
    const historicalContributions = historical.map((entry) => ({
      id: entry.id, memberName: entry.member.fullName, amountMinor: entry.amountMinor, note: entry.note,
    }));
    if (!opening) return cashSummary(null, [], personal, 0, historicalContributions);
    const [spent, received, contributions] = await Promise.all([
      this.finance.cashExpenses(opening.createdAt, opening.date, until),
      this.sales.cashPayments(opening.createdAt, opening.date, until),
      this.prisma.cashContribution.findMany({
        where: { farmId: Context.farmId(), historical: false, date: { gte: opening.date, lte: until } },
        include: { member: { select: { fullName: true } } },
      }),
    ]);
    return cashSummary({ amountMinor: opening.amountMinor, date: toLocal(opening.date), recordedAt: opening.createdAt.toISOString() }, [
      ...spent.map((e) => ({ id: e.id, date: toLocal(e.date), recordedAt: e.createdAt.toISOString(), label: e.description || 'Dépense payée en caisse', amountMinor: -e.amountMinor })),
      ...received.map((e) => ({ id: e.id, date: toLocal(e.date), recordedAt: e.createdAt.toISOString(), label: e.order ? `Encaissement · ${e.order.code}` : 'Encaissement en espèces', amountMinor: e.amountMinor })),
      ...contributions.map((e) => ({ id: e.id, date: toLocal(e.date), recordedAt: e.createdAt.toISOString(),
        label: ['Apport · ' + e.member.fullName, e.note].filter(Boolean).join(' · '), amountMinor: e.amountMinor })),
    ], personal, contributions.reduce((sum, e) => sum + e.amountMinor, 0), historicalContributions);
  }

  async summary(monthParam: string | undefined): Promise<MoneySummary> {
    await this.meta.load();
    const today = await this.time.today();
    const isYear = monthParam !== undefined && /^[1-9]\d{3}$/.test(monthParam);
    const isAll = monthParam === 'all';
    const isDay = !!monthParam && isLocalDate(monthParam);
    const month = isYear || isAll || isDay || (monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam))
      ? monthParam! : today.slice(0, 7);
    const from = isDay ? month : isAll ? '0001-01-01' : isYear ? `${month}-01-01` : `${month}-01`;
    const to = isDay ? month : isAll ? '9999-12-31' : isYear ? `${month}-12-31` : lastDayOf(month);
    // Génère les dépenses récurrentes du mois à confirmer (idempotent).
    if (!isAll && !isYear && !isDay) await this.prisma.tx((db) => this.finance.generatePendingRecurring(db, today, month));
    const [pays, totals, pendingRecurring, receivables, members] = await Promise.all([
      this.sales.paymentsInRange(from, to),
      this.finance.expenseTotals(from, to),
      this.finance.pendingConfirmation(),
      this.sales.receivables(),
      this.identity.memberUserIds(),
    ]);
    const receivedMinor = pays.reduce((a, p) => a + p.amountMinor, 0);
    const byMember = members
      .map((userId) => ({
        member: this.meta.actor(userId),
        receivedMinor: pays.filter((p) => p.receivedBy === userId).reduce((a, p) => a + p.amountMinor, 0),
        paidMinor: totals.byPayer.filter((p) => p.userId === userId).reduce((a, p) => a + p.amountMinor, 0),
      }))
      .filter((x) => x.receivedMinor || x.paidMinor);
    return {
      month, receivedMinor, spentMinor: totals.spentMinor, balanceMinor: receivedMinor - totals.spentMinor,
      pendingRecurring, receivables, byCategory: totals.byCategory, byMember,
    };
  }
}
