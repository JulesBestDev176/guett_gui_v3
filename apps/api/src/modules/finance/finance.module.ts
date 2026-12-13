import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { FinanceController } from './api/finance.controller';
import { FinanceService } from './application/finance.service';
import { FinanceView } from './application/finance.view';
import { FinanceFacade } from './facade';

@Module({
  imports: [InventoryModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceView, FinanceFacade],
  exports: [FinanceFacade],
})
export class FinanceModule {}
