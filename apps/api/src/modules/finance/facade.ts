import { Injectable } from '@nestjs/common';
import type { Expense, ExpenseCategory } from '@guettgui/contracts';
import { Context } from '../../core/context';
import { fromLocal } from '../../core/dates';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { FinanceService } from './application/finance.service';
import { FinanceView } from './application/finance.view';

export interface ExpenseTotals {
  spentMinor: number;
  byCategory: Array<{ category: ExpenseCategory; amountMinor: number }>;
  /** Payé par membre (`userId` null = non attribué). */
  byPayer: Array<{ userId: string | null; amountMinor: number }>;
}

/** Ce que les autres modules (synthèse argent, aujourd'hui, alertes, bilans) peuvent demander aux finances. */
@Injectable()
export class FinanceFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
    private readonly view: FinanceView,
    private readonly meta: MetaService,
  ) {}

  /** Totaux des dépenses confirmées sur `[from, to]` (jours locaux inclus), par catégorie et par payeur. */
  async expenseTotals(from: string, to: string): Promise<ExpenseTotals> {
    const where = { farmId: Context.farmId(), status: 'CONFIRMED' as const, date: { gte: fromLocal(from), lte: fromLocal(to) } };
    const [cats, payers] = await Promise.all([
      this.prisma.expense.groupBy({ by: ['category'], where, _sum: { amountMinor: true } }),
      this.prisma.expense.groupBy({ by: ['paidBy'], where, _sum: { amountMinor: true } }),
    ]);
    const byCategory = cats
      .map((c) => ({ category: c.category as ExpenseCategory, amountMinor: c._sum.amountMinor ?? 0 }))
      .sort((a, b) => b.amountMinor - a.amountMinor);
    return {
      spentMinor: byCategory.reduce((a, c) => a + c.amountMinor, 0),
      byCategory,
      byPayer: payers.map((p) => ({ userId: p.paidBy, amountMinor: p._sum.amountMinor ?? 0 })),
    };
  }

  async cashExpenses(opening: Date, date: Date, until: Date) {
    return this.prisma.expense.findMany({
      where: { farmId: Context.farmId(), status: 'CONFIRMED', funding: 'CASH',
        date: { gte: date, lte: until }, createdAt: { gt: opening } },
      select: { id: true, date: true, createdAt: true, amountMinor: true, description: true },
    });
  }

  async personalExpenseTotal(until: Date): Promise<number> {
    const total = await this.prisma.expense.aggregate({
      where: { farmId: Context.farmId(), status: 'CONFIRMED', funding: 'PERSONAL', date: { lte: until } },
      _sum: { amountMinor: true },
    });
    return total._sum.amountMinor ?? 0;
  }

  /** Dépenses du mois générées par les modèles et encore à confirmer (tâches, synthèse). */
  async pendingConfirmation(): Promise<Expense[]> {
    await this.meta.load();
    const rows = await this.prisma.expense.findMany({ where: { farmId: Context.farmId(), status: 'PENDING_CONFIRMATION' }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((e) => this.view.expense(e));
  }

  /** Génère (idempotent) les dépenses récurrentes du mois dont le jour est passé ; renvoie le nombre créé. */
  generatePendingRecurring(db: Db, today: string, month?: string): Promise<number> {
    return this.finance.generatePendingRecurring(db, today, month);
  }
}
