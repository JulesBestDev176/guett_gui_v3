-- Abonnements par élevage et réglages de la plateforme (ADR 0014). Ajout seul : l'ancienne version de l'API continue de fonctionner.

-- CreateEnum
CREATE TYPE "SubscriptionKind" AS ENUM ('TRIAL', 'PAID', 'FREE');

-- CreateEnum
CREATE TYPE "SubscriptionEventType" AS ENUM ('TRIAL_STARTED', 'RENEWED', 'SEATS_CHANGED', 'OFFERED', 'SUSPENDED', 'RESUMED', 'PASSWORD_LINK');

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "kind" "SubscriptionKind" NOT NULL,
    "ends_on" DATE,
    "seats" INTEGER,
    "suspended_at" TIMESTAMPTZ(3),
    "suspend_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_events" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "type" "SubscriptionEventType" NOT NULL,
    "starts_on" DATE,
    "ends_on" DATE,
    "months" INTEGER,
    "seats" INTEGER,
    "amount_minor" INTEGER,
    "computed_minor" INTEGER,
    "currency_code" TEXT,
    "tariff" JSONB,
    "method_label" TEXT,
    "reference" TEXT,
    "paid_on" DATE,
    "note" TEXT,
    "before" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by" UUID,
    "cancel_reason" TEXT,

CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "trial_days" INTEGER NOT NULL,
    "grace_days" INTEGER NOT NULL,
    "reminder_days" INTEGER NOT NULL,
    "durations" JSONB NOT NULL,
    "payment_info" TEXT NOT NULL DEFAULT '',
    "contact_phone" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_tariffs" (
    "currency_code" TEXT NOT NULL,
    "base_minor" INTEGER NOT NULL,
    "per_seat_minor" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,

CONSTRAINT "platform_tariffs_pkey" PRIMARY KEY ("currency_code")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_farm_id_key" ON "subscriptions"("farm_id");

-- CreateIndex
CREATE INDEX "subscription_events_farm_id_created_at_idx" ON "subscription_events"("farm_id", "created_at");

-- CreateIndex
CREATE INDEX "subscription_events_paid_on_idx" ON "subscription_events"("paid_on");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Garde-fous
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_seats_check" CHECK ("seats" IS NULL OR "seats" >= 1);
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_ends_on_check" CHECK ("kind" = 'FREE' OR "ends_on" IS NOT NULL);
ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_amount_check" CHECK ("amount_minor" IS NULL OR "amount_minor" >= 0);
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "platform_tariffs" ADD CONSTRAINT "platform_tariffs_amounts_check" CHECK ("base_minor" >= 0 AND "per_seat_minor" >= 0);

-- Valeurs de départ, modifiables dans le tableau de bord.
INSERT INTO "platform_settings" ("id", "trial_days", "grace_days", "reminder_days", "durations")
VALUES (1, 30, 7, 7, '[{"months":1,"discountPercent":0},{"months":3,"discountPercent":0},{"months":6,"discountPercent":0},{"months":12,"discountPercent":0}]');

-- Les élevages déjà inscrits sont offerts, sans date de fin ni limite de places.
INSERT INTO "subscriptions" ("id", "farm_id", "kind") SELECT gen_random_uuid(), "id", 'FREE' FROM "farms";
