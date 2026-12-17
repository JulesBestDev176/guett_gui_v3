import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { expenseInput, recurringExpenseInput, type ExpenseInput } from '@guettgui/contracts';
import { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { FinanceService, type ConfirmExpenseInput, type RecurringExpenseInput } from '../application/finance.service';

/** Corps des actions sans schéma partagé dans libs/contracts (formes du mode démo). */
const confirmExpenseInput = z.object({ amountMinor: z.number().int().min(1).optional(), skip: z.boolean().optional() }).strict();
const cancelExpenseInput = z.object({ reason: z.string().trim().max(500).optional() }).strict();

@Controller()
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @CheckPolicies('read', 'Money')
  @Get('expenses')
  list(@Query('month') month?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.finance.list(month, window), window);
  }

  @CheckPolicies('create', 'Money')
  @Post('expenses')
  create(@Body(new ZodPipe(expenseInput)) input: ExpenseInput) {
    return this.finance.create(input);
  }

  @CheckPolicies('update', 'Money')
  @Post('expenses/:id/confirm')
  confirm(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(confirmExpenseInput)) input: ConfirmExpenseInput) {
    return this.finance.confirm(id, input);
  }

  @CheckPolicies('cancel', 'Money')
  @Post('expenses/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(cancelExpenseInput)) input: { reason?: string }) {
    return this.finance.cancel(id, input.reason || null);
  }

  @CheckPolicies('read', 'Money')
  @Get('recurring-expenses')
  listRecurring() {
    return this.finance.listRecurring();
  }

  @CheckPolicies('create', 'Money')
  @Post('recurring-expenses')
  createRecurring(@Body(new ZodPipe(recurringExpenseInput)) input: RecurringExpenseInput) {
    return this.finance.createRecurring(input);
  }
}
