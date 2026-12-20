-- Diagnostic en lecture seule pour la migration 20261216050000_reprise_croissance_l0.
BEGIN READ ONLY;

WITH matching_farms AS (
  SELECT id, name
  FROM farms WHERE lower(btrim(name)) = 'guett gui' AND NOT is_demo
), matching_breeds AS (
  SELECT b.id, b.farm_id, b.name FROM breeds b
  JOIN matching_farms f ON f.id = b.farm_id
  WHERE lower(btrim(b.name)) = 'goliath'
), matching_lots AS (
  SELECT l.code, l.status, l.hatched_on, l.sex, l.current_count,
    EXISTS (
      SELECT 1 FROM lot_events e
      WHERE e.farm_id = l.farm_id AND e.lot_id = l.id AND e.type = 'TRANSFER_IN'
        AND e.detail = 'Reprise L0 du 25 novembre 2026 · conservés pour croissance'
    ) AS reprise_identifiee
  FROM rearing_lots l
  JOIN matching_breeds b ON b.farm_id = l.farm_id
  WHERE (l.breed_id = b.id AND l.hatched_on = DATE '2026-11-25')
     OR l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
)
SELECT
  (SELECT max(finished_at) FROM "_prisma_migrations"
    WHERE migration_name = '20261216050000_reprise_croissance_l0'
      AND rolled_back_at IS NULL) AS migration_terminee_le,
  (SELECT count(*) FROM matching_farms) AS elevages_correspondants,
  (SELECT count(*) FROM matching_breeds) AS races_correspondantes,
  (SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.code), '[]'::jsonb)
    FROM matching_lots l) AS lots_correspondants;

COMMIT;
