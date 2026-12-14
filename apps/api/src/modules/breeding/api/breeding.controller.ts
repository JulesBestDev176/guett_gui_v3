import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { animalEventInput, animalInput, assignInput, batchAnimalInput, breedInput, groupInput, type AnimalInput, type BatchAnimalInput, type BreedInput, type GroupInput } from '@guettgui/contracts';
import type { z } from 'zod';
import { CheckPolicies } from '../../../core/policies';
import { ZodPipe } from '../../../core/zod.pipe';
import { BreedingService } from '../application/breeding.service';

const breedPatch = breedInput.partial();

@Controller()
export class BreedingController {
  constructor(private readonly svc: BreedingService) {}

  // ---------------- Races (référentiel) ----------------
  @CheckPolicies('read', 'Referential')
  @Get('breeds')
  breeds() {
    return this.svc.breeds();
  }

  @CheckPolicies('create', 'Referential')
  @Post('breeds')
  createBreed(@Body(new ZodPipe(breedInput)) i: BreedInput) {
    return this.svc.createBreed(i);
  }

  @CheckPolicies('update', 'Referential')
  @Patch('breeds/:id')
  updateBreed(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(breedPatch)) i: z.infer<typeof breedPatch>) {
    return this.svc.updateBreed(id, i);
  }

  // ---------------- Groupes ----------------
  @CheckPolicies('read', 'Breeding')
  @Get('groups')
  groups() {
    return this.svc.groups();
  }

  @CheckPolicies('read', 'Breeding')
  @Get('groups/:id')
  group(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.group(id);
  }

  @CheckPolicies('create', 'Breeding')
  @Post('groups')
  createGroup(@Body(new ZodPipe(groupInput)) i: GroupInput) {
    return this.svc.createGroup(i);
  }

  @CheckPolicies('update', 'Breeding')
  @Post('groups/:id/assign')
  assign(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(assignInput)) i: z.infer<typeof assignInput>) {
    return this.svc.assign(id, i);
  }

  @CheckPolicies('update', 'Breeding')
  @Post('groups/:id/remove/:animalId')
  remove(@Param('id', ParseUUIDPipe) id: string, @Param('animalId', ParseUUIDPipe) animalId: string) {
    return this.svc.removeMember(id, animalId);
  }

  // ---------------- Animaux ----------------
  @CheckPolicies('read', 'Breeding')
  @Get('animals')
  animals(@Query('status') status?: string) {
    return this.svc.animals(status);
  }

  @CheckPolicies('read', 'Breeding')
  @Get('animals/:id')
  animal(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.animal(id);
  }

  @CheckPolicies('create', 'Breeding')
  @Post('animals')
  createAnimal(@Body(new ZodPipe(animalInput)) i: AnimalInput) {
    return this.svc.createAnimal(i);
  }

  @CheckPolicies('create', 'Breeding')
  @Post('animals/batch')
  createAnimals(@Body(new ZodPipe(batchAnimalInput)) i: BatchAnimalInput) {
    return this.svc.createAnimals(i);
  }

  @CheckPolicies('update', 'Breeding')
  @Post('animals/:id/events')
  animalEvent(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(animalEventInput)) i: z.infer<typeof animalEventInput>) {
    return this.svc.animalEvent(id, i);
  }
}
