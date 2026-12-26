-- Photos d'annonces dans un stockage de fichiers (R-PA-14) : une photo est dans la base ou dans le stockage, jamais nulle part.
ALTER TABLE "ad_photos" ADD COLUMN "storage_key" TEXT, ALTER COLUMN "data" DROP NOT NULL;
ALTER TABLE "ad_photos" ADD CONSTRAINT "ad_photos_somewhere" CHECK ("data" IS NOT NULL OR "storage_key" IS NOT NULL);
