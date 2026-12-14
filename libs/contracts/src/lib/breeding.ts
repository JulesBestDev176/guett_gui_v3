import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, shortText, type WithMeta } from './common';

export interface BreedParams {
  candlingDay: number;
  hatchStartDay: number;
  restHours: number;
  closeDay: number;
  turningStopDay: number;
  maturityDays: number;
}

export interface Breed extends WithMeta {
  id: string;
  name: string;
  shortCode: string;
  params: BreedParams;
  notes: string | null;
  active: boolean;
}

export const breedInput = z.object({
  name: shortText,
  shortCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/, '2 à 5 lettres ou chiffres').optional(),
  params: z.object({
    candlingDay: posInt.max(30),
    hatchStartDay: posInt.max(40),
    restHours: nonNegInt.max(72),
    closeDay: posInt.max(45),
    turningStopDay: posInt.max(40),
    maturityDays: posInt.max(400),
  }),
  notes: note,
}).strict();
export type BreedInput = z.infer<typeof breedInput>;

export type Sex = 'MALE' | 'FEMALE';
export type AnimalStatus = 'GROWING' | 'ACTIVE_BREEDER' | 'RESTING' | 'ISOLATED' | 'SICK' | 'SOLD' | 'DEAD' | 'CULLED';
export type AnimalOrigin = 'PURCHASED' | 'BORN_ON_FARM' | 'INITIAL_IMPORT';

export interface Animal extends WithMeta {
  id: string;
  tag: string;
  sex: Sex;
  breedId: string;
  status: AnimalStatus;
  origin: AnimalOrigin;
  generation: number;
  hatchedOn: string | null;
  acquiredOn: string | null;
  groupId: string | null;
  supplierName: string | null;
  probableSires: string[];
  notes: string | null;
}

export const animalInput = z.object({
  tag: z.string().trim().max(20).optional(),
  sex: z.enum(['MALE', 'FEMALE']),
  breedId: z.string().uuid(),
  origin: z.enum(['PURCHASED', 'BORN_ON_FARM', 'INITIAL_IMPORT']),
  hatchedOn: localDate.optional(),
  acquiredOn: localDate.optional(),
  supplierName: z.string().trim().max(120).optional(),
  priceMinor: nonNegInt.optional(),
  groupId: z.string().uuid().optional(),
  notes: note,
}).strict();
export type AnimalInput = z.infer<typeof animalInput>;

/** Ajout en lot : N femelles + M mâles créés d'un coup (numéros auto-générés). */
export const batchAnimalInput = z.object({
  females: nonNegInt.max(9999),
  males: nonNegInt.max(9999),
  breedId: z.string().uuid(),
  origin: z.enum(['PURCHASED', 'BORN_ON_FARM', 'INITIAL_IMPORT']),
  hatchedOn: localDate.optional(),
  acquiredOn: localDate.optional(),
  supplierName: z.string().trim().max(120).optional(),
  groupId: z.string().uuid().optional(),
}).strict().refine((d) => d.females + d.males > 0, { message: 'Au moins un animal' });
export type BatchAnimalInput = z.infer<typeof batchAnimalInput>;

export const animalEventInput = z.object({
  type: z.enum(['DEATH', 'SOLD', 'CULLED', 'ISOLATED', 'RESTING', 'ACTIVE_BREEDER']),
  date: localDate,
  reason: note,
}).strict();

export interface BreedingGroup extends WithMeta {
  id: string;
  code: string;
  name: string;
  breedId: string;
  status: 'PREPARING' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
  males: number;
  females: number;
  femalesPerMale: number | null;
  noMale: boolean;
  members: Array<{ animalId: string; tag: string; sex: Sex; since: string }>;
}

export const groupInput = z.object({
  code: z.string().trim().min(1).max(10).optional(),
  name: shortText,
  breedId: z.string().uuid(),
}).strict();
export type GroupInput = z.infer<typeof groupInput>;

export const assignInput = z.object({
  animalId: z.string().uuid(),
  from: localDate,
  confirmInbreeding: z.boolean().optional(),
}).strict();
