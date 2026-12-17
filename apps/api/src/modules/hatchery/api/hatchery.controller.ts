import { pageResult, pageWindow } from '../../../core/pagination';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  candlingInput, closeBatchInput, note, hatchInput, incubatorInput, loadBatchInput, removalInput, turningInput,
  type CandlingInput, type CloseBatchInput, type HatchInput, type IncubatorInput, type LoadBatchInput, type RemovalInput, type TurningInput,
} from '@guettgui/contracts';
import { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { HatcheryService } from '../application/hatchery.service';

const incubatorPatch = incubatorInput.partial();
/** `reason` : motif administrateur pour passer en maintenance une couveuse qui contient des œufs (R-I-9). */
const statusInput = z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'OUT_OF_SERVICE']), reason: note }).strict();

@Controller()
export class HatcheryController {
  constructor(private readonly svc: HatcheryService) {}

  // ---------------- Couveuses ----------------
  @CheckPolicies('read', 'Hatchery')
  @Get('incubators')
  incubators() {
    return this.svc.incubators();
  }

  @CheckPolicies('read', 'Hatchery')
  @Get('incubators/:id')
  incubator(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.incubator(id);
  }

  @CheckPolicies('create', 'Referential')
  @Post('incubators')
  create(@Body(new ZodPipe(incubatorInput)) i: IncubatorInput) {
    return this.svc.createIncubator(i);
  }

  @CheckPolicies('update', 'Referential')
  @Patch('incubators/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() raw: unknown) {
    const i = new ZodPipe(incubatorPatch).transform(raw);
    return this.svc.updateIncubator(id, i, raw && typeof raw === 'object' ? Object.keys(raw) : []);
  }

  @CheckPolicies('update', 'Referential')
  @Post('incubators/:id/status')
  status(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(statusInput)) i: z.infer<typeof statusInput>) {
    return this.svc.setStatus(id, i.status, i.reason);
  }

  @CheckPolicies('update', 'Hatchery')
  @Post('incubators/:id/turnings')
  turning(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(turningInput)) i: TurningInput) {
    return this.svc.turning(id, i);
  }

  @CheckPolicies('read', 'Hatchery')
  @Get('incubators/:id/load-proposal')
  proposal(@Param('id', ParseUUIDPipe) id: string, @Query('breedId') breedId?: string) {
    return this.svc.loadProposal(id, breedId && z.string().uuid().safeParse(breedId).success ? breedId : undefined);
  }

  @CheckPolicies('create', 'Hatchery')
  @Post('incubators/:id/batches')
  load(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(loadBatchInput)) i: LoadBatchInput) {
    return this.svc.load(id, i);
  }

  // ---------------- Chargements ----------------
  @CheckPolicies('read', 'Hatchery')
  @Get('batches')
  batches(@Query('open') open?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.batches(open, window), window);
  }

  @CheckPolicies('read', 'Hatchery')
  @Get('batches/:id')
  batch(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.batch(id);
  }

  @CheckPolicies('create', 'Hatchery')
  @Post('batches/:id/candlings')
  candling(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(candlingInput)) i: CandlingInput) {
    return this.svc.candling(id, i);
  }

  @CheckPolicies('create', 'Hatchery')
  @Post('batches/:id/removals')
  removal(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(removalInput)) i: RemovalInput) {
    return this.svc.removal(id, i);
  }

  @CheckPolicies('create', 'Hatchery')
  @Post('batches/:id/hatches')
  hatch(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(hatchInput)) i: HatchInput) {
    return this.svc.hatch(id, i);
  }

  @CheckPolicies('update', 'Hatchery')
  @Post('batches/:id/close')
  close(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(closeBatchInput)) i: CloseBatchInput) {
    return this.svc.close(id, i);
  }
}
