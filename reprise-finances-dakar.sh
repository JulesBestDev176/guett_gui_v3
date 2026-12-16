#!/bin/sh
(
  set -eu
  : "${POSTGRES_USER:?Ouvre le terminal du conteneur PostgreSQL}"
  : "${POSTGRES_DB:?Ouvre le terminal du conteneur PostgreSQL}"
  psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'DAKAR_SQL'
-- Données réelles datées de 09.01_Goliath_Gestion Financère.
-- Pas d’écriture de stock, de caisse redondante ni d’attribution de payeur.
BEGIN;

DO $dakar$
DECLARE
  target RECORD;
  entry RECORD;
  expense_id UUID;
  walk_in_id UUID;
  method_id UUID;
  sale_id UUID;
  line_id UUID;
  shipment_id UUID;
BEGIN
  SELECT l.farm_id, l.breed_id INTO target
  FROM rearing_lots l
  JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo AND f.currency_code = 'XOF'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
    AND l.hatched_on = DATE '2026-11-25'
  GROUP BY l.farm_id, l.breed_id
  HAVING count(*) = 2;

  IF NOT FOUND THEN
    RAISE NOTICE 'Reprise Dakar ignorée : élevage cible absent.';
    RETURN;
  END IF;

  IF (SELECT count(*) FROM (
    SELECT l.farm_id, l.breed_id FROM rearing_lots l JOIN farms f ON f.id = l.farm_id
    WHERE NOT f.is_demo AND f.currency_code = 'XOF'
      AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
      AND l.hatched_on = DATE '2026-11-25'
    GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2
  ) targets) <> 1 THEN
    RAISE NOTICE 'Reprise Dakar ignorée : élevage cible ambigu.';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(target.farm_id::text || ':reprise-finances-dakar-2026', 0));

  FOR entry IN SELECT * FROM (VALUES
    ('C-001', DATE '2026-09-08', 'FEED', 18000, 'Saco de alimento · Espèces'),
    ('C-002', DATE '2026-10-11', 'BREEDERS', 9000, 'Compra 2 Ponedoras · Espèces'),
    ('C-003', DATE '2026-10-11', 'TRANSPORT', 500, 'Transporte animales · Espèces'),
    ('C-004', DATE '2026-10-11', 'FEED', 10000, 'Saco de alimento iniciación · Espèces'),
    ('C-005', DATE '2026-10-11', 'FEED', 9500, '25 kg alimento iniciación · Espèces'),
    ('C-006', DATE '2026-10-17', 'OTHER', 2500, '1 Sac de Litiére · Espèces'),
    ('C-008', DATE '2026-11-04', 'FEED', 4800, 'Alimentations · Espèces'),
    ('C-009', DATE '2026-11-06', 'TRANSPORT', 300, 'Transport vente 5 poulets · Espèces'),
    ('C-010', DATE '2026-11-13', 'OTHER', 2680, 'Promotion Compte TikTok · Mobile money'),
    ('C-011', DATE '2026-11-15', 'FEED', 9000, 'Demi Sac Démarrage · Espèces'),
    ('C-012', DATE '2026-11-15', 'OTHER', 2500, 'Sac Litière · Espèces'),
    ('C-013', DATE '2026-11-15', 'TRANSPORT', 500, 'Transport · Espèces'),
    ('C-014', DATE '2026-11-15', 'VITAMINS', 3000, 'Sachet Amine · Espèces'),
    ('C-015', DATE '2026-11-15', 'MEDICINE', 2000, 'Tilaxode · Espèces'),
    ('C-016', DATE '2026-11-15', 'VACCINES', 2500, 'Vaccin Gumboro · Espèces'),
    ('C-017', DATE '2026-11-16', 'OTHER', 1900, 'Promotion Compte TikTok · Espèces'),
    ('C-018', DATE '2026-11-29', 'OTHER', 1000, 'Achat Poussin (pour l´offrir) · Espèces'),
    ('C-019', DATE '2026-11-29', 'OTHER', 4000, 'Achat Poussins · Espèces'),
    ('C-020', DATE '2026-11-29', 'OTHER', 1000, 'Puce · Espèces'),
    ('C-021', DATE '2026-11-29', 'OTHER', 1300, 'Promotion Compte TikTok · Mobile money')
  ) AS v(ref, booked_on, category, amount, description)
  LOOP
    IF EXISTS (
      SELECT 1 FROM expenses e WHERE e.farm_id = target.farm_id AND (
        e.description LIKE '[DAKAR ' || entry.ref || ']%'
        OR (e.date = entry.booked_on AND e.category = entry.category AND e.amount_minor = entry.amount
            AND e.status = 'CONFIRMED' AND coalesce(e.description, '') NOT LIKE '[DAKAR %')
      )
    ) THEN
      RAISE NOTICE 'Dépense % déjà présente ou à rapprocher.', entry.ref;
      CONTINUE;
    END IF;
    expense_id := gen_random_uuid();
    INSERT INTO expenses (id, farm_id, date, category, amount_minor, description, status)
    VALUES (expense_id, target.farm_id, entry.booked_on, entry.category, entry.amount,
            '[DAKAR ' || entry.ref || '] ' || entry.description, 'CONFIRMED');
    INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
    VALUES (gen_random_uuid(), target.farm_id, 'Expense', expense_id, 'CREATE',
            'a repris la dépense historique ' || entry.ref, '[]'::jsonb, '/argent');
  END LOOP;

  FOR entry IN SELECT * FROM (VALUES
    ('V-001', DATE '2026-10-11', 10, 1000),
    ('V-002', DATE '2026-11-06', 5, 3000),
    ('V-005', DATE '2026-11-14', 8, 2000),
    ('V-006', DATE '2026-11-14', 2, 5000),
    ('V-007', DATE '2026-11-15', 10, 1000),
    ('V-008', DATE '2026-11-29', 10, 1000)
  ) AS v(ref, booked_on, quantity, unit_price)
  LOOP
    IF EXISTS (
      SELECT 1 FROM orders o WHERE o.farm_id = target.farm_id AND o.code = 'DAKAR-' || entry.ref
    ) OR EXISTS (
      SELECT 1 FROM payments p WHERE p.farm_id = target.farm_id AND p.date = entry.booked_on
        AND p.amount_minor = entry.quantity * entry.unit_price AND p.cancelled_at IS NULL
        AND coalesce(p.reference, '') NOT LIKE 'DAKAR-%'
    ) THEN
      RAISE NOTICE 'Vente % déjà présente ou à rapprocher.', entry.ref;
      CONTINUE;
    END IF;

    IF walk_in_id IS NULL THEN
      SELECT id INTO walk_in_id FROM customers
      WHERE farm_id = target.farm_id AND name = 'Client de passage' AND phone IS NULL AND NOT anonymized
      ORDER BY created_at, id LIMIT 1;
      IF walk_in_id IS NULL THEN
        walk_in_id := gen_random_uuid();
        INSERT INTO customers (id, farm_id, name) VALUES (walk_in_id, target.farm_id, 'Client de passage');
      END IF;
      INSERT INTO payment_methods (id, farm_id, code, label, active)
      VALUES (gen_random_uuid(), target.farm_id, 'REPRISE_DAKAR', 'Non renseigné (reprise)', false)
      ON CONFLICT (farm_id, code) DO NOTHING;
      SELECT id INTO STRICT method_id FROM payment_methods
      WHERE farm_id = target.farm_id AND code = 'REPRISE_DAKAR';
    END IF;

    sale_id := gen_random_uuid();
    line_id := gen_random_uuid();
    shipment_id := gen_random_uuid();
    INSERT INTO orders (id, farm_id, code, customer_id, status, wanted_on, notes, quick_sale, created_at)
    VALUES (sale_id, target.farm_id, 'DAKAR-' || entry.ref, walk_in_id, 'DELIVERED',
            entry.booked_on, 'Reprise historique · client et lot source non renseignés', false,
            (entry.booked_on::timestamp + interval '12 hours') AT TIME ZONE 'UTC');
    INSERT INTO order_lines (id, farm_id, order_id, breed_id, product, quantity, unit_price_minor)
    VALUES (line_id, target.farm_id, sale_id, target.breed_id, 'BIRD', entry.quantity, entry.unit_price);
    INSERT INTO deliveries (id, farm_id, order_id, date)
    VALUES (shipment_id, target.farm_id, sale_id, entry.booked_on);
    INSERT INTO delivery_lines (id, farm_id, delivery_id, order_line_id, quantity)
    VALUES (gen_random_uuid(), target.farm_id, shipment_id, line_id, entry.quantity);
    INSERT INTO payments (id, farm_id, customer_id, order_id, date, amount_minor, method_id, reference)
    VALUES (gen_random_uuid(), target.farm_id, walk_in_id, sale_id, entry.booked_on,
            entry.quantity * entry.unit_price, method_id, 'DAKAR-' || entry.ref);
    INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
    VALUES (gen_random_uuid(), target.farm_id, 'Order', sale_id, 'CREATE',
            'a repris la vente historique ' || entry.ref, '[]'::jsonb, '/ventes/commandes/' || sale_id::text);
  END LOOP;
END;
$dakar$;

COMMIT;
WITH cible AS (
  SELECT l.farm_id FROM rearing_lots l
  JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo AND f.currency_code = 'XOF'
    AND l.hatched_on = DATE '2026-11-25'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
  GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2
)
SELECT 'Dépenses reprises' AS type, count(*) AS lignes, coalesce(sum(amount_minor), 0) AS fcfa
FROM expenses WHERE farm_id IN (SELECT farm_id FROM cible) AND description LIKE '[DAKAR C-%'
UNION ALL
SELECT 'Ventes encaissées reprises', count(*), coalesce(sum(amount_minor), 0)
FROM payments WHERE farm_id IN (SELECT farm_id FROM cible)
  AND reference LIKE 'DAKAR-V-%' AND cancelled_at IS NULL;
DAKAR_SQL
)
