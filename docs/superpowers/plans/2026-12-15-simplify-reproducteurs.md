# Simplification Reproducteurs — Pool par race Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le modèle individus nommés (Animal / BreedingGroup / BreederAssignment) par un pool de reproductrices par race géré comme un compteur ♂/♀ avec événements, identique au principe du RearingLot.

**Architecture:** Un `BreederPool` par race par élevage (unicité `farmId+breedId`). Les entrées/sorties sont enregistrées en `BreederPoolEvent` (PURCHASE | BORN | DEATH | SALE | CULLED) avec sexe, quantité et sous-groupe optionnel (label texte libre). L'élevage n'identifie pas les animaux individuellement. La collecte d'œufs référence le pool. La santé peut cibler un lot ou un pool.

**Tech Stack:** NestJS + Prisma (PostgreSQL), Angular 19 (signals), Zod, TanStack Query, Tailwind

**Spec:** Ce fichier fait office de spec (issue de la session de brainstorming du 2026-12-15).

## Global Constraints

- Pas de suppression physique de données métier (R-T-3) — sauf si aucun événement n'existe encore
- Toute ressource renvoie `meta` (auteurs, version)
- Toute route API porte `@CheckPolicies` ou `@Public`
- Tout `POST` porte un `Idempotency-Key`
- Toute requête métier filtre par `farmId` (Context.farmId())
- Montants en entiers (plus petite unité). Dates locales Africa/Dakar par défaut
- Quantités : décrémentation par écriture conditionnelle (jamais lire-puis-écrire)
- Pas de taux à 0 % faute de données : toujours `null` + raison
- Base vierge (pas de migration de données)

---

## Fichiers touchés

| Fichier | Action |
|---------|--------|
| `apps/api/prisma/schema.prisma` | Modifier : supprimer Animal/BreedingGroup/BreederAssignment/AnimalEvent, ajouter BreederPool/BreederPoolEvent, modifier EggCollection.groupId→poolId, HealthEpisode.targetKind |
| `apps/api/prisma/migrations/…_simplify_breeders/` | Créer : migration SQL |
| `libs/contracts/src/lib/breeding.ts` | Réécrire : types pool + inputs |
| `libs/contracts/src/lib/flock.ts` | Modifier : promoteInput sans sex/groupId, avec males/females |
| `libs/contracts/src/lib/common.ts` | Modifier : retirer GROUP_HAS_HISTORY si plus utile, ajouter POOL_HAS_EVENTS si nécessaire |
| `apps/api/src/modules/breeding/application/breeding.service.ts` | Réécrire |
| `apps/api/src/modules/breeding/application/breeding.view.ts` | Réécrire |
| `apps/api/src/modules/breeding/application/breeding.ports.ts` | Modifier : retirer SireSourcesFn liée aux groupes |
| `apps/api/src/modules/breeding/api/breeding.controller.ts` | Réécrire |
| `apps/api/src/modules/breeding/facade.ts` | Réécrire : exposer pool au lieu de groupes/animaux |
| `apps/api/src/modules/eggs/application/eggs.service.ts` | Modifier : groupId→poolId, activeMales via pool |
| `apps/api/src/modules/health/target-labels.ts` | Modifier : retirer animals/groups, ajouter pools |
| `apps/api/src/modules/health/application/health.service.ts` | Modifier : targetKind BREEDER_POOL |
| `apps/api/src/modules/health/application/health.view.ts` | Modifier : libellé pool |
| `apps/api/src/modules/flock/application/flock.service.ts` | Modifier : promote appelle pool |
| `apps/api/src/modules/flock/api/flock.controller.ts` | Modifier : nouveau promoteInput |
| `apps/web/src/app/core/mock/db.ts` | Modifier : remplacer DbGroup/DbAnimal/DbAssignment par DbBreederPool/DbBreederPoolEvent, DbCollection.groupId→poolId |
| `apps/web/src/app/core/mock/views.ts` | Modifier : view pool, retirer group/animal views |
| `apps/web/src/app/core/mock/seed.ts` | Modifier : seed avec pools |
| `apps/web/src/app/core/mock/routes-ops.ts` | Modifier : réécrire section reproducteurs, maj promote + eggs + health |
| `apps/web/src/app/features/breeding/pages/breeders.ts` | Réécrire : liste des pools |
| `apps/web/src/app/features/breeding/pages/group.ts` | Supprimer → remplacer par `pool.ts` |
| `apps/web/src/app/features/breeding/pages/pool.ts` | Créer : détail pool |
| `apps/web/src/app/features/breeding/pages/animal.ts` | Supprimer |
| `apps/web/src/app/features/breeding/pages/animal-new.ts` | Supprimer |
| `apps/web/src/app/features/flock/pages/lot.ts` (ou équivalent) | Modifier : UI promote simplifiée |
| `apps/web/src/app/features/eggs/` (pages ponte) | Modifier : poolId au lieu de groupId |
| `apps/web/src/app/features/health/` (pages santé) | Modifier : ajouter BREEDER_POOL comme cible |

---

## Task 1 — Prisma : nouveau schéma

**Fichiers :**
- Modifier : `apps/api/prisma/schema.prisma`
- Créer : `apps/api/prisma/migrations/<timestamp>_simplify_breeders/migration.sql`
- Modifier : `apps/api/prisma/migrations/migration_lock.toml`

**Interfaces :**
- Produit : types Prisma générés — `BreederPool`, `BreederPoolEvent`, `BreederPoolStatus`, `BreederPoolEventType`

- [ ] **Étape 1 : Modifier schema.prisma**

Dans `schema.prisma`, effectuer les changements suivants :

**A. Supprimer les modèles :** `Animal`, `BreederAssignment`, `AnimalEvent`, `BreedingGroup`

**B. Supprimer les enums :** `AnimalStatus`, `AnimalOrigin`, `GroupStatus` (garder `Sex` — réutilisé par `BreederPoolEvent`)

**C. Ajouter les enums :**
```prisma
enum BreederPoolStatus {
  ACTIVE
  CLOSED
}

enum BreederPoolEventType {
  PURCHASE
  BORN
  DEATH
  SALE
  CULLED
}
```

**D. Ajouter les modèles :**
```prisma
model BreederPool {
  id          String            @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  farmId      String            @db.Uuid
  breedId     String            @db.Uuid
  maleCount   Int               @default(0)
  femaleCount Int               @default(0)
  status      BreederPoolStatus @default(ACTIVE)
  events      BreederPoolEvent[]
  collections EggCollection[]
  createdAt   DateTime          @default(now()) @db.Timestamptz(6)
  updatedAt   DateTime          @updatedAt @db.Timestamptz(6)
  createdBy   String            @db.Uuid
  updatedBy   String            @db.Uuid
  version     Int               @default(0)

  @@unique([farmId, breedId])
  @@map("breeder_pools")
}

model BreederPoolEvent {
  id        String               @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  farmId    String               @db.Uuid
  poolId    String               @db.Uuid
  pool      BreederPool          @relation(fields: [poolId], references: [id])
  date      DateTime             @db.Date
  type      BreederPoolEventType
  sex       Sex
  quantity  Int
  subGroup  String?              @db.VarChar(80)
  reason    String?              @db.VarChar(500)
  lotId     String?              @db.Uuid
  createdAt DateTime             @default(now()) @db.Timestamptz(6)
  updatedAt DateTime             @updatedAt @db.Timestamptz(6)
  createdBy String               @db.Uuid
  updatedBy String               @db.Uuid
  version   Int                  @default(0)

  @@map("breeder_pool_events")
}
```

**E. Modifier `EggCollection` :** remplacer `groupId String @db.Uuid` par `poolId String @db.Uuid`, et mettre à jour la relation `group BreedingGroup` → `pool BreederPool`.

**F. Modifier `HealthEpisode` :** remplacer l'enum de `targetKind` : `LOT | ANIMAL | GROUP` → `LOT | BREEDER_POOL`. Si c'est un enum Prisma séparé, le mettre à jour ; sinon c'est un String dans le schéma — le laisser String (validation côté service).

- [ ] **Étape 2 : Générer la migration**

```bash
npx prisma migrate dev --name simplify_breeders --create-only
```

