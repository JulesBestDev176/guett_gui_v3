-- Reprise ciblée du relevé Guett Gui. Sans effet sur les autres élevages.
-- Inclut uniquement les cinq sujets dont le lot, la date et la conservation sont confirmés.
BEGIN;

DO $reprise$
DECLARE
  target_farm uuid;
  target_breed uuid;
  target_lot uuid;
  imported_lots integer;
  cohort record;
BEGIN
  SELECT (array_agg(id))[1] INTO target_farm
  FROM farms
  WHERE lower(btrim(name)) = 'guett gui' AND NOT is_demo
  HAVING count(*) = 1;
  IF target_farm IS NULL THEN
    RAISE NOTICE 'Reprise ignorée : élevage Guett Gui absent ou ambigu.';
    RETURN;
  END IF;

  SELECT (array_agg(id))[1] INTO target_breed
  FROM breeds
  WHERE farm_id = target_farm AND lower(btrim(name)) = 'goliath'
  HAVING count(*) = 1;
  IF target_breed IS NULL THEN
    RAISE NOTICE 'Reprise ignorée : race Goliath absente ou ambiguë.';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(target_farm::text || ':reprise-l0-2026-11-25', 0));

  SELECT count(*) INTO imported_lots
  FROM rearing_lots
  WHERE farm_id = target_farm
    AND code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
    AND breed_id = target_breed AND hatched_on = DATE '2026-11-25'
    AND EXISTS (
      SELECT 1 FROM lot_events
      WHERE farm_id = target_farm AND lot_id = rearing_lots.id
        AND type = 'TRANSFER_IN' AND detail = 'Reprise L0 du 25 novembre 2026 · conservés pour croissance'
    );

  IF imported_lots = 2 THEN
    RAISE NOTICE 'La reprise des cinq sujets a déjà été appliquée.';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM rearing_lots
    WHERE farm_id = target_farm AND (
      (breed_id = target_breed AND hatched_on = DATE '2026-11-25')
      OR code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
    )
  ) THEN
    RAISE NOTICE 'Reprise ignorée : un lot existe déjà pour cette date ou ce code. Vérifier le rapprochement.';
    RETURN;
  END IF;

  FOR cohort IN
    SELECT * FROM (VALUES
      ('REPRISE-L0-20261125-F', 'FEMALE'::"LotSex", 4),
      ('REPRISE-L0-20261125-M', 'MALE'::"LotSex", 1)
    ) AS rows(code, sex, quantity)
  LOOP
    target_lot := gen_random_uuid();
    INSERT INTO rearing_lots
      (id, farm_id, code, breed_id, hatched_on, sex, goal, status, initial_count, current_count)
    VALUES
      (target_lot, target_farm, cohort.code, target_breed, DATE '2026-11-25',
       cohort.sex, 'MIXED', 'ACTIVE', cohort.quantity, cohort.quantity);

    INSERT INTO lot_events (id, farm_id, lot_id, date, type, quantity, detail)
    VALUES
      (gen_random_uuid(), target_farm, target_lot, DATE '2026-11-25', 'TRANSFER_IN',
       cohort.quantity, 'Reprise L0 du 25 novembre 2026 · conservés pour croissance');

    INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, reason, changes, route)
    VALUES
      (gen_random_uuid(), target_farm, 'RearingLot', target_lot, 'CREATE',
       'a repris un lot de sujets conservés pour la croissance', 'Reprise du relevé historique L0',
       '[]'::jsonb, '/lots/' || target_lot::text);
  END LOOP;
END;
$reprise$;

COMMIT;
