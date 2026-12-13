import { Module } from '@nestjs/common';
import { InventoryController } from './api/inventory.controller';
import { InventoryService } from './application/inventory.service';
import { InventoryView } from './application/inventory.view';
import { InventoryFacade } from './facade';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, InventoryView, InventoryFacade],
  exports: [InventoryFacade],
})
export class InventoryModule {}
