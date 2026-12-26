-- Site d'annonces (ADR 0016). Ajout seul : l'ancienne version de l'API continue de fonctionner, les tables de la boutique restent.

-- CreateEnum
CREATE TYPE "AdDecision" AS ENUM ('OPEN', 'SOLD', 'WITHDRAWN', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AdPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REFUSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AdReportReason" AS ENUM ('SCAM', 'UNAVAILABLE', 'WRONG', 'FORBIDDEN', 'OTHER');

-- CreateEnum
CREATE TYPE "AdMessageStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "PhoneCodePurpose" ADD VALUE 'AD';

-- CreateTable
CREATE TABLE "classified_ads" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "phone_verified_at" TIMESTAMPTZ(3),
    "request_key" TEXT NOT NULL,
    "category_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "about" TEXT NOT NULL DEFAULT '',
    "price_minor" INTEGER NOT NULL,
    "region" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "search" TEXT NOT NULL DEFAULT '',
    "decision" "AdDecision" NOT NULL DEFAULT 'OPEN',
    "decision_reason" TEXT,
    "sold_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),
    "ends_on" DATE,
    "views" INTEGER NOT NULL DEFAULT 0,
    "contacts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "classified_ads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_photos" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "ad_id" UUID,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_payments" (
    "id" UUID NOT NULL,
    "ad_id" UUID NOT NULL,
    "months" INTEGER NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "request_key" TEXT NOT NULL,
    "status" "AdPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "starts_on" DATE,
    "ends_on" DATE,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "decided_by" UUID,

    CONSTRAINT "ad_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_reports" (
    "id" UUID NOT NULL,
    "ad_id" UUID NOT NULL,
    "reason" "AdReportReason" NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handled_at" TIMESTAMPTZ(3),
    "handled_by" UUID,

    CONSTRAINT "ad_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_events" (
    "id" UUID NOT NULL,
    "ad_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "by_user_id" UUID,

    CONSTRAINT "ad_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_messages" (
    "id" UUID NOT NULL,
    "ad_id" UUID NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "AdMessageStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),

    CONSTRAINT "ad_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocked_phones" (
    "phone" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "blocked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blocked_by" UUID,
    "lifted_at" TIMESTAMPTZ(3),
    "lifted_by" UUID,

    CONSTRAINT "blocked_phones_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "ad_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "monthly_minor" INTEGER NOT NULL,
    "durations" JSONB NOT NULL,
    "payment_phone" TEXT,
    "payment_info" TEXT NOT NULL DEFAULT '',
    "contact_phone" TEXT,
    "photos_max" INTEGER NOT NULL,
    "reminder_days" INTEGER NOT NULL,
    "sold_days" INTEGER NOT NULL,
    "site_url" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ad_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "classified_ads_number_key" ON "classified_ads"("number");

-- CreateIndex
CREATE INDEX "classified_ads_decision_ends_on_published_at_idx" ON "classified_ads"("decision", "ends_on", "published_at");

-- CreateIndex
CREATE INDEX "classified_ads_category_code_idx" ON "classified_ads"("category_code");

-- CreateIndex
CREATE UNIQUE INDEX "classified_ads_phone_request_key_key" ON "classified_ads"("phone", "request_key");

-- CreateIndex
CREATE INDEX "ad_photos_ad_id_idx" ON "ad_photos"("ad_id");

-- CreateIndex
CREATE INDEX "ad_photos_phone_created_at_idx" ON "ad_photos"("phone", "created_at");

-- CreateIndex
CREATE INDEX "ad_payments_ad_id_created_at_idx" ON "ad_payments"("ad_id", "created_at");

-- CreateIndex
CREATE INDEX "ad_payments_status_created_at_idx" ON "ad_payments"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ad_payments_ad_id_request_key_key" ON "ad_payments"("ad_id", "request_key");

-- CreateIndex
CREATE INDEX "ad_reports_ad_id_idx" ON "ad_reports"("ad_id");

-- CreateIndex
CREATE INDEX "ad_reports_handled_at_created_at_idx" ON "ad_reports"("handled_at", "created_at");

-- CreateIndex
CREATE INDEX "ad_events_ad_id_at_idx" ON "ad_events"("ad_id", "at");

-- CreateIndex
CREATE UNIQUE INDEX "ad_messages_dedupe_key_key" ON "ad_messages"("dedupe_key");

-- CreateIndex
CREATE INDEX "ad_messages_ad_id_idx" ON "ad_messages"("ad_id");

-- CreateIndex
CREATE INDEX "ad_messages_status_next_attempt_at_idx" ON "ad_messages"("status", "next_attempt_at");

-- AddForeignKey
ALTER TABLE "classified_ads" ADD CONSTRAINT "classified_ads_category_code_fkey" FOREIGN KEY ("category_code") REFERENCES "market_categories"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_photos" ADD CONSTRAINT "ad_photos_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "classified_ads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_payments" ADD CONSTRAINT "ad_payments_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "classified_ads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_reports" ADD CONSTRAINT "ad_reports_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "classified_ads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_events" ADD CONSTRAINT "ad_events_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "classified_ads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_messages" ADD CONSTRAINT "ad_messages_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "classified_ads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Références de quatre chiffres dès la première annonce.
ALTER SEQUENCE "classified_ads_number_seq" RESTART WITH 1001;

ALTER TABLE "ad_settings" ADD CONSTRAINT "ad_settings_single_row" CHECK ("id" = 1);

-- Départ : 1000 par mois, sans remise. Tout se change dans l'administration du site.
INSERT INTO "ad_settings" ("id", "monthly_minor", "durations", "photos_max", "reminder_days", "sold_days")
VALUES (1, 1000, '[{"months":1,"discountPercent":0},{"months":2,"discountPercent":0},{"months":3,"discountPercent":0},{"months":6,"discountPercent":0}]', 5, 3, 3);
