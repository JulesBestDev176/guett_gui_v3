(
  set -eu
  : "${POSTGRES_USER:?Ouvre le terminal PostgreSQL}"
  : "${POSTGRES_DB:?Ouvre le terminal PostgreSQL}"
  psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

DO $vente$
DECLARE
  cible record;
  client uuid;
  mode uuid;
  commande uuid := gen_random_uuid();
  ligne uuid := gen_random_uuid();
  livraison uuid := gen_random_uuid();
  ref constant text := 'REPRISE-V-20261214-01';
  jour constant date := DATE '2026-12-14';
BEGIN
  SELECT l.farm_id, l.breed_id INTO STRICT cible
  FROM rearing_lots l JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo AND f.currency_code = 'XOF'
    AND l.hatched_on = DATE '2026-11-25'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
  GROUP BY l.farm_id, l.breed_id HAVING count(*) = 2;

  PERFORM pg_advisory_xact_lock(hashtextextended(cible.farm_id::text || ':' || ref, 0));
  IF EXISTS (
    SELECT 1 FROM orders o JOIN payments p ON p.order_id = o.id AND p.farm_id = o.farm_id
    WHERE o.farm_id = cible.farm_id AND o.code = ref AND o.status = 'DELIVERED'
      AND p.reference = ref AND p.date = jour AND p.amount_minor = 11000 AND p.cancelled_at IS NULL
  ) THEN
    RAISE NOTICE 'Cette vente est déjà enregistrée.';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM payments WHERE farm_id = cible.farm_id AND date = jour
             AND amount_minor = 11000 AND cancelled_at IS NULL)
     OR EXISTS (SELECT 1 FROM orders WHERE farm_id = cible.farm_id AND code = ref) THEN
    RAISE EXCEPTION 'Une écriture similaire existe déjà. Vérifie-la avant de relancer.';
  END IF;

  -- Réutiliser le client générique et le moyen non renseigné de la reprise Dakar.
  SELECT o.customer_id, p.method_id INTO STRICT client, mode
  FROM orders o JOIN payments p ON p.order_id = o.id AND p.farm_id = o.farm_id
  WHERE o.farm_id = cible.farm_id AND o.code = 'DAKAR-V-001'
    AND p.reference = 'DAKAR-V-001';

  INSERT INTO orders (id, farm_id, code, customer_id, status, wanted_on, notes, created_at)
  VALUES (commande, cible.farm_id, ref, client, 'DELIVERED', jour,
          'Dernier lot d’éclosion selon le relevé. Les quatre derniers sujets sont exclus de cette vente. Lot source non lié.',
          (jour::timestamp + interval '12 hours') AT TIME ZONE 'UTC');
  INSERT INTO order_lines (id, farm_id, order_id, breed_id, product, quantity, unit_price_minor)
  VALUES (ligne, cible.farm_id, commande, cible.breed_id, 'BIRD', 11, 1000);
  INSERT INTO deliveries (id, farm_id, order_id, date)
  VALUES (livraison, cible.farm_id, commande, jour);
  INSERT INTO delivery_lines (id, farm_id, delivery_id, order_line_id, quantity)
  VALUES (gen_random_uuid(), cible.farm_id, livraison, ligne, 11);
  INSERT INTO payments (id, farm_id, customer_id, order_id, date, amount_minor, method_id, reference)
  VALUES (gen_random_uuid(), cible.farm_id, client, commande, jour, 11000, mode, ref);
  INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
  VALUES (gen_random_uuid(), cible.farm_id, 'Order', commande, 'CREATE',
          'a repris la vente du 14 décembre de onze poussins', '[]'::jsonb,
          '/ventes/commandes/' || commande::text);
END;
$vente$;

COMMIT;

SELECT o.code, o.wanted_on AS date, l.quantity AS poussins, l.unit_price_minor AS prix_unitaire_fcfa,
       p.amount_minor AS encaisse_fcfa
FROM orders o
JOIN order_lines l ON l.order_id = o.id AND l.farm_id = o.farm_id
JOIN payments p ON p.order_id = o.id AND p.farm_id = o.farm_id
WHERE o.code = 'REPRISE-V-20261214-01' AND p.reference = o.code AND p.cancelled_at IS NULL;
SQL
)
