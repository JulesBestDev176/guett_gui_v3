import { Module } from '@nestjs/common';
import { HealthController } from './api/health.controller';
import { HealthService } from './application/health.service';
import { HealthView } from './application/health.view';
import { HealthFacade } from './facade';

/** `TARGET_LABELS` (target-labels.ts) est facultatif : à fournir par le module des lots quand il existera. */
@Module({
  controllers: [HealthController],
  providers: [HealthService, HealthView, HealthFacade],
  exports: [HealthFacade],
})
export class HealthModule {}
