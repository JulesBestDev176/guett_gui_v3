import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module';
import { IdentityModule } from '../identity/identity.module';
import { SalesModule } from '../sales/sales.module';
import { MoneyController } from './api/money.controller';
import { MoneyService } from './application/money.service';

/** Synthèse de l'argent : compose les façades finances et ventes (aucune table propre). */
@Module({
  imports: [FinanceModule, SalesModule, IdentityModule],
  controllers: [MoneyController],
  providers: [MoneyService],
})
export class MoneyModule {}
