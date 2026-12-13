-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER', 'VIEWER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'LOCKED', 'DISABLED');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "GroupStatus" AS ENUM ('PREPARING', 'ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "LotSex" AS ENUM ('MIXED', 'MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "AnimalStatus" AS ENUM ('GROWING', 'ACTIVE_BREEDER', 'RESTING', 'ISOLATED', 'SICK', 'SOLD', 'DEAD', 'CULLED');

-- CreateEnum
CREATE TYPE "AnimalOrigin" AS ENUM ('PURCHASED', 'BORN_ON_FARM', 'INITIAL_IMPORT');

-- CreateEnum
CREATE TYPE "Fertility" AS ENUM ('FERTILE_EXPECTED', 'NON_FERTILE');

-- CreateEnum
CREATE TYPE "EggMovementType" AS ENUM ('INCUBATION', 'SALE_HATCHING', 'SALE_TABLE', 'HOUSEHOLD', 'LOSS', 'EXPIRED', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "IncubatorType" AS ENUM ('AUTOMATIC', 'MANUAL');

-- CreateEnum
CREATE TYPE "IncubatorStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('INCUBATING', 'HATCHING', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "HousingKind" AS ENUM ('BROODER', 'GROWER', 'BREEDERS', 'ISOLATION');

-- CreateEnum
CREATE TYPE "LotGoal" AS ENUM ('SALE', 'RENEWAL', 'MIXED');

-- CreateEnum
CREATE TYPE "LotStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "LotEventType" AS ENUM ('TRANSFER_IN', 'DEATH', 'SALE', 'CULL', 'SPLIT_OUT', 'SPLIT_IN', 'PROMOTION', 'MOVE', 'ADJUSTMENT', 'VACCINATION');

-- CreateEnum
CREATE TYPE "Product" AS ENUM ('BIRD', 'HATCHING_EGG', 'TABLE_EGG');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'RESERVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReservationKind" AS ENUM ('LOT', 'BATCH', 'EGGS', 'WAITLIST');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AllocationKind" AS ENUM ('GENERAL', 'BREED', 'LOT', 'INCUBATOR');

-- CreateEnum
CREATE TYPE "StockKind" AS ENUM ('FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER');

-- CreateEnum
CREATE TYPE "StockUnit" AS ENUM ('KG', 'G', 'L', 'ML', 'UNIT', 'DOSE', 'BAG');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('PURCHASE', 'CONSUMPTION', 'LOSS', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "EpisodeTarget" AS ENUM ('LOT', 'ANIMAL', 'GROUP');

-- CreateEnum
CREATE TYPE "AdviceSource" AS ENUM ('VETERINARIAN', 'PACKAGE_LEAFLET', 'VALIDATED_PROTOCOL', 'INTERNAL_EXPERIENCE', 'OTHER');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'ACTION');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('DONE', 'SNOOZED', 'DISMISSED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "password_hash" TEXT NOT NULL,
    "language" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMPTZ(3),
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "device_label" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "replaced_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "currencies" (
    "code" TEXT NOT NULL,
    "minor_units" INTEGER NOT NULL,
    "display_symbol" TEXT NOT NULL,

    CONSTRAINT "currencies_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "country_profiles" (
    "country_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "default_currency" TEXT NOT NULL,
    "default_locale" TEXT NOT NULL,
    "default_timezone" TEXT NOT NULL,
    "default_language" TEXT NOT NULL,
    "payment_methods" JSONB NOT NULL,
    "phone_example" TEXT NOT NULL,
    "tray_size" INTEGER NOT NULL,

    CONSTRAINT "country_profiles_pkey" PRIMARY KEY ("country_code")
);

-- CreateTable
CREATE TABLE "farms" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "country_code" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "default_language" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_seen_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "used_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_sequences" (
    "farm_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "farm_sequences_pkey" PRIMARY KEY ("farm_id","key")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "actor_id" UUID,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "action" "AuditAction" NOT NULL,
    "summary" TEXT NOT NULL,
    "reason" TEXT,
    "changes" JSONB NOT NULL,
    "route" TEXT,
    "request_id" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "user_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "farm_id" UUID,
    "request_hash" TEXT NOT NULL,
    "status_code" INTEGER NOT NULL,
    "response" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("user_id","key")
);

-- CreateTable
CREATE TABLE "alert_states" (
    "farm_id" UUID NOT NULL,
    "alert_key" TEXT NOT NULL,
    "status" "AlertStatus" NOT NULL,
    "until" DATE,
    "handled_by" UUID,
    "handled_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alert_states_pkey" PRIMARY KEY ("farm_id","alert_key")
);

-- CreateTable
CREATE TABLE "customer_channels" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "customer_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "requires_reference" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "age_brackets" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "min_days" INTEGER NOT NULL,
    "max_days" INTEGER,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "age_brackets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "breeds" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "short_code" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "breeds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "housings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "HousingKind" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "housings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "breeding_groups" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "breed_id" UUID NOT NULL,
    "status" "GroupStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "breeding_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rearing_lots" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "breed_id" UUID NOT NULL,
    "hatched_on" DATE NOT NULL,
    "housing_id" UUID,
    "sex" "LotSex" NOT NULL DEFAULT 'MIXED',
    "goal" "LotGoal" NOT NULL DEFAULT 'SALE',
    "status" "LotStatus" NOT NULL DEFAULT 'ACTIVE',
    "parent_id" UUID,
    "initial_count" INTEGER NOT NULL,
    "current_count" INTEGER NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "rearing_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "animals" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "tag" TEXT NOT NULL,
    "sex" "Sex" NOT NULL,
    "breed_id" UUID NOT NULL,
    "status" "AnimalStatus" NOT NULL,
    "origin" "AnimalOrigin" NOT NULL,
    "generation" INTEGER NOT NULL DEFAULT 0,
    "hatched_on" DATE,
    "acquired_on" DATE,
    "supplier_name" TEXT,
    "lot_id" UUID,
    "notes" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "animals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "animal_events" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "animal_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "animal_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "breeder_assignments" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "animal_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "inbreeding_ack" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "breeder_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egg_lots" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "breed_id" UUID NOT NULL,
    "group_id" UUID,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "lot_days" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "egg_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egg_collections" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "collected_on" DATE NOT NULL,
    "group_id" UUID NOT NULL,
    "breed_id" UUID NOT NULL,
    "egg_lot_id" UUID NOT NULL,
    "collected" INTEGER NOT NULL,
    "damaged" INTEGER NOT NULL DEFAULT 0,
    "available" INTEGER NOT NULL,
    "fertility" "Fertility" NOT NULL,
    "notes" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "egg_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egg_movements" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "EggMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "ref_id" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "egg_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incubators" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "IncubatorType" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "turns_per_day" INTEGER NOT NULL DEFAULT 0,
    "status" "IncubatorStatus" NOT NULL DEFAULT 'ACTIVE',
    "present" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "incubators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "turning_checks" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "incubator_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "slot" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "turning_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incubation_batches" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "incubator_id" UUID NOT NULL,
    "breed_id" UUID NOT NULL,
    "loaded_on" DATE NOT NULL,
    "params" JSONB NOT NULL,
    "quantity" INTEGER NOT NULL,
    "present" INTEGER NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'INCUBATING',
    "closed_on" DATE,
    "override_reason" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "incubation_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch_sources" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "age_days" INTEGER NOT NULL,

    CONSTRAINT "batch_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candlings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "examined" INTEGER NOT NULL,
    "fertile" INTEGER NOT NULL,
    "clear" INTEGER NOT NULL,
    "dead" INTEGER NOT NULL,
    "doubtful" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "candlings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egg_removals" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "day" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "at_close" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "egg_removals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hatch_records" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "alive" INTEGER NOT NULL,
    "weak" INTEGER NOT NULL,
    "dead_at_hatch" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "hatch_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lot_events" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "LotEventType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "detail" TEXT,
    "batch_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "lot_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "zone" TEXT,
    "channel_id" UUID,
    "notes" TEXT,
    "anonymized" BOOLEAN NOT NULL DEFAULT false,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_list_items" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "breed_id" UUID,
    "product" "Product" NOT NULL,
    "age_bracket_id" UUID,
    "sex" "LotSex" NOT NULL DEFAULT 'MIXED',
    "unit_price_minor" INTEGER NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "price_list_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "customer_id" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "wanted_on" DATE NOT NULL,
    "notes" TEXT,
    "quick_sale" BOOLEAN NOT NULL DEFAULT false,
    "cancel_reason" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "breed_id" UUID NOT NULL,
    "product" "Product" NOT NULL,
    "age_bracket_id" UUID,
    "sex" "LotSex" NOT NULL DEFAULT 'MIXED',
    "quantity" INTEGER NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "reserved_kind" "ReservationKind",
    "reserved_ref" UUID,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_lines" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "order_line_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lot_id" UUID,

    CONSTRAINT "delivery_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "order_id" UUID,
    "date" DATE NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "method_id" UUID NOT NULL,
    "reference" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_items" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "StockKind" NOT NULL,
    "unit" "StockUnit" NOT NULL,
    "threshold" DECIMAL(12,3) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "stock_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_expenses" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "day_of_month" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "recurring_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "description" TEXT,
    "supplier_name" TEXT,
    "paid_by" UUID,
    "status" "ExpenseStatus" NOT NULL,
    "recurring_id" UUID,
    "period" TEXT,
    "allocation_kind" "AllocationKind" NOT NULL DEFAULT 'GENERAL',
    "allocation_ref" UUID,
    "stock_item_id" UUID,
    "cancel_reason" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "cost_minor" INTEGER,
    "note" TEXT,
    "expense_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_episodes" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "target_kind" "EpisodeTarget" NOT NULL,
    "target_ref" UUID NOT NULL,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "symptoms" JSONB NOT NULL,
    "suspicion" TEXT,
    "diagnosis" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "health_episodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatments" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "episode_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "product_name" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "advice_source" "AdviceSource" NOT NULL,
    "duration_days" INTEGER,
    "withdrawal_days" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "treatments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vaccinations" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "vaccine" TEXT NOT NULL,
    "due_on" DATE NOT NULL,
    "done_on" DATE,
    "done_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "vaccinations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "memberships_farm_id_user_id_idx" ON "memberships"("farm_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_farm_id_user_id_key" ON "memberships"("farm_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_farm_id_idx" ON "invitations"("farm_id");

-- CreateIndex
CREATE INDEX "audit_logs_farm_id_entity_type_entity_id_idx" ON "audit_logs"("farm_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_farm_id_at_idx" ON "audit_logs"("farm_id", "at");

-- CreateIndex
CREATE INDEX "idempotency_keys_created_at_idx" ON "idempotency_keys"("created_at");

-- CreateIndex
CREATE INDEX "customer_channels_farm_id_idx" ON "customer_channels"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_channels_farm_id_code_key" ON "customer_channels"("farm_id", "code");

-- CreateIndex
CREATE INDEX "payment_methods_farm_id_idx" ON "payment_methods"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_farm_id_code_key" ON "payment_methods"("farm_id", "code");

-- CreateIndex
CREATE INDEX "age_brackets_farm_id_idx" ON "age_brackets"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "age_brackets_farm_id_code_key" ON "age_brackets"("farm_id", "code");

-- CreateIndex
CREATE INDEX "breeds_farm_id_idx" ON "breeds"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "breeds_farm_id_short_code_key" ON "breeds"("farm_id", "short_code");

-- CreateIndex
CREATE INDEX "housings_farm_id_idx" ON "housings"("farm_id");

-- CreateIndex
CREATE INDEX "breeding_groups_farm_id_breed_id_idx" ON "breeding_groups"("farm_id", "breed_id");

-- CreateIndex
CREATE UNIQUE INDEX "breeding_groups_farm_id_code_key" ON "breeding_groups"("farm_id", "code");

-- CreateIndex
CREATE INDEX "rearing_lots_farm_id_breed_id_idx" ON "rearing_lots"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "rearing_lots_farm_id_housing_id_idx" ON "rearing_lots"("farm_id", "housing_id");

-- CreateIndex
CREATE INDEX "rearing_lots_farm_id_parent_id_idx" ON "rearing_lots"("farm_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "rearing_lots_farm_id_code_key" ON "rearing_lots"("farm_id", "code");

-- CreateIndex
CREATE INDEX "animals_farm_id_breed_id_idx" ON "animals"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "animals_farm_id_lot_id_idx" ON "animals"("farm_id", "lot_id");

-- CreateIndex
CREATE UNIQUE INDEX "animals_farm_id_tag_key" ON "animals"("farm_id", "tag");

-- CreateIndex
CREATE INDEX "animal_events_farm_id_animal_id_idx" ON "animal_events"("farm_id", "animal_id");

-- CreateIndex
CREATE INDEX "breeder_assignments_farm_id_animal_id_idx" ON "breeder_assignments"("farm_id", "animal_id");

-- CreateIndex
CREATE INDEX "breeder_assignments_farm_id_group_id_idx" ON "breeder_assignments"("farm_id", "group_id");

-- CreateIndex
CREATE INDEX "egg_lots_farm_id_breed_id_idx" ON "egg_lots"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "egg_lots_farm_id_group_id_idx" ON "egg_lots"("farm_id", "group_id");

-- CreateIndex
CREATE UNIQUE INDEX "egg_lots_farm_id_code_key" ON "egg_lots"("farm_id", "code");

-- CreateIndex
CREATE INDEX "egg_collections_farm_id_group_id_idx" ON "egg_collections"("farm_id", "group_id");

-- CreateIndex
CREATE INDEX "egg_collections_farm_id_breed_id_idx" ON "egg_collections"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "egg_collections_farm_id_egg_lot_id_idx" ON "egg_collections"("farm_id", "egg_lot_id");

-- CreateIndex
CREATE INDEX "egg_collections_farm_id_breed_id_collected_on_idx" ON "egg_collections"("farm_id", "breed_id", "collected_on");

-- CreateIndex
CREATE UNIQUE INDEX "egg_collections_farm_id_group_id_collected_on_key" ON "egg_collections"("farm_id", "group_id", "collected_on");

-- CreateIndex
CREATE INDEX "egg_movements_farm_id_collection_id_idx" ON "egg_movements"("farm_id", "collection_id");

-- CreateIndex
CREATE INDEX "incubators_farm_id_idx" ON "incubators"("farm_id");

-- CreateIndex
CREATE INDEX "turning_checks_farm_id_incubator_id_idx" ON "turning_checks"("farm_id", "incubator_id");

-- CreateIndex
CREATE UNIQUE INDEX "turning_checks_incubator_id_date_slot_key" ON "turning_checks"("incubator_id", "date", "slot");

-- CreateIndex
CREATE INDEX "incubation_batches_farm_id_incubator_id_idx" ON "incubation_batches"("farm_id", "incubator_id");

-- CreateIndex
CREATE INDEX "incubation_batches_farm_id_breed_id_idx" ON "incubation_batches"("farm_id", "breed_id");

-- CreateIndex
CREATE UNIQUE INDEX "incubation_batches_farm_id_number_key" ON "incubation_batches"("farm_id", "number");

-- CreateIndex
CREATE INDEX "batch_sources_farm_id_batch_id_idx" ON "batch_sources"("farm_id", "batch_id");

-- CreateIndex
CREATE INDEX "batch_sources_farm_id_collection_id_idx" ON "batch_sources"("farm_id", "collection_id");

-- CreateIndex
CREATE INDEX "candlings_farm_id_batch_id_idx" ON "candlings"("farm_id", "batch_id");

-- CreateIndex
CREATE INDEX "egg_removals_farm_id_batch_id_idx" ON "egg_removals"("farm_id", "batch_id");

-- CreateIndex
CREATE INDEX "hatch_records_farm_id_batch_id_idx" ON "hatch_records"("farm_id", "batch_id");

-- CreateIndex
CREATE INDEX "lot_events_farm_id_lot_id_idx" ON "lot_events"("farm_id", "lot_id");

-- CreateIndex
CREATE INDEX "lot_events_farm_id_batch_id_idx" ON "lot_events"("farm_id", "batch_id");

-- CreateIndex
CREATE INDEX "customers_farm_id_channel_id_idx" ON "customers"("farm_id", "channel_id");

-- CreateIndex
CREATE INDEX "price_list_items_farm_id_breed_id_idx" ON "price_list_items"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "price_list_items_farm_id_age_bracket_id_idx" ON "price_list_items"("farm_id", "age_bracket_id");

-- CreateIndex
CREATE INDEX "orders_farm_id_customer_id_idx" ON "orders"("farm_id", "customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_farm_id_code_key" ON "orders"("farm_id", "code");

-- CreateIndex
CREATE INDEX "order_lines_farm_id_order_id_idx" ON "order_lines"("farm_id", "order_id");

-- CreateIndex
CREATE INDEX "order_lines_farm_id_breed_id_idx" ON "order_lines"("farm_id", "breed_id");

-- CreateIndex
CREATE INDEX "order_lines_farm_id_age_bracket_id_idx" ON "order_lines"("farm_id", "age_bracket_id");

-- CreateIndex
CREATE INDEX "deliveries_farm_id_order_id_idx" ON "deliveries"("farm_id", "order_id");

-- CreateIndex
CREATE INDEX "delivery_lines_farm_id_delivery_id_idx" ON "delivery_lines"("farm_id", "delivery_id");

-- CreateIndex
CREATE INDEX "delivery_lines_farm_id_order_line_id_idx" ON "delivery_lines"("farm_id", "order_line_id");

-- CreateIndex
CREATE INDEX "delivery_lines_farm_id_lot_id_idx" ON "delivery_lines"("farm_id", "lot_id");

-- CreateIndex
CREATE INDEX "payments_farm_id_customer_id_idx" ON "payments"("farm_id", "customer_id");

-- CreateIndex
CREATE INDEX "payments_farm_id_order_id_idx" ON "payments"("farm_id", "order_id");

-- CreateIndex
CREATE INDEX "payments_farm_id_method_id_idx" ON "payments"("farm_id", "method_id");

-- CreateIndex
CREATE INDEX "stock_items_farm_id_idx" ON "stock_items"("farm_id");

-- CreateIndex
CREATE INDEX "recurring_expenses_farm_id_idx" ON "recurring_expenses"("farm_id");

-- CreateIndex
CREATE INDEX "expenses_farm_id_recurring_id_idx" ON "expenses"("farm_id", "recurring_id");

-- CreateIndex
CREATE INDEX "expenses_farm_id_stock_item_id_idx" ON "expenses"("farm_id", "stock_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_farm_id_recurring_id_period_key" ON "expenses"("farm_id", "recurring_id", "period");

-- CreateIndex
CREATE INDEX "stock_movements_farm_id_item_id_idx" ON "stock_movements"("farm_id", "item_id");

-- CreateIndex
CREATE INDEX "stock_movements_farm_id_expense_id_idx" ON "stock_movements"("farm_id", "expense_id");

-- CreateIndex
CREATE INDEX "health_episodes_farm_id_idx" ON "health_episodes"("farm_id");

-- CreateIndex
CREATE INDEX "treatments_farm_id_episode_id_idx" ON "treatments"("farm_id", "episode_id");

-- CreateIndex
CREATE INDEX "vaccinations_farm_id_lot_id_idx" ON "vaccinations"("farm_id", "lot_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_channels" ADD CONSTRAINT "customer_channels_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "age_brackets" ADD CONSTRAINT "age_brackets_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeds" ADD CONSTRAINT "breeds_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "housings" ADD CONSTRAINT "housings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeding_groups" ADD CONSTRAINT "breeding_groups_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeding_groups" ADD CONSTRAINT "breeding_groups_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rearing_lots" ADD CONSTRAINT "rearing_lots_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rearing_lots" ADD CONSTRAINT "rearing_lots_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rearing_lots" ADD CONSTRAINT "rearing_lots_housing_id_fkey" FOREIGN KEY ("housing_id") REFERENCES "housings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rearing_lots" ADD CONSTRAINT "rearing_lots_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_events" ADD CONSTRAINT "animal_events_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_events" ADD CONSTRAINT "animal_events_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeder_assignments" ADD CONSTRAINT "breeder_assignments_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeder_assignments" ADD CONSTRAINT "breeder_assignments_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeder_assignments" ADD CONSTRAINT "breeder_assignments_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "breeding_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_lots" ADD CONSTRAINT "egg_lots_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_lots" ADD CONSTRAINT "egg_lots_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_lots" ADD CONSTRAINT "egg_lots_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "breeding_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_collections" ADD CONSTRAINT "egg_collections_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_collections" ADD CONSTRAINT "egg_collections_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "breeding_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_collections" ADD CONSTRAINT "egg_collections_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_collections" ADD CONSTRAINT "egg_collections_egg_lot_id_fkey" FOREIGN KEY ("egg_lot_id") REFERENCES "egg_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "egg_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incubators" ADD CONSTRAINT "incubators_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turning_checks" ADD CONSTRAINT "turning_checks_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turning_checks" ADD CONSTRAINT "turning_checks_incubator_id_fkey" FOREIGN KEY ("incubator_id") REFERENCES "incubators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incubation_batches" ADD CONSTRAINT "incubation_batches_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incubation_batches" ADD CONSTRAINT "incubation_batches_incubator_id_fkey" FOREIGN KEY ("incubator_id") REFERENCES "incubators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incubation_batches" ADD CONSTRAINT "incubation_batches_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_sources" ADD CONSTRAINT "batch_sources_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_sources" ADD CONSTRAINT "batch_sources_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "incubation_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_sources" ADD CONSTRAINT "batch_sources_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "egg_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candlings" ADD CONSTRAINT "candlings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candlings" ADD CONSTRAINT "candlings_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "incubation_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_removals" ADD CONSTRAINT "egg_removals_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_removals" ADD CONSTRAINT "egg_removals_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "incubation_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hatch_records" ADD CONSTRAINT "hatch_records_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hatch_records" ADD CONSTRAINT "hatch_records_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "incubation_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lot_events" ADD CONSTRAINT "lot_events_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lot_events" ADD CONSTRAINT "lot_events_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lot_events" ADD CONSTRAINT "lot_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "incubation_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "customer_channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_age_bracket_id_fkey" FOREIGN KEY ("age_bracket_id") REFERENCES "age_brackets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_breed_id_fkey" FOREIGN KEY ("breed_id") REFERENCES "breeds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_age_bracket_id_fkey" FOREIGN KEY ("age_bracket_id") REFERENCES "age_brackets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_lines" ADD CONSTRAINT "delivery_lines_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_lines" ADD CONSTRAINT "delivery_lines_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_lines" ADD CONSTRAINT "delivery_lines_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_lines" ADD CONSTRAINT "delivery_lines_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_id_fkey" FOREIGN KEY ("method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recurring_id_fkey" FOREIGN KEY ("recurring_id") REFERENCES "recurring_expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_stock_item_id_fkey" FOREIGN KEY ("stock_item_id") REFERENCES "stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_episodes" ADD CONSTRAINT "health_episodes_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_episode_id_fkey" FOREIGN KEY ("episode_id") REFERENCES "health_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccinations" ADD CONSTRAINT "vaccinations_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccinations" ADD CONSTRAINT "vaccinations_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Contraintes métier (C-B-3, R-C-4, R-T-3) — ajoutées à la main, revues.
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "egg_collections"
  ADD CONSTRAINT "egg_collections_qty_ck" CHECK ("collected" >= 0 AND "damaged" >= 0 AND "damaged" <= "collected"),
  ADD CONSTRAINT "egg_collections_available_ck" CHECK ("available" >= 0 AND "available" <= "collected" - "damaged");
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_qty_ck" CHECK ("quantity" > 0);
ALTER TABLE "incubators"
  ADD CONSTRAINT "incubators_capacity_ck" CHECK ("capacity" > 0 AND "turns_per_day" >= 0),
  ADD CONSTRAINT "incubators_present_ck" CHECK ("present" >= 0);
ALTER TABLE "incubation_batches" ADD CONSTRAINT "incubation_batches_qty_ck" CHECK ("quantity" > 0 AND "present" >= 0 AND "present" <= "quantity");
ALTER TABLE "batch_sources" ADD CONSTRAINT "batch_sources_qty_ck" CHECK ("quantity" > 0 AND "age_days" >= 0);
ALTER TABLE "candlings" ADD CONSTRAINT "candlings_sum_ck" CHECK ("examined" >= 0 AND "fertile" >= 0 AND "clear" >= 0 AND "dead" >= 0 AND "doubtful" >= 0 AND "fertile" + "clear" + "dead" + "doubtful" = "examined");
ALTER TABLE "egg_removals" ADD CONSTRAINT "egg_removals_qty_ck" CHECK ("quantity" > 0 AND "day" >= 0);
ALTER TABLE "hatch_records" ADD CONSTRAINT "hatch_records_qty_ck" CHECK ("alive" >= 0 AND "weak" >= 0 AND "dead_at_hatch" >= 0);
ALTER TABLE "housings" ADD CONSTRAINT "housings_capacity_ck" CHECK ("capacity" > 0);
ALTER TABLE "rearing_lots" ADD CONSTRAINT "rearing_lots_count_ck" CHECK ("initial_count" >= 0 AND "current_count" >= 0);
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_price_ck" CHECK ("unit_price_minor" >= 0);
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_qty_ck" CHECK ("quantity" > 0 AND "unit_price_minor" >= 0);
ALTER TABLE "delivery_lines" ADD CONSTRAINT "delivery_lines_qty_ck" CHECK ("quantity" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_ck" CHECK ("amount_minor" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_ck" CHECK ("amount_minor" >= 0);
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_ck" CHECK ("amount_minor" >= 0 AND "day_of_month" BETWEEN 1 AND 28);
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_qty_ck" CHECK ("quantity" >= 0 AND "threshold" >= 0);
ALTER TABLE "users" ADD CONSTRAINT "users_login_ck" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- Un animal n'est que dans un groupe à la fois (R-C-4).
ALTER TABLE "breeder_assignments" ADD CONSTRAINT "breeder_assignments_no_overlap"
  EXCLUDE USING gist ("animal_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&);

-- Journal append-only : aucune modification ni suppression (C-B-8, SEC-17).
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs est en ajout seul';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
