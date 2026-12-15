import { Module } from '@nestjs/common';
import { BreedingController } from './api/breeding.controller';
import { BreedingService } from './application/breeding.service';
import { BreedingView } from './application/breeding.view';
import { BreedingFacade } from './facade';

/** Races et pool de reproductrices par race. */
@Module({
  controllers: [BreedingController],
  providers: [BreedingService, BreedingView, BreedingFacade],
  exports: [BreedingFacade],
})
export class BreedingModule {}
