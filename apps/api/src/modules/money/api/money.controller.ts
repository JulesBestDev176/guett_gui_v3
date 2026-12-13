import { Controller, Get, Query } from '@nestjs/common';
import { CheckPolicies } from '../../../core/policies';
import { MoneyService } from '../application/money.service';

@Controller()
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @CheckPolicies('read', 'Money')
  @Get('money/summary')
  summary(@Query('month') month?: string) {
    return this.money.summary(month);
  }
}
