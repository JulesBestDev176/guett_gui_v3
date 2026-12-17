import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  adjustLotInput, closeLotInput, deathInput, housingInput, moveLotInput, promoteInput, splitLotInput, transferInput, updateHousingInput, weighingInput, type CloseLotInput, type DeathInput, type TransferInput, type UpdateHousingInput,
} from '@guettgui/contracts';
import type { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { FlockService } from '../application/flock.service';

@Controller()
export class FlockController {
  constructor(private readonly svc: FlockService) {}

  // ---------------- Bâtiments (référentiel) ----------------
  @CheckPolicies('read', 'Referential')
  @Get('housings')
  housings() {
    return this.svc.housings();
  }

  @CheckPolicies('create', 'Referential')
  @Post('housings')
  createHousing(@Body(new ZodPipe(housingInput)) i: z.infer<typeof housingInput>) {
    return this.svc.createHousing(i);
  }

  @CheckPolicies('update', 'Referential')
  @Patch('housings/:id')
  updateHousing(@Param('id') id: string, @Body(new ZodPipe(updateHousingInput)) i: UpdateHousingInput) {
    return this.svc.updateHousing(id, i);
  }

  @CheckPolicies('manage', 'Referential')
  @Delete('housings/:id')
  @HttpCode(204)
  deleteHousing(@Param('id') id: string) {
    return this.svc.deleteHousing(id);
  }

  // ---------------- Sortie des poussins ----------------
  @CheckPolicies('create', 'Flock')
  @Post('transfers')
  transfer(@Body(new ZodPipe(transferInput)) i: TransferInput) {
    return this.svc.transfer(i);
  }

  @CheckPolicies('read', 'Flock')
  @Get('historical-hatches')
  historicalHatches(@Query('breedId') breedId?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.historicalHatches(window, breedId), window);
  }

  // ---------------- Lots d'élevage ----------------
  @CheckPolicies('read', 'Flock')
  @Get('rearing-lots')
  lots(@Query('closed') closed?: string, @Query('breedId') breedId?: string,
    @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.lots(closed, window, breedId), window);
  }

  @CheckPolicies('read', 'Flock')
  @Get('rearing-lots/summary')
  lotSummary(@Query('breedId') breedId?: string) {
    return this.svc.lotSummary(breedId);
  }

  @CheckPolicies('read', 'Flock')
  @Get('rearing-lots/:id')
  lot(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.lot(id);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/close')
  closeLot(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(closeLotInput)) i: CloseLotInput) {
    return this.svc.closeLot(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/deaths')
  death(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(deathInput)) i: DeathInput) {
    return this.svc.death(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/move')
  move(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(moveLotInput)) i: z.infer<typeof moveLotInput>) {
    return this.svc.move(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/adjust')
  adjust(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(adjustLotInput)) i: z.infer<typeof adjustLotInput>) {
    return this.svc.adjust(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/split')
  split(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(splitLotInput)) i: z.infer<typeof splitLotInput>) {
    return this.svc.split(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/promote')
  promote(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(promoteInput)) i: z.infer<typeof promoteInput>) {
    return this.svc.promote(id, i);
  }

  @CheckPolicies('update', 'Flock')
  @Post('rearing-lots/:id/weighings')
  weighing(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(weighingInput)) i: z.infer<typeof weighingInput>) {
    return this.svc.weighing(id, i);
  }
}
