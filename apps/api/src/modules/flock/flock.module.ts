import { Global, Module } from '@nestjs/common';
import { BreedingModule } from '../breeding/breeding.module';
import { EggsModule } from '../eggs/eggs.module';
import { HatcheryModule } from '../hatchery/hatchery.module';
import { TARGET_LABELS } from '../health/target-labels';
import { FlockController } from './api/flock.controller';
import { FlockPorts } from './application/flock.ports';
import { FlockService } from './application/flock.service';
import { FlockView } from './application/flock.view';
import { FlockFacade } from './facade';
import { FlockTargets } from './infrastructure/flock-targets';

/** Bâtiments, sorties de poussins et lots d'élevage. */
@Module({
  imports: [BreedingModule, EggsModule, HatcheryModule],
  controllers: [FlockController],
  providers: [FlockService, FlockView, FlockPorts, FlockFacade],
  exports: [FlockFacade],
})
export class FlockModule {}

/**
 * Fournit `TARGET_LABELS` au module santé (qui ne peut pas importer flock sans cycle) :
 * module global, donc injectable partout.
 */
@Global()
@Module({
  imports: [BreedingModule],
  providers: [FlockTargets, { provide: TARGET_LABELS, useExisting: FlockTargets }],
  exports: [TARGET_LABELS],
})
export class FlockTargetsModule {}
