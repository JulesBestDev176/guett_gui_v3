import { Injectable } from '@nestjs/common';
import type { Expense, ExpenseCategory, RecurringExpense } from '@guettgui/contracts';
import { toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Expense as ExpenseRow, RecurringExpense as RecurringRow } from '../../../generated/prisma/client';

/** Lignes Prisma → DTO (même forme que le mode démo, views.ts#expense et routes-biz.ts). */
@Injectable()
export class FinanceView {
  constructor(private readonly meta: MetaService) {}

  expense(e: ExpenseRow): Expense {
    return {
      id: e.id,
      date: toLocal(e.date),
      category: e.category as ExpenseCategory,
      amountMinor: e.amountMinor,
      funding: e.funding,
      description: e.description,
      supplierName: e.supplierName,
      paidBy: e.paidBy ? this.meta.actor(e.paidBy) : null,
      status: e.status,
      recurringId: e.recurringId,
      allocation: { kind: e.allocationKind, ref: e.allocationRef },
      addToStock: !!e.stockItemId,
      meta: this.meta.meta(e),
    };
  }

  recurring(x: RecurringRow): RecurringExpense {
    return { id: x.id, label: x.label, category: x.category as ExpenseCategory, amountMinor: x.amountMinor, dayOfMonth: x.dayOfMonth, active: x.active, meta: this.meta.meta(x) };
  }
}
