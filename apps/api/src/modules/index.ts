import type { Type } from '@nestjs/common';
import { AssistantModule } from './assistant/assistant.module';
import { BreedingModule } from './breeding/breeding.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EggsModule } from './eggs/eggs.module';
import { FinanceModule } from './finance/finance.module';
import { FlockModule, FlockTargetsModule } from './flock/flock.module';
import { HatcheryModule } from './hatchery/hatchery.module';
import { HealthModule } from './health/health.module';
import { InventoryModule } from './inventory/inventory.module';
import { MarketModule } from './market/market.module';
import { MoneyModule } from './money/money.module';
import { PlatformModule } from './platform/platform.module';
import { SalesModule } from './sales/sales.module';

/** Modules métier enregistrés dans l'application (un par contexte, docs/architecture/01-vue-ensemble.md). */
export const FEATURE_MODULES: Array<Type<unknown>> = [InventoryModule, FinanceModule, HealthModule, BreedingModule, EggsModule, HatcheryModule, FlockModule, FlockTargetsModule, SalesModule, MoneyModule, DashboardModule, AssistantModule, PlatformModule, MarketModule];
