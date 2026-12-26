import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { FarmSubscriptionController, PlatformController } from './api/platform.controller';
import { PlatformService } from './application/platform.service';

/** Tableau de bord de l'administrateur de la plateforme et page « Abonnement » des élevages (ADR 0014). */
@Module({
  imports: [IdentityModule, SubscriptionModule],
  controllers: [PlatformController, FarmSubscriptionController],
  providers: [PlatformService],
})
export class PlatformModule {}
