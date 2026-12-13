import { Module } from '@nestjs/common';
import { BreedingModule } from '../breeding/breeding.module';
import { EggsModule } from '../eggs/eggs.module';
import { HatcheryController } from './api/hatchery.controller';
import { HatcheryPorts } from './application/hatchery.ports';
import { HatcheryService } from './application/hatchery.service';
import { HatcheryView } from './application/hatchery.view';
import { HatcheryFacade } from './facade';

/** Couveuses, chargements, mirages, éclosions, clôtures. */
@Module({
  imports: [BreedingModule, EggsModule],
  controllers: [HatcheryController],
  providers: [HatcheryService, HatcheryView, HatcheryPorts, HatcheryFacade],
  exports: [HatcheryFacade],
})
export class HatcheryModule {}
