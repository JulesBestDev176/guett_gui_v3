import { pageResult, pageWindow } from '../../../core/pagination';
import { Query, Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { episodeInput, localDate, treatmentInput, vaccinationDoneInput } from '@guettgui/contracts';
import { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { HealthService, type CloseEpisodeInput, type EpisodeInput, type TreatmentInput, type VaccinationDoneInput } from '../application/health.service';

/** Corps de la clôture (pas de schéma partagé dans libs/contracts ; forme du mode démo). */
const closeEpisodeInput = z.object({ date: localDate.optional(), diagnosis: z.string().trim().max(200).optional() }).strict();

@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @CheckPolicies('read', 'Health')
  @Get('health/episodes')
  list(@Query('state') state?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.health.listEpisodes(window, state), window);
  }

  @CheckPolicies('read', 'Health')
  @Get('health/episodes/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.health.getEpisode(id);
  }

  @CheckPolicies('create', 'Health')
  @Post('health/episodes')
  create(@Body(new ZodPipe(episodeInput)) input: EpisodeInput) {
    return this.health.createEpisode(input);
  }

  @CheckPolicies('update', 'Health')
  @Post('health/episodes/:id/treatments')
  treat(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(treatmentInput)) input: TreatmentInput) {
    return this.health.addTreatment(id, input);
  }

  @CheckPolicies('update', 'Health')
  @Post('health/episodes/:id/close')
  close(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(closeEpisodeInput)) input: CloseEpisodeInput) {
    return this.health.closeEpisode(id, input);
  }

  @CheckPolicies('read', 'Health')
  @Get('vaccinations')
  vaccinations(@Query('state') state?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.health.listVaccinations(window, state), window);
  }

  @CheckPolicies('update', 'Health')
  @Post('vaccinations/:id/done')
  done(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(vaccinationDoneInput)) input: VaccinationDoneInput) {
    return this.health.vaccinationDone(id, input);
  }
}
