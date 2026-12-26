-- Boutique en ligne (ADR 0015). Ajout seul : l'ancienne version de l'API continue de fonctionner.

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'BLOCKED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MarketOrderStatus" AS ENUM ('PLACED', 'CONFIRMED', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- AlterTable
ALTER TABLE "country_profiles" ADD COLUMN     "regions" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "farms" ADD COLUMN     "market_only" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "market_categories" (
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "art" TEXT NOT NULL,
    "sort" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "market_categories_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "shops" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner_name" TEXT NOT NULL,
    "search" TEXT NOT NULL DEFAULT '',
    "about" TEXT NOT NULL DEFAULT '',
    "region" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "art" TEXT NOT NULL,
    "country_code" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "payment_codes" TEXT[],
    "verified_at" TIMESTAMPTZ(3),
    "reviewed_at" TIMESTAMPTZ(3),
    "suspended_at" TIMESTAMPTZ(3),
    "suspend_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "fee_minor" INTEGER NOT NULL,
    "delay" TEXT NOT NULL DEFAULT '',
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "category_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "about" TEXT NOT NULL DEFAULT '',
    "search" TEXT NOT NULL DEFAULT '',
    "price_minor" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "art" TEXT NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "views" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_photos" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "listing_id" UUID,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,

    CONSTRAINT "listing_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_orders" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "checkout_key" TEXT NOT NULL,
    "buyer_id" UUID,
    "customer_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "note" TEXT,
    "payment_code" TEXT NOT NULL,
    "payment_label" TEXT NOT NULL,
    "zone_name" TEXT,
    "subtotal_minor" INTEGER NOT NULL,
    "fee_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "status" "MarketOrderStatus" NOT NULL DEFAULT 'PLACED',
    "cancel_reason" TEXT,
    "delivered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "market_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_order_lines" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "market_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_order_events" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "status" "MarketOrderStatus" NOT NULL,
    "by_buyer" BOOLEAN NOT NULL DEFAULT false,
    "actor_id" UUID,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "author_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buyer_profiles" (
    "user_id" UUID NOT NULL,
    "favorites" UUID[],
    "addresses" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buyer_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "market_messages" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handled_at" TIMESTAMPTZ(3),
    "handled_by" UUID,

    CONSTRAINT "market_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shops_farm_id_key" ON "shops"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "shops_slug_key" ON "shops"("slug");

-- CreateIndex
CREATE INDEX "shops_country_code_region_idx" ON "shops"("country_code", "region");

-- CreateIndex
CREATE INDEX "delivery_zones_shop_id_idx" ON "delivery_zones"("shop_id");

-- CreateIndex
CREATE INDEX "delivery_zones_farm_id_idx" ON "delivery_zones"("farm_id");

-- CreateIndex
CREATE INDEX "listings_shop_id_status_idx" ON "listings"("shop_id", "status");

-- CreateIndex
CREATE INDEX "listings_farm_id_idx" ON "listings"("farm_id");

-- CreateIndex
CREATE INDEX "listings_status_category_code_idx" ON "listings"("status", "category_code");

-- CreateIndex
CREATE INDEX "listing_photos_listing_id_idx" ON "listing_photos"("listing_id");

-- CreateIndex
CREATE INDEX "listing_photos_farm_id_idx" ON "listing_photos"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "market_orders_code_key" ON "market_orders"("code");

-- CreateIndex
CREATE INDEX "market_orders_farm_id_status_idx" ON "market_orders"("farm_id", "status");

-- CreateIndex
CREATE INDEX "market_orders_shop_id_created_at_idx" ON "market_orders"("shop_id", "created_at");

-- CreateIndex
CREATE INDEX "market_orders_buyer_id_idx" ON "market_orders"("buyer_id");

-- CreateIndex
CREATE UNIQUE INDEX "market_orders_checkout_key_shop_id_key" ON "market_orders"("checkout_key", "shop_id");

-- CreateIndex
CREATE INDEX "market_order_lines_order_id_idx" ON "market_order_lines"("order_id");

-- CreateIndex
CREATE INDEX "market_order_lines_listing_id_idx" ON "market_order_lines"("listing_id");

-- CreateIndex
CREATE INDEX "market_order_lines_farm_id_idx" ON "market_order_lines"("farm_id");

-- CreateIndex
CREATE INDEX "market_order_events_order_id_idx" ON "market_order_events"("order_id");

-- CreateIndex
CREATE INDEX "market_order_events_farm_id_idx" ON "market_order_events"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_order_id_key" ON "reviews"("order_id");

-- CreateIndex
CREATE INDEX "reviews_shop_id_created_at_idx" ON "reviews"("shop_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_farm_id_idx" ON "reviews"("farm_id");

-- CreateIndex
CREATE INDEX "market_messages_handled_at_created_at_idx" ON "market_messages"("handled_at", "created_at");

-- AddForeignKey
ALTER TABLE "shops" ADD CONSTRAINT "shops_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_category_code_fkey" FOREIGN KEY ("category_code") REFERENCES "market_categories"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_orders" ADD CONSTRAINT "market_orders_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_orders" ADD CONSTRAINT "market_orders_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_order_lines" ADD CONSTRAINT "market_order_lines_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_order_lines" ADD CONSTRAINT "market_order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "market_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_order_lines" ADD CONSTRAINT "market_order_lines_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_order_events" ADD CONSTRAINT "market_order_events_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_order_events" ADD CONSTRAINT "market_order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "market_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "market_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_profiles" ADD CONSTRAINT "buyer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Garde-fous
ALTER TABLE "listings" ADD CONSTRAINT "listings_stock_check" CHECK ("stock" >= 0);
ALTER TABLE "listings" ADD CONSTRAINT "listings_price_check" CHECK ("price_minor" >= 0);
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_fee_check" CHECK ("fee_minor" >= 0);
ALTER TABLE "market_order_lines" ADD CONSTRAINT "market_order_lines_quantity_check" CHECK ("quantity" >= 1);
ALTER TABLE "market_orders" ADD CONSTRAINT "market_orders_total_check" CHECK ("total_minor" = "subtotal_minor" + "fee_minor");
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

-- Codes de vérification envoyés par WhatsApp
CREATE TYPE "PhoneCodePurpose" AS ENUM ('REGISTER', 'RESET');
CREATE TABLE "phone_codes" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" "PhoneCodePurpose" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_codes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "phone_codes_phone_purpose_created_at_idx" ON "phone_codes"("phone", "purpose", "created_at");
