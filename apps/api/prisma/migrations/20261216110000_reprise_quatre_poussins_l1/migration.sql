-- Import des seuls sujets confirmés présents, avec contrôle de leur historique.
BEGIN;

DO $lots$
DECLARE
  cible record;
  releve record;
  lot uuid;
  detail_reprise constant text := 'Reprise L1 · sujets confirmés présents, éclosion déjà comptée dans l’historique';
BEGIN
  BEGIN
    SELECT l.farm_id, l.breed_id INTO STRICT cible
    FROM rearing_lots l JOIN farms f ON f.id = l.farm_id
    WHERE NOT f.is_demo AND f.currency_code = 'XOF'
      AND l.hatched_on = DATE '2026-11-25'
      AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
    GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2;
  EXCEPTION WHEN NO_DATA_FOUND OR TOO_MANY_ROWS THEN
    RAISE NOTICE 'Reprise L1 ignorée : élevage cible absent ou ambigu.';
    RETURN;
  END;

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
      RAISE NOTICE 'Reprise L1 ignorée le % : éclosion non rapprochée.', releve.date_eclosion;
      CONTINUE;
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
      RAISE NOTICE 'Reprise L1 ignorée le % : un lot existe déjà.', releve.date_eclosion;
      CONTINUE;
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
