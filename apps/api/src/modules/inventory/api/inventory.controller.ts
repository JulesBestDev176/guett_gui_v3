import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { stockItemInput, stockMovementInput } from '@guettgui/contracts';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { InventoryService, type StockItemInput, type StockMovementInput } from '../application/inventory.service';

@Controller('stock-items')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @CheckPolicies('read', 'Money')
  @Get()
  list(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.inventory.list(window), window);
  }

  @CheckPolicies('read', 'Money')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.get(id);
  }

  @CheckPolicies('create', 'Money')
  @Post()
  create(@Body(new ZodPipe(stockItemInput)) input: StockItemInput) {
    return this.inventory.create(input);
  }

  @CheckPolicies('update', 'Money')
  @Post(':id/movements')
  move(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(stockMovementInput)) input: StockMovementInput) {
    return this.inventory.move(id, input);
  }
}