Vérifier le fichier SQL généré : il doit créer `breeder_pools` et `breeder_pool_events`, modifier `egg_collections` (rename `group_id` → `pool_id`), modifier `health_episodes` (targetKind). Ajuster manuellement si Prisma génère des suppressions non voulues.

- [ ] **Étape 3 : Générer le client Prisma**

```bash
npx prisma generate
```

- [ ] **Étape 4 : Vérifier la compilation Prisma**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit 2>&1 | head -30
```

Attendu : erreurs uniquement sur les fichiers qui référencent encore les anciens types (normal à ce stade).

- [ ] **Étape 5 : Commit**

```bash
git add apps/api/prisma/
git commit -m "feat(schema): pool de reproductrices par race, retire animaux individuels"
```

---

## Task 2 — Contracts : types pool

**Fichiers :**
- Modifier : `libs/contracts/src/lib/breeding.ts`
- Modifier : `libs/contracts/src/lib/flock.ts`

**Interfaces :**
- Produit : `BreederPool`, `BreederPoolEvent`, `BreederPoolEventDto`, `addBreedersInput`, `breederExitInput`, `AddBreedersInput`, `BreederExitInput`
- Produit : `promoteInput` mis à jour (males + females, sans sex ni groupId)

- [ ] **Étape 1 : Réécrire `libs/contracts/src/lib/breeding.ts`**

Contenu complet du fichier :

```typescript
import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, shortText, type ActorRef, type WithMeta } from './common';

// ── Races ─────────────────────────────────────────────────────────────────────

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

// ── Pool de reproductrices ────────────────────────────────────────────────────

export type BreederPoolEventType = 'PURCHASE' | 'BORN' | 'DEATH' | 'SALE' | 'CULLED';
export type BreederSex = 'MALE' | 'FEMALE' | 'MIXED';

export interface BreederPoolEventDto {
  id: string;
  date: string;
  type: BreederPoolEventType;
  sex: BreederSex;
  quantity: number;
  subGroup: string | null;
  reason: string | null;
  by: ActorRef;
  at: string;
}

export interface BreederPool extends WithMeta {
  id: string;
  breedId: string;
  males: number;
  females: number;
  total: number;
  femalesPerMale: number | null;
  noMale: boolean;
  status: 'ACTIVE' | 'CLOSED';
  events: BreederPoolEventDto[];
}

/** Ajouter des reproducteurs au pool (achat ou nés ici depuis un lot). */
export const addBreedersInput = z.object({
  date: localDate,
  type: z.enum(['PURCHASE', 'BORN']),
  males: nonNegInt.max(9999),
  females: nonNegInt.max(9999),
  subGroup: z.string().trim().max(80).optional(),
  reason: note,
}).strict().refine((d) => d.males + d.females > 0, { message: 'Au moins un animal' });
export type AddBreedersInput = z.infer<typeof addBreedersInput>;

/** Enregistrer une sortie (décès, vente, réforme). */
export const breederExitInput = z.object({
  date: localDate,
  type: z.enum(['DEATH', 'SALE', 'CULLED']),
  sex: z.enum(['MALE', 'FEMALE', 'MIXED']),
  quantity: posInt,
  subGroup: z.string().trim().max(80).optional(),
  reason: note,
}).strict();
export type BreederExitInput = z.infer<typeof breederExitInput>;
```

- [ ] **Étape 2 : Mettre à jour `promoteInput` dans `libs/contracts/src/lib/flock.ts`**

Remplacer :
```typescript
export const promoteInput = z.object({ date: localDate, count: posInt, sex: z.enum(['MALE', 'FEMALE']), groupId: z.string().uuid().optional() }).strict();
```

Par :
```typescript
export const promoteInput = z.object({
  date: localDate,
  males: nonNegInt.max(9999),
  females: nonNegInt.max(9999),
}).strict().refine((d) => d.males + d.females > 0, { message: 'Au moins un animal' });
```

Ajouter l'import `nonNegInt` si absent (il est dans `'./common'`).

- [ ] **Étape 3 : Vérifier la compilation des contrats**

```bash
npx tsc -p libs/contracts/tsconfig.lib.json --noEmit 2>&1 | head -20
```

- [ ] **Étape 4 : Commit**

```bash
git add libs/contracts/
git commit -m "feat(contracts): types BreederPool et promoteInput simplifié"
```

---

## Task 3 — API Breeding : service, view, controller, facade

**Fichiers :**
- Réécrire : `apps/api/src/modules/breeding/application/breeding.service.ts`
- Réécrire : `apps/api/src/modules/breeding/application/breeding.view.ts`
- Modifier : `apps/api/src/modules/breeding/application/breeding.ports.ts`
- Réécrire : `apps/api/src/modules/breeding/api/breeding.controller.ts`
- Réécrire : `apps/api/src/modules/breeding/facade.ts`

**Interfaces :**
- Consomme : types Prisma `BreederPool`, `BreederPoolEvent` (Task 1) + contrats (Task 2)
- Produit : `BreedingFacade.pool(breedId)`, `BreedingFacade.addToPool(db, breedId, males, females, type, date, lotId?)`, `BreedingFacade.activeMales(poolId)`, `BreedingFacade.breeds()`

- [ ] **Étape 1 : Réécrire `breeding.view.ts`**

```typescript
import { Injectable } from '@nestjs/common';
import type { Breed as BreedDto, BreederPool as PoolDto, BreedParams } from '@guettgui/contracts';
import { ratioCheck } from '@guettgui/domain';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { Breed, BreederPool, BreederPoolEvent } from '../../../generated/prisma/client';
import { readFarmSettings } from '../infrastructure/farm-settings';
import { toLocal } from '../../../core/dates';

@Injectable()
export class BreedingView {
  constructor(private readonly meta: MetaService) {}

  breed(b: Breed): BreedDto {
    return {
      id: b.id, name: b.name, shortCode: b.shortCode,
      params: { ...(b.params as unknown as BreedParams) },
      notes: b.notes, active: b.active, meta: this.meta.meta(b),
    };
  }

  async pool(db: Db, p: BreederPool, events: BreederPoolEvent[]): Promise<PoolDto> {
    const settings = await readFarmSettings(db);
    const r = ratioCheck(p.maleCount, p.femaleCount, settings.femalesPerMaleTarget);
    return {
      id: p.id, breedId: p.breedId,
      males: p.maleCount, females: p.femaleCount, total: p.maleCount + p.femaleCount,
      femalesPerMale: r.femalesPerMale, noMale: r.noMale,
      status: p.status,
      events: events.map((e) => ({
        id: e.id, date: toLocal(e.date), type: e.type, sex: e.sex,
        quantity: e.quantity, subGroup: e.subGroup, reason: e.reason,
        by: this.meta.actor(e.createdBy), at: e.createdAt.toISOString(),
      })),
      meta: this.meta.meta(p),
    };
  }
}
```

- [ ] **Étape 2 : Réécrire `breeding.service.ts`**

```typescript
import { Injectable } from '@nestjs/common';
import type { AddBreedersInput, Breed as BreedDto, BreederPool as PoolDto, BreedInput, BreederExitInput } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal } from '../../../core/dates';
import { DomainError, conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import { Prisma } from '../../../generated/prisma/client';
import { BreedingView } from './breeding.view';

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

function breedCodeBase(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3);
}

function breedCodeSuffix(code: string, base: string): number {
  if (code === base) return 1;
  const suffix = code.startsWith(base) ? code.slice(base.length) : '';
  return /^\d+$/.test(suffix) ? Number(suffix) : 0;
}

