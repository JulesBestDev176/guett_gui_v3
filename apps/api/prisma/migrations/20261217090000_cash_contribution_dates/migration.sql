BEGIN;

ALTER TABLE cash_contributions ALTER COLUMN date DROP NOT NULL;
ALTER TABLE cash_contributions ADD CONSTRAINT cash_contributions_date_required
  CHECK (historical OR date IS NOT NULL);

UPDATE cash_contributions
SET date = DATE '2026-10-08'
WHERE historical AND amount_minor = 40000
  AND note = 'Apport reçu avant l’achat des deux dernières femelles Goliath. Date du versement inconnue. Fonds utilisés pour les femelles et l’aliment.'
  AND farm_id IN (
    SELECT id FROM farms
    WHERE NOT is_demo AND currency_code = 'XOF'
      AND regexp_replace(lower(name), '[^a-z0-9]', '', 'g') IN ('guettegui', 'guettgui')
  );

UPDATE cash_contributions
SET date = NULL
WHERE historical AND amount_minor = 20000
  AND id = md5(farm_id::text || ':apport-historique-premier-achat-goliath-20000')::uuid;

COMMIT;
