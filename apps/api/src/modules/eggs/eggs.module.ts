import { Module } from '@nestjs/common';
import { BreedingModule } from '../breeding/breeding.module';
import { EggsController } from './api/eggs.controller';
import { EggsService } from './application/eggs.service';
import { EggsView } from './application/eggs.view';
import { EggsFacade } from './facade';

/** Ponte, lots d'œufs, stock et sorties d'œufs. */
@Module({
  imports: [BreedingModule],
  controllers: [EggsController],
  providers: [EggsService, EggsView, EggsFacade],
  exports: [EggsFacade],
})
export class EggsModule {}
