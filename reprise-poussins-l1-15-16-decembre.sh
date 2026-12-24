(
  set -eu
  : "${POSTGRES_USER:?Ouvre le terminal du conteneur PostgreSQL}"
  : "${POSTGRES_DB:?Ouvre le terminal du conteneur PostgreSQL}"
  psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

DO $lots$
DECLARE
  cible record;
  releve record;
  lot uuid;
  detail_reprise constant text := 'Reprise L1 · sujets confirmés présents, éclosion déjà comptée dans l’historique';
BEGIN
  SELECT l.farm_id, l.breed_id INTO STRICT cible
  FROM rearing_lots l JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo AND f.currency_code = 'XOF'
    AND l.hatched_on = DATE '2026-11-25'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
  GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2;

  PERFORM pg_advisory_xact_lock(hashtextextended(cible.farm_id::text || ':reprise-l1-decembre-2026', 0));

  FOR releve IN SELECT * FROM (VALUES
    ('REPRISE-L1-20261215', DATE '2026-12-15', 1),
    ('REPRISE-L1-20261216', DATE '2026-12-16', 3)
  ) AS v(code, date_eclosion, effectif)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM historical_hatches h
      WHERE h.farm_id = cible.farm_id AND h.breed_id = cible.breed_id
        AND h.source = 'L1' AND h.hatched_on = releve.date_eclosion
        AND h.hatched = releve.effectif AND h.deaths = 0
    ) THEN
      RAISE EXCEPTION 'Le relevé L1 du % ne correspond pas. Aucun ajout effectué.', releve.date_eclosion;
    END IF;

    IF EXISTS (
      SELECT 1 FROM rearing_lots l JOIN lot_events e ON e.lot_id = l.id AND e.farm_id = l.farm_id
      WHERE l.farm_id = cible.farm_id AND l.breed_id = cible.breed_id
        AND l.code = releve.code AND l.hatched_on = releve.date_eclosion
        AND e.type = 'TRANSFER_IN' AND e.detail = detail_reprise AND e.quantity = releve.effectif
    ) THEN
      RAISE NOTICE 'Lot % déjà repris, effectif actuel conservé.', releve.code;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM rearing_lots l WHERE l.farm_id = cible.farm_id AND (
        l.code = releve.code OR (l.breed_id = cible.breed_id AND l.hatched_on = releve.date_eclosion)
      )
    ) THEN
      RAISE EXCEPTION 'Un lot existe déjà au %. Il faut le rapprocher avant de relancer.', releve.date_eclosion;
    END IF;

    lot := gen_random_uuid();
    INSERT INTO rearing_lots (id, farm_id, code, breed_id, hatched_on, sex, goal, status, initial_count, current_count)
    VALUES (lot, cible.farm_id, releve.code, cible.breed_id, releve.date_eclosion, 'MIXED', 'MIXED', 'ACTIVE',
            releve.effectif, releve.effectif);
    INSERT INTO lot_events (id, farm_id, lot_id, date, type, quantity, detail)
    VALUES (gen_random_uuid(), cible.farm_id, lot, releve.date_eclosion, 'TRANSFER_IN', releve.effectif, detail_reprise);
    INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
    VALUES (gen_random_uuid(), cible.farm_id, 'RearingLot', lot, 'CREATE',
            'a repris les poussins L1 encore présents', '[]'::jsonb, '/lots/' || lot::text);
  END LOOP;
END;
$lots$;

COMMIT;

SELECT l.code, l.hatched_on AS date_eclosion, l.current_count AS presents
FROM rearing_lots l
WHERE l.code IN ('REPRISE-L1-20261215', 'REPRISE-L1-20261216')
  AND EXISTS (SELECT 1 FROM lot_events e WHERE e.lot_id = l.id AND e.farm_id = l.farm_id
             AND e.detail = 'Reprise L1 · sujets confirmés présents, éclosion déjà comptée dans l’historique')
ORDER BY l.hatched_on;
SQL
)
