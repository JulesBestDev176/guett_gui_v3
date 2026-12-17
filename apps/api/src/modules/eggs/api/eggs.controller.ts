import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { eggCollectionInput, eggExitInput, type EggCollectionInput, type EggExitInput } from '@guettgui/contracts';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { EggsService } from '../application/eggs.service';

@Controller()
export class EggsController {
  constructor(private readonly svc: EggsService) {}

  @CheckPolicies('read', 'Eggs')
  @Get('egg-collections')
  collections(@Query('date') date?: string, @Query('inStock') inStock?: string) {
    return this.svc.collections(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, inStock);
  }

  @CheckPolicies('create', 'Eggs')
  @Post('egg-collections')
  collect(@Body(new ZodPipe(eggCollectionInput)) i: EggCollectionInput) {
    return this.svc.collect(i);
  }

  @CheckPolicies('read', 'Eggs')
  @Get('eggs/stock')
  stock() {
    return this.svc.stock();
  }

  @CheckPolicies('read', 'Eggs')
  @Get('eggs/laying')
  laying(@Query('days') days?: string) {
    return this.svc.laying(days);
  }

  @CheckPolicies('read', 'Eggs')
  @Get('egg-lots')
  eggLots(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.eggLots(window), window);
  }

  @CheckPolicies('read', 'Eggs')
  @Get('egg-lots/:id')
  eggLot(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.eggLot(id);
  }

  @CheckPolicies('create', 'Eggs')
  @Post('egg-exits')
  exit(@Body(new ZodPipe(eggExitInput)) i: EggExitInput) {
    return this.svc.exit(i);
  }
}
