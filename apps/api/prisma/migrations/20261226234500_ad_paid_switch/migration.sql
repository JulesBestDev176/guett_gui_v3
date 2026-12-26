-- Lancement gratuit : la plateforme allume le paiement quand elle le décide.
-- AlterTable
ALTER TABLE "ad_settings" ADD COLUMN "paid" BOOLEAN NOT NULL DEFAULT false;