@Injectable()
export class BreedingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: BreedingView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
  ) {}

  // ── Races ──────────────────────────────────────────────────────────────────

  async breeds(): Promise<BreedDto[]> {
    await this.meta.load();
    const rows = await this.prisma.breed.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => this.view.breed(b));
  }

  async createBreed(i: BreedInput): Promise<BreedDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const shortCode = i.shortCode ?? await this.generatedBreedCode(db, farmId, i.name);
      if (await db.breed.findFirst({ where: { farmId, shortCode } })) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
      const b = await db.breed.create({
        data: { ...created(), name: i.name, shortCode, params: { ...i.params }, notes: i.notes ?? null, active: true },
      }).catch((e: unknown) => {
        if (isUniqueViolation(e)) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
        throw e;
      });
      await this.audit.log(db, { entityType: 'Breed', entityId: b.id, summary: `a créé la race ${b.name}`, route: '/parametres/races' });
      return b;
    });
    return this.view.breed(row);
  }

  private async generatedBreedCode(db: Db, farmId: string, name: string): Promise<string> {
    const base = breedCodeBase(name);
    if (!base) unprocessable('VALIDATION_FAILED', 'Le nom doit contenir au moins une lettre ou un chiffre');
    const existing = await db.breed.findMany({ where: { farmId }, select: { shortCode: true } });
    const highest = existing.reduce((max, breed) => Math.max(max, breedCodeSuffix(breed.shortCode, base)), 0);
    const key = `breed-short-code:${base}`;
    await this.seq.atLeast(db, key, highest, farmId);
    const sequence = await this.seq.next(db, key, farmId);
    return sequence === 1 ? base : `${base}${sequence}`;
  }

  async updateBreed(id: string, i: Partial<BreedInput>): Promise<BreedDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const b = (await db.breed.findFirst({ where: { id, farmId } })) ?? notFound('Race');
      if (i.shortCode && i.shortCode !== b.shortCode && (await db.breed.findFirst({ where: { farmId, shortCode: i.shortCode } }))) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
      const params = i.params ? { ...(b.params as Record<string, unknown>), ...i.params } : (b.params as Prisma.InputJsonValue);
      const updated = await db.breed.update({
        where: { id: b.id },
        data: { name: i.name ?? undefined, shortCode: i.shortCode ?? undefined, notes: i.notes ?? undefined, params: params as Prisma.InputJsonValue, ...touched() },
      });
      await this.audit.log(db, { entityType: 'Breed', entityId: b.id, summary: `a modifié la race ${updated.name}`, route: '/parametres/races', action: 'UPDATE' });
      return updated;
    });
    return this.view.breed(row);
  }

  // ── Pool de reproductrices ─────────────────────────────────────────────────

  async pools(): Promise<PoolDto[]> {
    await this.meta.load();
    const farmId = Context.farmId();
    const rows = await this.prisma.breederPool.findMany({ where: { farmId }, orderBy: { createdAt: 'asc' }, include: { events: { orderBy: { date: 'desc' } } } });
    return Promise.all(rows.map((p) => this.view.pool(this.prisma, p, p.events)));
  }

  async getPool(id: string): Promise<PoolDto> {
    await this.meta.load();
    const p = (await this.prisma.breederPool.findFirst({ where: { id, farmId: Context.farmId() }, include: { events: { orderBy: { date: 'desc' } } } })) ?? notFound('Pool');
    return this.view.pool(this.prisma, p, p.events);
  }

  /** Trouve ou crée le pool de la race (upsert). Utilisé en interne et par la façade. */
  async findOrCreatePool(db: Db, breedId: string): Promise<{ id: string; maleCount: number; femaleCount: number }> {
    const farmId = Context.farmId();
    const existing = await db.breederPool.findUnique({ where: { farmId_breedId: { farmId, breedId } } });
    if (existing) return existing;
    return db.breederPool.create({ data: { ...created(), breedId, maleCount: 0, femaleCount: 0, status: 'ACTIVE' } });
  }

  async addBreeders(id: string, i: AddBreedersInput): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const p = (await db.breederPool.findFirst({ where: { id, farmId } })) ?? notFound('Pool');
      if (p.status === 'CLOSED') conflict('VALIDATION_FAILED', 'Ce pool est clôturé');
      await db.breederPool.update({
        where: { id: p.id },
        data: { maleCount: { increment: i.males }, femaleCount: { increment: i.females }, ...touched() },
      });
      if (i.males > 0) await db.breederPoolEvent.create({ data: { ...created(), poolId: p.id, date: fromLocal(i.date), type: i.type, sex: 'MALE', quantity: i.males, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      if (i.females > 0) await db.breederPoolEvent.create({ data: { ...created(), poolId: p.id, date: fromLocal(i.date), type: i.type, sex: 'FEMALE', quantity: i.females, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      await this.audit.log(db, { entityType: 'BreederPool', entityId: p.id, summary: `a ajouté ${i.males + i.females} reproducteur(s) (${i.males}♂ ${i.females}♀)`, route: `/reproducteurs/${p.id}`, action: 'ACTION' });
      const updated = (await db.breederPool.findUniqueOrThrow({ where: { id: p.id }, include: { events: { orderBy: { date: 'desc' } } } }));
      return this.view.pool(db, updated, updated.events);
    });
  }

  async recordExit(id: string, i: BreederExitInput): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const males = i.sex === 'MALE' ? i.quantity : i.sex === 'MIXED' ? Math.ceil(i.quantity / 2) : 0;
      const females = i.sex === 'FEMALE' ? i.quantity : i.sex === 'MIXED' ? Math.floor(i.quantity / 2) : 0;
      const r = await db.breederPool.updateMany({
        where: {
          id, farmId, status: 'ACTIVE',
          ...(males > 0 ? { maleCount: { gte: males } } : {}),
          ...(females > 0 ? { femaleCount: { gte: females } } : {}),
        },
        data: {
          ...(males > 0 ? { maleCount: { decrement: males } } : {}),
          ...(females > 0 ? { femaleCount: { decrement: females } } : {}),
          ...touched(),
        },
      });
      if (r.count !== 1) {
        const p = (await db.breederPool.findFirst({ where: { id, farmId } })) ?? notFound('Pool');
        if (p.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Ce pool est clôturé');
        conflict('INSUFFICIENT_AVAILABLE', `Effectif insuffisant (${p.maleCount}♂ ${p.femaleCount}♀)`);
      }
      await db.breederPoolEvent.create({ data: { ...created(), poolId: id, date: fromLocal(i.date), type: i.type, sex: i.sex, quantity: i.quantity, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      const typeLabel = i.type === 'DEATH' ? 'décès' : i.type === 'SALE' ? 'vente' : 'réforme';
      await this.audit.log(db, { entityType: 'BreederPool', entityId: id, summary: `a noté ${i.quantity} ${typeLabel}(s)`, route: `/reproducteurs/${id}`, action: 'ACTION', reason: i.reason ?? null });
      const updated = await db.breederPool.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { date: 'desc' } } } });
      return this.view.pool(db, updated, updated.events);
    });
  }

  /** Appelée par la façade lors d'une promotion de lot → pool. Dans la transaction de l'appelant. */
  async promoteToPool(db: Db, breedId: string, males: number, females: number, date: LocalDate, lotId: string): Promise<void> {
    const p = await this.findOrCreatePool(db, breedId);
    await db.breederPool.update({
      where: { id: p.id },
      data: { maleCount: { increment: males }, femaleCount: { increment: females }, ...touched() },
    });
    if (males > 0) await db.breederPoolEvent.create({ data: { ...created(), poolId: p.id, date: fromLocal(date), type: 'BORN', sex: 'MALE', quantity: males, lotId, subGroup: null, reason: null } });
    if (females > 0) await db.breederPoolEvent.create({ data: { ...created(), poolId: p.id, date: fromLocal(date), type: 'BORN', sex: 'FEMALE', quantity: females, lotId, subGroup: null, reason: null } });
  }
}
```

- [ ] **Étape 3 : Supprimer `breeding.ports.ts`** (ou le vider — le port des pères probables n'a plus de sens sans individus nommés). Remplacer par un fichier minimal :

```typescript
// breeding.ports.ts — plus de ports nécessaires pour le moment
export class BreedingPorts {}
```

Si `BreedingPorts` est injecté dans `BreedingView`, retirer l'injection.

- [ ] **Étape 4 : Réécrire `breeding.controller.ts`**

```typescript
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { addBreedersInput, breedInput, breederExitInput, type AddBreedersInput, type BreederExitInput, type BreedInput } from '@guettgui/contracts';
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
  @Post('breeder-pools/:id/exits')
  recordExit(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(breederExitInput)) i: BreederExitInput) {
    return this.svc.recordExit(id, i);
  }
}
```

- [ ] **Étape 5 : Réécrire `facade.ts`**

```typescript
import { Injectable } from '@nestjs/common';
import type { BreedParams } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { notFound } from '../../core/errors';
import { FarmTime } from '../../core/farm-time.service';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { readFarmSettings } from './infrastructure/farm-settings';
import { BreedingService } from './application/breeding.service';

