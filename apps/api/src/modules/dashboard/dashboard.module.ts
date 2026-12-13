import { Module } from '@nestjs/common';
import { BreedingModule } from '../breeding/breeding.module';
import { EggsModule } from '../eggs/eggs.module';
import { FinanceModule } from '../finance/finance.module';
import { FlockModule } from '../flock/flock.module';
import { HatcheryModule } from '../hatchery/hatchery.module';
import { HealthModule } from '../health/health.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesModule } from '../sales/sales.module';
import { DashboardController } from './api/dashboard.controller';
import { DashboardService } from './application/dashboard.service';

/** « Aujourd'hui », alertes, fil d'activité, historique des fiches, bilans : lecture des façades (seule table propre : `alert_states`). */
@Module({
  imports: [BreedingModule, EggsModule, HatcheryModule, FlockModule, HealthModule, InventoryModule, FinanceModule, SalesModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
