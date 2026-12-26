-- Prénom et nom de l'annonceur (R-PA-15). Vides sur les annonces déposées avant : ils se complètent à la prochaine modification.
ALTER TABLE "classified_ads" ADD COLUMN "first_name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "classified_ads" ADD COLUMN "last_name" TEXT NOT NULL DEFAULT '';
