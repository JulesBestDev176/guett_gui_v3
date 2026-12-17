import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { cashContributionInput, cashOpeningInput, type CashContributionInput, type CashOpeningInput } from '@guettgui/contracts';
import { ZodPipe } from '../../../core/zod.pipe';
import { CheckPolicies } from '../../../core/policies';
import { MoneyService } from '../application/money.service';

@Controller()
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @CheckPolicies('read', 'Money')
  @Get('money/cash')
  cash() { return this.money.cash(); }

  @CheckPolicies('create', 'Money')
  @Post('money/cash/opening')
  openCash(@Body(new ZodPipe(cashOpeningInput)) input: CashOpeningInput) { return this.money.openCash(input); }

  @CheckPolicies('create', 'Money')
  @Post('money/cash/contributions')
  contribute(@Body(new ZodPipe(cashContributionInput)) input: CashContributionInput) { return this.money.contribute(input); }

  @CheckPolicies('read', 'Money')
  @Get('money/summary')
  summary(@Query('month') month?: string) {
    return this.money.summary(month);
  }
}
