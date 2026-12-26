import { Module } from '@nestjs/common';
import { SubscriptionService } from './application/subscription.service';
import { SubscriptionFacade } from './facade';

/** Abonnements des élevages (ADR 0014) : règles et écritures. Les routes sont dans le module plateforme. */
@Module({
  providers: [SubscriptionService, SubscriptionFacade],
  exports: [SubscriptionFacade],
})
export class SubscriptionModule {}