export interface BreedRef {
  id: string; name: string; shortCode: string; params: BreedParams; active: boolean;
}

@Injectable()
export class BreedingFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: BreedingService,
    private readonly meta: MetaService,
    private readonly time: FarmTime,
  ) {}

  settings(db: Db | PrismaService = this.prisma) {
    return readFarmSettings(db as Db);
  }

  async breeds(db: Db | PrismaService = this.prisma): Promise<BreedRef[]> {
    const rows = await db.breed.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => ({ id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active }));
  }

  async breed(db: Db | PrismaService, id: string): Promise<BreedRef> {
    const b = (await db.breed.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Race');
    return { id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active };
  }

  /** Nombre de mâles actifs dans le pool de la race (pour fertilité des œufs). */
  async activeMalesByBreed(breedId: string, db: Db | PrismaService = this.prisma): Promise<number> {
    const p = await db.breederPool.findUnique({ where: { farmId_breedId: { farmId: Context.farmId(), breedId } }, select: { maleCount: true, status: true } });
    return p?.status === 'ACTIVE' ? (p.maleCount ?? 0) : 0;
  }

  /** Pools actifs avec effectifs (dashboard, alertes). */
  async activePools(): Promise<Array<{ id: string; breedId: string; males: number; females: number; noMale: boolean }>> {
    await this.meta.load();
    const rows = await this.prisma.breederPool.findMany({ where: { farmId: Context.farmId(), status: 'ACTIVE' } });
    return rows.map((p) => ({ id: p.id, breedId: p.breedId, males: p.maleCount, females: p.femaleCount, noMale: p.maleCount === 0 }));
  }

  /** Transfère N♂ + M♀ d'un lot vers le pool de la race (appelé par FlockService.promote). */
  async addToPool(db: Db, breedId: string, males: number, females: number, date: LocalDate, lotId: string): Promise<void> {
    return this.service.promoteToPool(db, breedId, males, females, date, lotId);
  }

  /** Retourne l'id du pool d'une race (utile pour la collecte d'œufs). */
  async poolIdForBreed(breedId: string, db: Db | PrismaService = this.prisma): Promise<string | null> {
    const p = await db.breederPool.findUnique({ where: { farmId_breedId: { farmId: Context.farmId(), breedId } }, select: { id: true } });
    return p?.id ?? null;
  }
}
```

- [ ] **Étape 6 : Compiler le module breeding**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit 2>&1 | grep "breeding" | head -20
```

Corriger les erreurs restantes.

- [ ] **Étape 7 : Commit**

```bash
git add apps/api/src/modules/breeding/
git commit -m "feat(breeding): service pool de reproductrices par race"
```

---

## Task 4 — Flock : simplifier `promote`

**Fichiers :**
- Modifier : `apps/api/src/modules/flock/application/flock.service.ts`
- Modifier : `apps/api/src/modules/flock/api/flock.controller.ts`

**Interfaces :**
- Consomme : `BreedingFacade.addToPool(db, breedId, males, females, date, lotId)` (Task 3)
- Consomme : `promoteInput` mis à jour (Task 2) — `{ date, males, females }`

- [ ] **Étape 1 : Mettre à jour `flock.service.ts` — méthode `promote`**

Remplacer la méthode existante :
```typescript
async promote(id: string, i: { date: string; count: number; sex: 'MALE' | 'FEMALE'; groupId?: string }): Promise<LotDto> {
```

Par :
```typescript
async promote(id: string, i: { date: string; males: number; females: number }): Promise<LotDto> {
  await this.meta.load();
  return this.prisma.tx(async (db) => {
    const l = await this.activeLot(db, id);
    const total = i.males + i.females;
    if (total > l.currentCount) conflict('INSUFFICIENT_AVAILABLE', `Le lot n'a que ${l.currentCount} sujets`);
    await this.decrement(db, l.id, total, i.date, 'PROMOTION', `${i.males}♂ ${i.females}♀`);
    await this.breeding.addToPool(db, l.breedId, i.males, i.females, i.date as LocalDate, l.id);
    await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a promu ${total} sujets de ${l.code} vers les reproducteurs (${i.males}♂ ${i.females}♀)`, route: `/lots/${l.id}`, action: 'ACTION' });
    return this.lotDto(db, l.id);
  });
}
```

- [ ] **Étape 2 : Mettre à jour `flock.controller.ts` — endpoint promote**

Remplacer :
```typescript
@Post('rearing-lots/:id/promote')
promote(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(promoteInput)) i: z.infer<typeof promoteInput>) {
  return this.svc.promote(id, i);
}
```

Garder l'appel identique — le type de `i` change automatiquement via le contrat mis à jour.

Retirer `type z from 'zod'` si plus utilisé ailleurs dans ce fichier.

- [ ] **Étape 3 : Compiler**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit 2>&1 | grep "flock" | head -20
```

- [ ] **Étape 4 : Commit**

```bash
git add apps/api/src/modules/flock/
git commit -m "feat(flock): promotion lot→pool reproductrices (mâles+femelles)"
```

---

## Task 5 — Eggs : groupId → poolId

**Fichiers :**
- Modifier : `apps/api/src/modules/eggs/application/eggs.service.ts`
- Modifier : `apps/api/src/modules/eggs/application/eggs.view.ts`
- Modifier : `apps/api/src/modules/eggs/facade.ts`
- Modifier : `libs/contracts/src/lib/eggs.ts` (si `eggCollectionInput` référence `groupId`)

**Interfaces :**
- Consomme : `BreedingFacade.poolIdForBreed()`, `BreedingFacade.activeMalesByBreed()` (Task 3)

- [ ] **Étape 1 : Mettre à jour le contrat `eggCollectionInput`**

Dans `libs/contracts/src/lib/eggs.ts`, remplacer `groupId: z.string().uuid()` par `poolId: z.string().uuid()` dans `eggCollectionInput`.

Mettre à jour l'interface `EggCollection` : remplacer `groupId: string` par `poolId: string`.

- [ ] **Étape 2 : Mettre à jour `eggs.service.ts`**

Remplacer toutes les références `groupId` / `g.id` / `this.breeding.group(db, i.groupId)` par `poolId` / `p.id` / pool lookup :

Méthode `collectEggs` : remplacer la recherche par groupe par :
```typescript
const p = (await db.breederPool.findFirst({ where: { id: i.poolId, farmId } })) ?? notFound('Pool');
// fertilité = pool actif avec mâles
const males = p.status === 'ACTIVE' ? p.maleCount : 0;
// ...existing = par poolId + date
const existing = await db.eggCollection.findFirst({ where: { farmId, poolId: p.id, collectedOn: fromLocal(i.date) } });
// breed = via pool
const breed = await this.breeding.breed(db, p.breedId);
```

Remplacer `fertilityOf(males)` en passant `males` = `p.maleCount`.

Remplacer `groupId: g.id` → `poolId: p.id` dans le `create`.

- [ ] **Étape 3 : Mettre à jour `eggs.view.ts`**

Remplacer `groupId` par `poolId` dans la projection du DTO `EggCollection`.

- [ ] **Étape 4 : Compiler**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit 2>&1 | grep "eggs\|egg" | head -20
```

- [ ] **Étape 5 : Commit**

```bash
git add apps/api/src/modules/eggs/ libs/contracts/src/lib/eggs.ts
git commit -m "feat(eggs): collecte d'œufs référence le pool reproducteur"
```

---

## Task 6 — Health : cible BREEDER_POOL

**Fichiers :**
- Modifier : `apps/api/src/modules/health/target-labels.ts`
- Modifier : `apps/api/src/modules/health/application/health.service.ts`
- Modifier : `apps/api/src/modules/health/application/health.view.ts`
- Modifier : `apps/api/src/modules/breeding/facade.ts` — implémenter `TargetLabels.pools()`

- [ ] **Étape 1 : Mettre à jour `target-labels.ts`**

Remplacer les méthodes `animals` et `groups` par `pools` :

