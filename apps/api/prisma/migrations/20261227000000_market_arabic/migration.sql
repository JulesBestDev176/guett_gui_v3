-- Site d'annonces en arabe : nom arabe des catégories et langue de chaque vendeur (R-PA-13).
ALTER TABLE "market_categories" ADD COLUMN "label_ar" TEXT NOT NULL DEFAULT '';
ALTER TABLE "classified_ads" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'fr';

-- Les catégories de départ existent déjà en production : le seed ne les change plus.
UPDATE "market_categories" AS c SET "label_ar" = n.name
FROM (VALUES ('POULTRY', 'دواجن'), ('CHICKS', 'كتاكيت'), ('EGGS', 'بيض'), ('SHEEP', 'أغنام'), ('GOATS', 'ماعز'), ('CATTLE', 'أبقار'), ('RABBITS', 'أرانب'), ('FEED', 'أعلاف'), ('EQUIPMENT', 'معدات الدواجن')) AS n(code, name)
WHERE c."code" = n.code;
