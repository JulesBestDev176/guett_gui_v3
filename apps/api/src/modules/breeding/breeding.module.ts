import { Module } from '@nestjs/common';
import { BreedingController } from './api/breeding.controller';
import { BreedingPorts } from './application/breeding.ports';
import { BreedingService } from './application/breeding.service';
import { BreedingView } from './application/breeding.view';
import { BreedingFacade } from './facade';

/** Races, groupes de reproducteurs et animaux. */
@Module({
  controllers: [BreedingController],
  providers: [BreedingService, BreedingView, BreedingPorts, BreedingFacade],
  exports: [BreedingFacade],
})
export class BreedingModule {}