```typescript
export interface TargetLabels {
  lots(ids: string[]): Promise<Map<string, { code: string; current: number; active: boolean }>>;
  pools(ids: string[]): Promise<Map<string, { breedName: string; males: number; females: number }>>;
  lotDeaths(windows: Array<{ lotId: string; from: LocalDate; to: LocalDate | null }>): Promise<number[]>;
  recordLotVaccination?(db: Db, e: { lotId: string; date: LocalDate; vaccine: string }): Promise<void>;
}
```

- [ ] **Étape 2 : Mettre à jour `health.service.ts`**

Mettre à jour `targetKind` : partout où `'GROUP'` ou `'ANIMAL'` apparaît, remplacer par `'BREEDER_POOL'`.

Dans `createEpisode` : accepter `target.kind === 'BREEDER_POOL'` en plus de `'LOT'`.

- [ ] **Étape 3 : Mettre à jour `health.view.ts`**

Dans la méthode qui construit le libellé de la cible :
```typescript
// Avant:
if (episode.targetKind === 'GROUP') label = groups.get(episode.targetRef)?.name ?? NO_LABEL;
if (episode.targetKind === 'ANIMAL') label = animals.get(episode.targetRef)?.tag ?? NO_LABEL;
// Après:
if (episode.targetKind === 'BREEDER_POOL') {
  const p = pools.get(episode.targetRef);
  label = p ? `Reproducteurs ${p.breedName} (${p.males}♂ ${p.females}♀)` : NO_LABEL;
}
```

- [ ] **Étape 4 : Implémenter `TargetLabels.pools` dans `BreedingFacade`**

Ajouter dans `facade.ts` :
```typescript
async pools(ids: string[]): Promise<Map<string, { breedName: string; males: number; females: number }>> {
  if (ids.length === 0) return new Map();
  const farmId = Context.farmId();
  const rows = await this.prisma.breederPool.findMany({ where: { farmId, id: { in: ids } }, include: { breed: { select: { name: true } } } });
  return new Map(rows.map((p) => [p.id, { breedName: (p as unknown as { breed: { name: string } }).breed.name, males: p.maleCount, females: p.femaleCount }]));
}
```

Enregistrer `BreedingFacade` comme `TARGET_LABELS` provider dans `breeding.module.ts`.

- [ ] **Étape 5 : Mettre à jour le contrat `episodeInput`**

Dans `libs/contracts/src/lib/health.ts` (ou fichier équivalent), mettre à jour le type de `target.kind` : `'LOT' | 'INCUBATOR' | 'GROUP' | 'ANIMAL'` → `'LOT' | 'INCUBATOR' | 'BREEDER_POOL'`.

- [ ] **Étape 6 : Compiler**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit 2>&1 | grep "health" | head -20
```

- [ ] **Étape 7 : Commit**

```bash
git add apps/api/src/modules/health/ apps/api/src/modules/breeding/facade.ts libs/contracts/
git commit -m "feat(health): épisodes ciblables sur le pool reproducteur"
```

---

## Task 7 — Mock : types DB + views + seed

**Fichiers :**
- Modifier : `apps/web/src/app/core/mock/db.ts`
- Modifier : `apps/web/src/app/core/mock/views.ts`
- Modifier : `apps/web/src/app/core/mock/seed.ts`

- [ ] **Étape 1 : Mettre à jour `db.ts`**

Supprimer : `DbGroup`, `DbAnimal`, `DbAssignment`.

Ajouter :
```typescript
export interface DbBreederPool extends Row {
  breedId: string;
  maleCount: number;
  femaleCount: number;
  status: 'ACTIVE' | 'CLOSED';
}

