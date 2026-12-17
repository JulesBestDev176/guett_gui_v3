import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { cashContributionInput, cashMovementPage, cashOpeningInput, type CashContributionInput, type CashOpeningInput } from '@guettgui/contracts';
import { ZodPipe } from '../../../core/zod.pipe';
import { pageWindow } from '../../../core/pagination';
import { CheckPolicies } from '../../../core/policies';
import { MoneyService } from '../application/money.service';

@Controller()
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @CheckPolicies('read', 'Money')
  @Get('money/cash')
  async cash(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    const cash = await this.money.cash();
    return window ? cashMovementPage(cash, window.skip, window.take - 1) : cash;
  }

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
