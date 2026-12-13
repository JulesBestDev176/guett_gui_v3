import { Module } from '@nestjs/common';
import { BreedingModule } from '../breeding/breeding.module';
import { EggsModule } from '../eggs/eggs.module';
import { FlockModule } from '../flock/flock.module';
import { HatcheryModule } from '../hatchery/hatchery.module';
import { HealthModule } from '../health/health.module';
import { IdentityModule } from '../identity/identity.module';
import { SalesController } from './api/sales.controller';
import { AvailabilityService } from './application/availability.service';
import { SalesService } from './application/sales.service';
import { SalesView } from './application/sales.view';
import { SalesFacade } from './facade';

/** Clients, grille de prix, disponibilités, commandes, livraisons, paiements, ventes rapides. */
@Module({
  imports: [IdentityModule, BreedingModule, EggsModule, HatcheryModule, FlockModule, HealthModule],
  controllers: [SalesController],
  providers: [SalesService, SalesView, AvailabilityService, SalesFacade],
  exports: [SalesFacade],
})
export class SalesModule {}