export interface DbBreederPoolEvent extends Row {
  poolId: string;
  date: string;
  type: 'PURCHASE' | 'BORN' | 'DEATH' | 'SALE' | 'CULLED';
  sex: 'MALE' | 'FEMALE' | 'MIXED';
  quantity: number;
  subGroup: string | null;
  reason: string | null;
  lotId: string | null;
}
```

Modifier `DbCollection` : `groupId: string` → `poolId: string`.

Modifier `DbEpisode` : `targetKind: 'LOT' | 'ANIMAL' | 'GROUP'` → `targetKind: 'LOT' | 'INCUBATOR' | 'BREEDER_POOL'`.

Mettre à jour l'interface `Db` :
```typescript
// Supprimer:
groups: DbGroup[];
animals: DbAnimal[];
assignments: DbAssignment[];
// Ajouter:
breederPools: DbBreederPool[];
breederPoolEvents: DbBreederPoolEvent[];
```

- [ ] **Étape 2 : Mettre à jour `views.ts`**

Supprimer les fonctions `group()`, `animal()`, `groupMembers()`, `activeMales()` et toutes dépendances.

Ajouter :
```typescript
breederPool(p: DbBreederPool): BreederPool {
  const events = this.db.breederPoolEvents
    .filter((e) => e.poolId === p.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const s = this.settings();
  const r = ratioCheck(p.maleCount, p.femaleCount, s.femalesPerMaleTarget);
  return {
    id: p.id, breedId: p.breedId,
    males: p.maleCount, females: p.femaleCount, total: p.maleCount + p.femaleCount,
    femalesPerMale: r.femalesPerMale, noMale: r.noMale,
    status: p.status,
    events: events.map((e) => ({
      id: e.id, date: e.date, type: e.type, sex: e.sex,
      quantity: e.quantity, subGroup: e.subGroup, reason: e.reason,
      by: this.actor(e.createdBy), at: e.updatedAt,
    })),
    meta: this.meta(p),
  };
}
```

Corriger la vue `eggCollection` : remplacer `groupId` par `poolId`.

Mettre à jour la vue `healthEpisode` : libellé `BREEDER_POOL` → chercher dans `this.db.breederPools`.

- [ ] **Étape 3 : Mettre à jour `seed.ts`**

Supprimer les seeds de `groups`, `animals`, `assignments`.

Ajouter un seed `breederPools` pour la race par défaut :
```typescript
breederPools: [{
  id: 'pool-1', ...stamp('admin', NOW), version: 0,
  breedId: BREED_ID,
  maleCount: 3, femaleCount: 15, status: 'ACTIVE',
}],
breederPoolEvents: [
  { id: 'bpe-1', ...stamp('admin', NOW), version: 0, poolId: 'pool-1', date: '2026-11-01', type: 'PURCHASE', sex: 'MALE', quantity: 3, subGroup: null, reason: null, lotId: null },
  { id: 'bpe-2', ...stamp('admin', NOW), version: 0, poolId: 'pool-1', date: '2026-11-01', type: 'PURCHASE', sex: 'FEMALE', quantity: 15, subGroup: null, reason: null, lotId: null },
],
```

Mettre à jour les seeds de `collections` : remplacer `groupId: 'group-1'` par `poolId: 'pool-1'`.

- [ ] **Étape 4 : Compiler le web**

```bash
npx tsc -p apps/web/tsconfig.app.json --noEmit 2>&1 | head -30
```

- [ ] **Étape 5 : Commit**

```bash
git add apps/web/src/app/core/mock/
git commit -m "feat(mock): modèle pool reproducteur dans la base de démo"
```

---

## Task 8 — Mock : routes breeding, eggs, flock, health

**Fichiers :**
- Modifier : `apps/web/src/app/core/mock/routes-ops.ts`

- [ ] **Étape 1 : Remplacer la section « Reproducteurs » dans `routes-ops.ts`**

Supprimer tous les handlers `r.get('/groups…')`, `r.post('/groups…')`, `r.get('/animals…')`, `r.post('/animals…')`.

Ajouter :

```typescript
// ── Pool de reproductrices ────────────────────────────────────────────────────
r.get('/breeder-pools', (ctx) => ctx.db.breederPools.map((p) => ctx.v.breederPool(p)));
r.get('/breeder-pools/:id', (ctx) => ctx.v.breederPool(by(ctx.db.breederPools, ctx.params['id'], 'Pool')));

r.post('/breeder-pools/:id/add', (ctx) => {
  const p = by(ctx.db.breederPools, ctx.params['id'], 'Pool');
  if (p.status === 'CLOSED') throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce pool est clôturé');
  const i = ctx.parse(addBreedersInput);
  p.maleCount += i.males;
  p.femaleCount += i.females;
  ctx.touch(p);
  if (i.males > 0) ctx.db.breederPoolEvents.push({ id: newId(), ...ctx.stamp(), poolId: p.id, date: i.date, type: i.type, sex: 'MALE', quantity: i.males, subGroup: i.subGroup ?? null, reason: i.reason ?? null, lotId: null });
  if (i.females > 0) ctx.db.breederPoolEvents.push({ id: newId(), ...ctx.stamp(), poolId: p.id, date: i.date, type: i.type, sex: 'FEMALE', quantity: i.females, subGroup: i.subGroup ?? null, reason: i.reason ?? null, lotId: null });
  ctx.log('BreederPool', p.id, `a ajouté ${i.males + i.females} reproducteur(s)`, `/reproducteurs/${p.id}`, 'ACTION');
  return ctx.v.breederPool(p);
});

r.post('/breeder-pools/:id/exits', (ctx) => {
  const p = by(ctx.db.breederPools, ctx.params['id'], 'Pool');
  if (p.status === 'CLOSED') throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce pool est clôturé');
  const i = ctx.parse(breederExitInput);
  const males = i.sex === 'MALE' ? i.quantity : i.sex === 'MIXED' ? Math.ceil(i.quantity / 2) : 0;
  const females = i.sex === 'FEMALE' ? i.quantity : i.sex === 'MIXED' ? Math.floor(i.quantity / 2) : 0;
  if (p.maleCount < males || p.femaleCount < females) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Effectif insuffisant (${p.maleCount}♂ ${p.femaleCount}♀)`);
  p.maleCount -= males;
  p.femaleCount -= females;
  ctx.touch(p);
  ctx.db.breederPoolEvents.push({ id: newId(), ...ctx.stamp(), poolId: p.id, date: i.date, type: i.type, sex: i.sex, quantity: i.quantity, subGroup: i.subGroup ?? null, reason: i.reason ?? null, lotId: null });
  ctx.log('BreederPool', p.id, `a noté ${i.quantity} ${i.type.toLowerCase()}(s)`, `/reproducteurs/${p.id}`, 'ACTION');
  return ctx.v.breederPool(p);
});
```

Ajouter les imports en haut : `addBreedersInput, breederExitInput` depuis `@guettgui/contracts`.

- [ ] **Étape 2 : Mettre à jour la section eggs** dans les routes — `groupId` → `poolId`

Dans `r.post('/egg-collections', …)`, remplacer `const g = by(ctx.db.groups, i.groupId, 'Groupe')` par `const p = by(ctx.db.breederPools, i.poolId, 'Pool')`. Remplacer toutes les références `g.breedId` par `p.breedId`, `g.id` par `p.id`, et la fertilité par `fertilityOf(ctx.v.activeMales ? ... : p.maleCount)`.

Mettre à jour `DbCollection.groupId` → `poolId` dans la création.

- [ ] **Étape 3 : Mettre à jour la section promote** dans les rearing-lots routes

Remplacer le handler `/rearing-lots/:id/promote` :
```typescript
r.post('/rearing-lots/:id/promote', (ctx) => {
  const l = lotOf(ctx);
  const i = ctx.parse(promoteInput);
  const total = i.males + i.females;
  const k = ctx.v.lotCounts(l);
  if (total > k.current) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Le lot n'a que ${k.current} sujets`);
  decrement(ctx, l, total, i.date as LocalDate, 'PROMOTION', `${i.males}♂ ${i.females}♀`);
  // Trouver ou créer le pool de la race
  let pool = ctx.db.breederPools.find((p) => p.breedId === l.breedId);
  if (!pool) {
    pool = { id: newId(), ...ctx.stamp(), breedId: l.breedId, maleCount: 0, femaleCount: 0, status: 'ACTIVE' };
    ctx.db.breederPools.push(pool);
  }
  pool.maleCount += i.males;
  pool.femaleCount += i.females;
  ctx.touch(pool);
  if (i.males > 0) ctx.db.breederPoolEvents.push({ id: newId(), ...ctx.stamp(), poolId: pool.id, date: i.date, type: 'BORN', sex: 'MALE', quantity: i.males, subGroup: null, reason: null, lotId: l.id });
  if (i.females > 0) ctx.db.breederPoolEvents.push({ id: newId(), ...ctx.stamp(), poolId: pool.id, date: i.date, type: 'BORN', sex: 'FEMALE', quantity: i.females, subGroup: null, reason: null, lotId: l.id });
  ctx.log('RearingLot', l.id, `a promu ${total} sujets vers les reproducteurs`, `/lots/${l.id}`, 'ACTION');
  return ctx.v.rearingLot(l);
});
```

- [ ] **Étape 4 : Mettre à jour les routes health** — targetKind `'GROUP'` → `'BREEDER_POOL'`

Dans `r.post('/health/episodes', …)`, accepter `target.kind === 'BREEDER_POOL'` et vérifier que le pool existe dans `ctx.db.breederPools`.

- [ ] **Étape 5 : Compiler**

```bash
npx tsc -p apps/web/tsconfig.app.json --noEmit 2>&1 | head -30
```

- [ ] **Étape 6 : Commit**

```bash
git add apps/web/src/app/core/mock/routes-ops.ts
git commit -m "feat(mock): routes pool reproducteur, promote et santé mis à jour"
```

---

## Task 9 — Web : page liste reproducteurs

**Fichiers :**
- Réécrire : `apps/web/src/app/features/breeding/pages/breeders.ts`

- [ ] **Étape 1 : Réécrire `breeders.ts`**

```typescript
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-breeders',
  imports: [RouterLink, Icon, PageHeader, ProductionNav, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Reproducteurs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
      @if (pools.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="mt-3 flex flex-col gap-3">
          @for (p of pools.data(); track p.id) {
            <a [routerLink]="['/reproducteurs', p.id]" class="card flex items-center gap-3">
              <span class="flex-1">
                <b class="block">{{ breedName(p.breedId) }}</b>
                <span class="text-[14px]" [class.text-soon]="p.noMale">
                  {{ p.males }} coq{{ p.males > 1 ? 's' : '' }} · {{ p.females }} poule{{ p.females > 1 ? 's' : '' }}
                  @if (p.noMale) { · sans coq }
                  @else if (p.femalesPerMale) { · {{ p.femalesPerMale }} poules/coq }
                </span>
              </span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
          @empty { <p class="hint mt-4 text-center">Aucun reproducteur.</p> }
        </div>
      }
    </div>
  `,
})
export class BreedersPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');

  breedName(id: string): string {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '—';
  }
}
```

- [ ] **Étape 2 : Mettre à jour le routing Angular** — remplacer la route `/groupes/:id` par `/reproducteurs/:id` pointant vers `pool.ts` (Task 10). Supprimer les routes `/animaux` et `/animaux/nouveau`.

- [ ] **Étape 3 : Commit**

```bash
git add apps/web/src/app/features/breeding/pages/breeders.ts
git commit -m "feat(web): page liste des pools reproducteurs"
```

---

## Task 10 — Web : page détail pool

**Fichiers :**
- Créer : `apps/web/src/app/features/breeding/pages/pool.ts`

- [ ] **Étape 1 : Créer `pool.ts`**

```typescript
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { BreederPool } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Toasts } from '../../../core/ui/toast';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { AuditMeta, Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';

type ExitType = 'DEATH' | 'SALE' | 'CULLED';
type Sex = 'MALE' | 'FEMALE' | 'MIXED';
type AddType = 'PURCHASE' | 'BORN';

@Component({
  selector: 'gg-pool',
  imports: [FormsModule, AuditMeta, Icon, PageHeader, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data() ? 'Reproducteurs' : 'Chargement…'" />
    <div class="page">
      @if (q.data(); as p) {
        <!-- Effectifs -->
        <div class="card">
          <p class="text-[17px]"><b>{{ p.males }}</b> coq{{ p.males > 1 ? 's' : '' }} · <b>{{ p.females }}</b> poule{{ p.females > 1 ? 's' : '' }}</p>
          <p class="text-secondary text-sm mt-1">Total : {{ p.total }}</p>
          @if (p.noMale) { <p class="alert alert-soon mt-3">Pas de coq : les œufs ne seront pas fécondés.</p> }
          @else if (p.femalesPerMale && p.femalesPerMale > target()) {
            <p class="alert alert-soon mt-3">{{ p.femalesPerMale }} poules par coq (cible : {{ target() }}).</p>
          }
        </div>

        <!-- Historique des événements -->
        @if (p.events.length) {
          <h2 class="section-title">Historique</h2>
          <div class="card-flush">
            @for (e of visibleEvents(); track e.id) {
              <div class="row">
                <span class="row-main">
                  <span class="row-title block">{{ eventLabel(e.type) }} · {{ e.sex === 'MALE' ? 'Coqs' : e.sex === 'FEMALE' ? 'Poules' : 'Mixte' }}</span>
                  <span class="row-sub block">
                    {{ e.quantity }} · {{ fmt.day(e.date, { relative: false }) }}
                    @if (e.subGroup) { · {{ e.subGroup }} }
                  </span>
                </span>
              </div>
            }
            @if (showMoreEvents()) {
              <button class="btn btn-ghost w-full py-3 text-sm" (click)="eventsVisible.update(n => n + 10)">
                Voir {{ eventsNextCount() }} de plus
              </button>
            }
          </div>
        }

        @if (session.canWrite()) {
          <button class="btn btn-outline mt-4 w-full" (click)="startAdd()"><gg-icon name="plus" [size]="20" />Ajouter des reproducteurs</button>
          <button class="btn btn-outline mt-2 w-full" (click)="startExit()">Enregistrer une sortie</button>
        }

        <gg-audit-meta [meta]="p.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <!-- Feuille : ajouter -->
    <gg-sheet [(open)]="adding" title="Ajouter des reproducteurs">
      <label class="label" for="add-date">Date</label>
      <input id="add-date" class="field" type="date" [max]="fmt.today()" [(ngModel)]="addDate" />

      <span class="label mt-4">Origine</span>
      <div class="mt-2 space-y-2">
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="PURCHASE" [(ngModel)]="addType" /><span>Achetés</span></label>
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="BORN" [(ngModel)]="addType" /><span>Nés ici (hors promotion de lot)</span></label>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label class="label" for="add-males">Coqs</label>
          <input id="add-males" class="field text-center text-[18px] font-semibold" inputmode="numeric" [(ngModel)]="addMales" placeholder="0" />
        </div>
        <div>
          <label class="label" for="add-females">Poules</label>
          <input id="add-females" class="field text-center text-[18px] font-semibold" inputmode="numeric" [(ngModel)]="addFemales" placeholder="0" />
        </div>
      </div>

      <label class="label mt-4" for="add-subgroup">Sous-groupe (facultatif)</label>
      <input id="add-subgroup" class="field" placeholder="ex. harem du fond" [(ngModel)]="addSubGroup" />

      <button class="btn btn-primary mt-4 w-full" [disabled]="!canAdd() || addCmd.isPending()" (click)="submitAdd()">
        @if (addCmd.isPending()) { Ajout… } @else { Ajouter }
      </button>
    </gg-sheet>

    <!-- Feuille : sortie -->
    <gg-sheet [(open)]="exiting" title="Enregistrer une sortie">
      <label class="label" for="exit-date">Date</label>
      <input id="exit-date" class="field" type="date" [max]="fmt.today()" [(ngModel)]="exitDate" />

      <span class="label mt-4">Type</span>
      <div class="mt-2 space-y-2">
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="DEATH" [(ngModel)]="exitType" /><span>Décès</span></label>
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="SALE" [(ngModel)]="exitType" /><span>Vente</span></label>
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="CULLED" [(ngModel)]="exitType" /><span>Réforme</span></label>
      </div>

      <span class="label mt-4">Sexe concerné</span>
      <div class="mt-2 space-y-2">
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="MALE" [(ngModel)]="exitSex" /><span>Coqs</span></label>
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="FEMALE" [(ngModel)]="exitSex" /><span>Poules</span></label>
        <label class="flex cursor-pointer items-center gap-3"><input type="radio" class="accent-green-700" value="MIXED" [(ngModel)]="exitSex" /><span>Mixte</span></label>
      </div>

      <label class="label mt-4" for="exit-qty">Nombre</label>
      <input id="exit-qty" class="field text-center text-[18px] font-semibold" inputmode="numeric" [(ngModel)]="exitQty" placeholder="1" />

      <label class="label mt-4" for="exit-subgroup">Sous-groupe (facultatif)</label>
      <input id="exit-subgroup" class="field" placeholder="ex. harem du fond" [(ngModel)]="exitSubGroup" />

      <label class="label mt-4" for="exit-reason">Raison (facultatif)</label>
      <input id="exit-reason" class="field" [(ngModel)]="exitReason" />

      <button class="btn btn-primary mt-4 w-full" [disabled]="!canExit() || exitCmd.isPending()" (click)="submitExit()">
        @if (exitCmd.isPending()) { Enregistrement… } @else { Confirmer }
      </button>
    </gg-sheet>
  `,
})
export class PoolPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  readonly id = input.required<string>();
  protected readonly q = query<BreederPool>(() => ['breeder-pool', this.id()], () => `/breeder-pools/${this.id()}`);
  protected readonly target = computed(() => this.session.farm()?.settings.femalesPerMaleTarget ?? 4);

  // Pagination événements
  protected readonly eventsVisible = signal(10);
  protected readonly visibleEvents = computed(() => (this.q.data()?.events ?? []).slice(0, this.eventsVisible()));
  protected readonly showMoreEvents = computed(() => this.eventsVisible() < (this.q.data()?.events.length ?? 0));
  protected readonly eventsNextCount = computed(() => Math.min(10, (this.q.data()?.events.length ?? 0) - this.eventsVisible()));

  eventLabel(type: string): string {
    return { PURCHASE: 'Achat', BORN: 'Naissance', DEATH: 'Décès', SALE: 'Vente', CULLED: 'Réforme' }[type] ?? type;
  }

  // Add form
  protected readonly adding = signal(false);
  protected addDate = this.fmt.today();
  protected addType: AddType = 'PURCHASE';
  protected addMales = '';
  protected addFemales = '';
  protected addSubGroup = '';
  protected readonly canAdd = computed(() => (+this.addMales || 0) + (+this.addFemales || 0) > 0);

  protected readonly addCmd = command(
    (api, body: unknown) => api.post<BreederPool>(`/breeder-pools/${this.id()}/add`, body),
    { success: () => 'Reproducteurs ajoutés' },
  );

  startAdd() {
    this.addDate = this.fmt.today(); this.addType = 'PURCHASE';
    this.addMales = ''; this.addFemales = ''; this.addSubGroup = '';
    this.adding.set(true);
  }

  submitAdd() {
    this.addCmd.mutate(
      { date: this.addDate, type: this.addType, males: +this.addMales || 0, females: +this.addFemales || 0, subGroup: this.addSubGroup.trim() || undefined },
      {
        onSuccess: () => { this.adding.set(false); void this.qc.invalidateQueries(); },
        onError: (e: unknown) => { this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue'); },
      },
    );
  }

  // Exit form
  protected readonly exiting = signal(false);
  protected exitDate = this.fmt.today();
  protected exitType: ExitType = 'DEATH';
  protected exitSex: Sex = 'FEMALE';
  protected exitQty = '';
  protected exitSubGroup = '';
  protected exitReason = '';
  protected readonly canExit = computed(() => +this.exitQty > 0);

  protected readonly exitCmd = command(
    (api, body: unknown) => api.post<BreederPool>(`/breeder-pools/${this.id()}/exits`, body),
    { success: () => 'Sortie enregistrée' },
  );

  startExit() {
    this.exitDate = this.fmt.today(); this.exitType = 'DEATH'; this.exitSex = 'FEMALE';
    this.exitQty = ''; this.exitSubGroup = ''; this.exitReason = '';
    this.exiting.set(true);
  }

  submitExit() {
    this.exitCmd.mutate(
      { date: this.exitDate, type: this.exitType, sex: this.exitSex, quantity: +this.exitQty, subGroup: this.exitSubGroup.trim() || undefined, reason: this.exitReason.trim() || undefined },
      {
        onSuccess: () => { this.exiting.set(false); void this.qc.invalidateQueries(); },
        onError: (e: unknown) => { this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue'); },
      },
    );
  }
}
```

- [ ] **Étape 2 : Enregistrer la route `/reproducteurs/:id`** dans le router Angular pointant vers `PoolPage`.

- [ ] **Étape 3 : Compiler**

```bash
npx tsc -p apps/web/tsconfig.app.json --noEmit 2>&1 | head -20
```

- [ ] **Étape 4 : Commit**

```bash
git add apps/web/src/app/features/breeding/
git commit -m "feat(web): page détail pool reproducteur"
```

---

## Task 11 — Web : page lot — promote simplifié

**Fichiers :**
- Modifier : page lot (trouver le fichier dans `apps/web/src/app/features/flock/`)

- [ ] **Étape 1 : Localiser la page lot**

```bash
find apps/web/src/app/features/flock -name "*.ts" | head -10
```

- [ ] **Étape 2 : Remplacer le formulaire de promotion**

Remplacer la feuille « promote » actuelle (qui avait `sex` + `count` + `groupId`) par :

```html
<gg-sheet [(open)]="promoting" title="Envoyer vers les reproducteurs">
  <label class="label" for="promo-date">Date</label>
  <input id="promo-date" class="field" type="date" [max]="fmt.today()" [(ngModel)]="promoDate" />

  <div class="mt-4 grid grid-cols-2 gap-3">
    <div>
      <label class="label" for="promo-males">Coqs à garder</label>
      <input id="promo-males" class="field text-center text-[18px] font-semibold" inputmode="numeric" [(ngModel)]="promoMales" placeholder="0" />
    </div>
    <div>
      <label class="label" for="promo-females">Poules à garder</label>
      <input id="promo-females" class="field text-center text-[18px] font-semibold" inputmode="numeric" [(ngModel)]="promoFemales" placeholder="0" />
    </div>
  </div>

  @if (promoTotal() > 0) {
    <p class="hint mt-2 text-center">{{ promoTotal() }} sujet{{ promoTotal() > 1 ? 's' : '' }} retirés du lot et ajoutés aux reproducteurs.</p>
  }

  <button class="btn btn-primary mt-4 w-full" [disabled]="promoTotal() === 0 || promoteCmd.isPending()" (click)="submitPromote()">
    @if (promoteCmd.isPending()) { Envoi… } @else { Envoyer aux reproducteurs }
  </button>
</gg-sheet>
```

Mettre à jour les signaux et la commande :
```typescript
protected readonly promoting = signal(false);
protected promoDate = this.fmt.today();
protected promoMales = '';
protected promoFemales = '';
protected readonly promoTotal = computed(() => (+this.promoMales || 0) + (+this.promoFemales || 0));

protected readonly promoteCmd = command(
  (api, body: unknown) => api.post(`/rearing-lots/${this.id()}/promote`, body),
  { success: () => 'Reproducteurs ajoutés au pool' },
);

submitPromote() {
  this.promoteCmd.mutate(
    { date: this.promoDate, males: +this.promoMales || 0, females: +this.promoFemales || 0 },
    {
      onSuccess: () => { this.promoting.set(false); void this.qc.invalidateQueries(); },
      onError: (e: unknown) => { this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue'); },
    },
  );
}
```

- [ ] **Étape 3 : Commit**

```bash
git add apps/web/src/app/features/flock/
git commit -m "feat(web): promotion lot→pool, formulaire ♂+♀"
```

---

## Task 12 — Web : collecte d'œufs — poolId

**Fichiers :**
- Modifier : pages et composants ponte dans `apps/web/src/app/features/eggs/`

- [ ] **Étape 1 : Remplacer `groupId` par `poolId`** dans tous les formulaires de saisie de ponte.

Mettre à jour la query qui chargeait la liste des groupes pour y sélectionner un groupe → charger la liste des pools (`/breeder-pools`) et afficher le nom de la race.

Le select passe de `Groupe X (race)` à `Reproducteurs <NomRace>`.

- [ ] **Étape 2 : Compiler**

```bash
npx tsc -p apps/web/tsconfig.app.json --noEmit 2>&1 | head -20
```

- [ ] **Étape 3 : Commit**

```bash
git add apps/web/src/app/features/eggs/
git commit -m "feat(web): saisie ponte sur pool reproducteur"
```

---

## Task 13 — Web : santé — cible pool

**Fichiers :**
- Modifier : formulaire de création d'épisode de santé dans `apps/web/src/app/features/health/`

- [ ] **Étape 1 : Ajouter `BREEDER_POOL` comme cible**

Dans le formulaire de signalement d'un épisode, là où l'utilisateur choisit la cible :
- Remplacer les options `Groupe` et `Animal` par `Reproducteurs (pool)`
- Quand `BREEDER_POOL` est choisi, afficher un select des pools chargés depuis `/breeder-pools`

```html
<gg-segmented [options]="[{ value: 'LOT', label: 'Lot' }, { value: 'BREEDER_POOL', label: 'Reproducteurs' }]" [(value)]="targetKind" label="Cible" />

@if (targetKind() === 'BREEDER_POOL') {
  <select class="field mt-3" [(ngModel)]="targetRef">
    @for (p of pools.data(); track p.id) {
      <option [value]="p.id">Reproducteurs {{ breedName(p.breedId) }} ({{ p.males }}♂ {{ p.females }}♀)</option>
    }
  </select>
}
```

- [ ] **Étape 2 : Compile + commit**

```bash
npx tsc -p apps/web/tsconfig.app.json --noEmit 2>&1 | head -20
git add apps/web/src/app/features/health/
git commit -m "feat(web): santé — pool reproducteur ciblable"
```

---

## Task 14 — Nettoyage final

**Fichiers :**
- Supprimer : `apps/web/src/app/features/breeding/pages/group.ts`
- Supprimer : `apps/web/src/app/features/breeding/pages/animal.ts`
- Supprimer : `apps/web/src/app/features/breeding/pages/animal-new.ts`

- [ ] **Étape 1 : Supprimer les anciens fichiers**

```bash
rm apps/web/src/app/features/breeding/pages/group.ts
rm apps/web/src/app/features/breeding/pages/animal.ts
rm apps/web/src/app/features/breeding/pages/animal-new.ts
```

- [ ] **Étape 2 : Vérifier qu'aucun import ne les référence encore**

```bash
grep -r "animal-new\|/animal\|group\.ts\|GroupPage\|AnimalPage" apps/web/src --include="*.ts" | grep -v "\.spec\."
```

Corriger tout import ou route résiduelle.

- [ ] **Étape 3 : Lint + typecheck complet**

```bash
npx tsc -p apps/api/tsconfig.app.json --noEmit && npx tsc -p apps/web/tsconfig.app.json --noEmit
```

Attendu : 0 erreur.

- [ ] **Étape 4 : Commit final**

```bash
git add -A
git commit -m "chore: suppression des pages individuelles animaux et groupes"
```

---

## Vérification finale (self-review)

| Exigence | Tâche couverte |
|----------|---------------|
| Pool unique par race | Task 1 (unicité `farmId+breedId`), Task 3 (`findOrCreatePool`) |
| Compteur ♂/♀ + événements | Task 1, 3, 7, 8, 10 |
| Sortie lot → pool (promote) | Task 2, 4, 8, 11 |
| Collecte d'œufs → poolId | Task 1, 2, 5, 7, 8, 12 |
| Santé → BREEDER_POOL | Task 1, 6, 8, 13 |
| Sous-groupe optionnel | Task 2, 3, 8, 10 |
| R-T-3 (pas de suppression physique) | Task 3 (`recordExit` : événement, pas de delete) |
| Écriture conditionnelle quantités | Task 3 (`updateMany` avec `gte` guard) |
| `meta` sur toutes les ressources | Task 3 (view), Task 7 (mock views) |
| `@CheckPolicies` sur toutes les routes | Task 3 (controller) |
| `Idempotency-Key` sur tous les POST | Géré par `api.post()` côté web (natif) |
| Base vierge | Pas de migration de données, seed recréé Task 7 |
| 0 erreur TypeScript | Tasks 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14 |
