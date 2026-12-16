import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { addBreedersInput, breederEventEditInput, type BreederEventEditInput, breedInput, breederExitInput, type AddBreedersInput, type BreederExitInput, type BreedInput } from '@guettgui/contracts';
import type { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { BreedingService } from '../application/breeding.service';

const breedPatch = breedInput.partial();

@Controller()
export class BreedingController {
  constructor(private readonly svc: BreedingService) {}

  // ── Races ──────────────────────────────────────────────────────────────────
  @CheckPolicies('read', 'Referential')
  @Get('breeds')
  breeds() { return this.svc.breeds(); }

  @CheckPolicies('create', 'Referential')
  @Post('breeds')
  createBreed(@Body(new ZodPipe(breedInput)) i: BreedInput) { return this.svc.createBreed(i); }

  @CheckPolicies('update', 'Referential')
  @Patch('breeds/:id')
  updateBreed(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(breedPatch)) i: z.infer<typeof breedPatch>) {
    return this.svc.updateBreed(id, i);
  }

  // ── Pool ───────────────────────────────────────────────────────────────────
  @CheckPolicies('read', 'Breeding')
  @Get('breeder-pools')
  pools() { return this.svc.pools(); }

  @CheckPolicies('read', 'Breeding')
  @Get('breeder-pools/:id')
  pool(@Param('id', ParseUUIDPipe) id: string) { return this.svc.getPool(id); }

  @CheckPolicies('update', 'Breeding')
  @Post('breeder-pools/:id/add')
  addBreeders(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(addBreedersInput)) i: AddBreedersInput) {
    return this.svc.addBreeders(id, i);
  }

  @CheckPolicies('update', 'Breeding')
  @Post('breeds/:id/breeder-pool/add')
  addBreedersByBreed(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(addBreedersInput)) i: AddBreedersInput) {
    return this.svc.addBreeders(id, i, 'breed');
  }

  @CheckPolicies('update', 'Breeding')
  @Patch('breeder-pools/:id/events/:eventId')
  editEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body(new ZodPipe(breederEventEditInput)) input: BreederEventEditInput,
  ) {
    return this.svc.editEvent(id, eventId, input);
  }

  @CheckPolicies('update', 'Breeding')
  @Post('breeder-pools/:id/exits')
  recordExit(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(breederExitInput)) i: BreederExitInput) {
    return this.svc.recordExit(id, i);
  }
}
