-- Migration: simplify_breeders
-- Remplace Animal/BreedingGroup/BreederAssignment/AnimalEvent
-- par un pool de reproductrices par race (BreederPool + BreederPoolEvent).

-- ── 1. Nouvelles tables ───────────────────────────────────────────────────────

CREATE TABLE "breeder_pools" (
    "id"           UUID        NOT NULL DEFAULT gen_random_uuid(),
    "farm_id"      UUID        NOT NULL,
    "breed_id"     UUID        NOT NULL,
    "male_count"   INTEGER     NOT NULL DEFAULT 0,
    "female_count" INTEGER     NOT NULL DEFAULT 0,
    "status"       TEXT        NOT NULL DEFAULT 'ACTIVE',
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by"   UUID,
    "updated_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by"   UUID,
    "version"      INTEGER     NOT NULL DEFAULT 1,

    CONSTRAINT "breeder_pools_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "breeder_pool_events" (
    "id"         UUID        NOT NULL DEFAULT gen_random_uuid(),
    "farm_id"    UUID        NOT NULL,
    "pool_id"    UUID        NOT NULL,
    "date"       DATE        NOT NULL,
    "type"       TEXT        NOT NULL,
    "sex"        TEXT        NOT NULL,
    "quantity"   INTEGER     NOT NULL,
    "sub_group"  VARCHAR(80),
    "reason"     VARCHAR(500),
    "lot_id"     UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version"    INTEGER     NOT NULL DEFAULT 1,

    CONSTRAINT "breeder_pool_events_pkey" PRIMARY KEY ("id")
);

-- ── 2. Contraintes et index des nouvelles tables ──────────────────────────────

CREATE UNIQUE INDEX "breeder_pools_farm_id_breed_id_key" ON "breeder_pools"("farm_id", "breed_id");
CREATE INDEX "breeder_pools_farm_id_idx" ON "breeder_pools"("farm_id");
CREATE INDEX "breeder_pool_events_farm_id_pool_id_idx" ON "breeder_pool_events"("farm_id", "pool_id");

ALTER TABLE "breeder_pools"
    ADD CONSTRAINT "breeder_pools_farm_id_fkey"
    FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "breeder_pools"
    ADD CONSTRAINT "breeder_pools_breed_id_fkey"
    FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "breeder_pool_events"
    ADD CONSTRAINT "breeder_pool_events_farm_id_fkey"
    FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "breeder_pool_events"
    ADD CONSTRAINT "breeder_pool_events_pool_id_fkey"
    FOREIGN KEY ("pool_id") REFERENCES "breeder_pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── 3. Modifier egg_collections : group_id → pool_id ─────────────────────────

-- Supprimer l'ancienne contrainte unique et l'ancien index
DROP INDEX IF EXISTS "egg_collections_farm_id_group_id_collected_on_key";
DROP INDEX IF EXISTS "egg_collections_farm_id_group_id_idx";

-- Ajouter la nouvelle colonne
ALTER TABLE "egg_collections" ADD COLUMN "pool_id" UUID;

-- Supprimer l'ancienne FK (si elle existe)
ALTER TABLE "egg_collections" DROP CONSTRAINT IF EXISTS "egg_collections_group_id_fkey";

-- Vider group_id (data migration à faire manuellement si besoin)
-- Pour une base de prod, il faudrait d'abord peupler pool_id avant de supprimer group_id.
-- Ici on drop group_id car c'est une refonte de modèle.
ALTER TABLE "egg_collections" DROP COLUMN IF EXISTS "group_id";

-- Rendre pool_id NOT NULL après migration de données (ici on le laisse nullable en attendant)
-- ALTER TABLE "egg_collections" ALTER COLUMN "pool_id" SET NOT NULL;

-- Ajouter FK et index
ALTER TABLE "egg_collections"
    ADD CONSTRAINT "egg_collections_pool_id_fkey"
    FOREIGN KEY ("pool_id") REFERENCES "breeder_pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "egg_collections_farm_id_pool_id_collected_on_key"
    ON "egg_collections"("farm_id", "pool_id", "collected_on");
CREATE INDEX "egg_collections_farm_id_pool_id_idx" ON "egg_collections"("farm_id", "pool_id");

-- ── 4. Modifier egg_lots : group_id → pool_id ────────────────────────────────

DROP INDEX IF EXISTS "egg_lots_farm_id_group_id_idx";

ALTER TABLE "egg_lots" ADD COLUMN "pool_id" UUID;
ALTER TABLE "egg_lots" DROP CONSTRAINT IF EXISTS "egg_lots_group_id_fkey";
ALTER TABLE "egg_lots" DROP COLUMN IF EXISTS "group_id";

ALTER TABLE "egg_lots"
    ADD CONSTRAINT "egg_lots_pool_id_fkey"
    FOREIGN KEY ("pool_id") REFERENCES "breeder_pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "egg_lots_farm_id_pool_id_idx" ON "egg_lots"("farm_id", "pool_id");

-- ── 5. Supprimer les anciennes tables ────────────────────────────────────────

-- Dépendances : breeder_assignments → animals + breeding_groups
--               animal_events → animals
ALTER TABLE "breeder_assignments" DROP CONSTRAINT IF EXISTS "breeder_assignments_animal_id_fkey";
ALTER TABLE "breeder_assignments" DROP CONSTRAINT IF EXISTS "breeder_assignments_group_id_fkey";
ALTER TABLE "animal_events"       DROP CONSTRAINT IF EXISTS "animal_events_animal_id_fkey";
ALTER TABLE "animals"             DROP CONSTRAINT IF EXISTS "animals_breed_id_fkey";
ALTER TABLE "animals"             DROP CONSTRAINT IF EXISTS "animals_lot_id_fkey";
ALTER TABLE "animals"             DROP CONSTRAINT IF EXISTS "animals_farm_id_fkey";

DROP TABLE IF EXISTS "breeder_assignments";
DROP TABLE IF EXISTS "animal_events";
DROP TABLE IF EXISTS "animals";
DROP TABLE IF EXISTS "breeding_groups";

-- ── 6. Supprimer les types enum obsolètes (PostgreSQL ne les retire pas automatiquement) ──

DROP TYPE IF EXISTS "GroupStatus";
DROP TYPE IF EXISTS "AnimalStatus";
DROP TYPE IF EXISTS "AnimalOrigin";

-- Modifier EpisodeTarget : retirer ANIMAL et GROUP, ajouter BREEDER_POOL
-- PostgreSQL ne supporte pas DROP VALUE; on recrée le type.
ALTER TYPE "EpisodeTarget" RENAME TO "EpisodeTarget_old";
CREATE TYPE "EpisodeTarget" AS ENUM ('LOT', 'BREEDER_POOL');
ALTER TABLE "health_episodes"
    ALTER COLUMN "target_kind" TYPE "EpisodeTarget"
    USING CASE "target_kind"::text
        WHEN 'LOT'    THEN 'LOT'::"EpisodeTarget"
        ELSE               'BREEDER_POOL'::"EpisodeTarget"
    END;
DROP TYPE "EpisodeTarget_old";

-- Nouveaux types enum
CREATE TYPE "BreederPoolStatus"    AS ENUM ('ACTIVE', 'CLOSED');
CREATE TYPE "BreederPoolEventType" AS ENUM ('PURCHASE', 'BORN', 'DEATH', 'SALE', 'CULLED');
