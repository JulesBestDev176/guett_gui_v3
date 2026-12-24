(
  set -eu
  : "${POSTGRES_USER:?Ouvre le terminal PostgreSQL}"
  : "${POSTGRES_DB:?Ouvre le terminal PostgreSQL}"
  psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

DO $aliment$
DECLARE
  ferme uuid;
  depense uuid;
  article uuid;
  article_lie uuid;
  achat constant date := DATE '2026-12-07';
  ouverture constant date := DATE '2026-12-13';
  reference constant text := '[DAKAR C-024]';
  mention constant text := 'Sac ouvert le dimanche 13 décembre 2026';
BEGIN
  SELECT l.farm_id INTO STRICT ferme
  FROM rearing_lots l JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo AND f.currency_code = 'XOF'
    AND l.hatched_on = DATE '2026-11-25'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
  GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2;

  PERFORM pg_advisory_xact_lock(hashtextextended(ferme::text || ':reprise-finances-dakar-2026', 0));

  IF (SELECT count(*) FROM expenses WHERE farm_id = ferme AND description LIKE reference || '%') > 1 THEN
    RAISE EXCEPTION 'Plusieurs dépenses C-024 existent. Aucun changement effectué.';
  END IF;
  SELECT id, stock_item_id INTO depense, article_lie
  FROM expenses WHERE farm_id = ferme AND description LIKE reference || '%';

  IF depense IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM expenses
      WHERE id = depense AND date = achat AND amount_minor = 18500
        AND category = 'FEED' AND status = 'CONFIRMED'
    ) THEN
      RAISE EXCEPTION 'La dépense C-024 ne correspond pas au relevé. Aucun changement effectué.';
    END IF;
  ELSIF EXISTS (
    SELECT 1 FROM expenses
    WHERE farm_id = ferme AND date = achat AND amount_minor = 18500 AND category = 'FEED'
      AND status = 'CONFIRMED' AND coalesce(description, '') NOT LIKE '[DAKAR C-025]%'
  ) THEN
    RAISE EXCEPTION 'Un achat similaire à C-024 est déjà enregistré. Vérifie-le avant de relancer.';
  END IF;

  IF article_lie IS NOT NULL THEN
    SELECT id INTO STRICT article FROM stock_items
    WHERE id = article_lie AND farm_id = ferme AND kind = 'FEED' AND unit = 'BAG'
      AND regexp_replace(lower(name), '[^a-z0-9]', '', 'g') IN ('alimentcroissance', 'alimentdecroissance');
  ELSE
    IF (SELECT count(*) FROM stock_items WHERE farm_id = ferme AND kind = 'FEED' AND unit = 'BAG'
        AND regexp_replace(lower(name), '[^a-z0-9]', '', 'g') IN ('alimentcroissance', 'alimentdecroissance')) > 1 THEN
      RAISE EXCEPTION 'Plusieurs articles correspondent au sac de croissance. Aucun changement effectué.';
    END IF;
    SELECT id INTO article FROM stock_items WHERE farm_id = ferme AND kind = 'FEED' AND unit = 'BAG'
      AND regexp_replace(lower(name), '[^a-z0-9]', '', 'g') IN ('alimentcroissance', 'alimentdecroissance');
  END IF;
  IF article IS NULL THEN
    article := gen_random_uuid();
    INSERT INTO stock_items (id, farm_id, name, kind, unit, threshold, quantity)
    VALUES (article, ferme, 'Aliment de croissance', 'FEED', 'BAG', 0, 0);
  END IF;
  PERFORM id FROM stock_items WHERE id = article AND farm_id = ferme FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM stock_movements
    WHERE farm_id = ferme AND expense_id = depense AND item_id = article
      AND type = 'PURCHASE' AND quantity = 1 AND note = mention
  ) THEN
    RAISE NOTICE 'La dépense et le sac ouvert sont déjà enregistrés.';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM stock_movements WHERE farm_id = ferme AND expense_id = depense)
     OR EXISTS (
       SELECT 1 FROM stock_movements WHERE farm_id = ferme AND item_id = article
         AND type = 'PURCHASE' AND date IN (achat, ouverture)
         AND quantity = 1 AND cost_minor IS NOT DISTINCT FROM 18500
     ) THEN
    RAISE EXCEPTION 'Une entrée de stock similaire existe déjà. Aucun changement effectué.';
  END IF;

  IF depense IS NULL THEN
    depense := gen_random_uuid();
    INSERT INTO expenses (id, farm_id, date, category, amount_minor, description, status, stock_item_id)
    VALUES (depense, ferme, achat, 'FEED', 18500, reference || ' Sac d’aliment de croissance · ' || mention,
            'CONFIRMED', article);
  ELSE
    UPDATE expenses
    SET stock_item_id = article, description = description || ' · ' || mention,
        updated_at = CURRENT_TIMESTAMP, version = version + 1
    WHERE id = depense AND farm_id = ferme;
  END IF;

  UPDATE stock_items SET quantity = quantity + 1, updated_at = CURRENT_TIMESTAMP, version = version + 1
  WHERE id = article AND farm_id = ferme;
  INSERT INTO stock_movements (id, farm_id, item_id, expense_id, date, type, quantity, cost_minor, note)
  VALUES (gen_random_uuid(), ferme, article, depense, achat, 'PURCHASE', 1, 18500, mention);
  INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
  VALUES (gen_random_uuid(), ferme, 'Expense', depense, 'ACTION',
          'a repris la dépense et l’entrée du sac d’aliment de croissance', '[]'::jsonb, '/argent');
END;
$aliment$;

COMMIT;

SELECT e.description, e.date AS achete_le, e.amount_minor AS fcfa, m.quantity AS sacs_ajoutes, m.note
FROM expenses e
JOIN stock_movements m ON m.expense_id = e.id AND m.farm_id = e.farm_id
WHERE e.description LIKE '[DAKAR C-024]%' AND m.note = 'Sac ouvert le dimanche 13 décembre 2026';
SQL
)
