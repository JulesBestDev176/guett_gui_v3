-- Correction des libellés importés. Les références d’origine sont conservées.
BEGIN;

WITH confirmed_target AS (
  SELECT l.farm_id, l.breed_id
  FROM rearing_lots l
  JOIN farms f ON f.id = l.farm_id
  WHERE NOT f.is_demo
    AND f.currency_code = 'XOF'
    AND l.hatched_on = DATE '2026-11-25'
    AND l.code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
  GROUP BY l.farm_id, l.breed_id
  HAVING count(*) = 2
), translations(ref, original, translated) AS (
  VALUES
    ('C-001', 'Saco de alimento · Espèces', 'Sac d’aliment · Espèces'),
    ('C-002', 'Compra 2 Ponedoras · Espèces', 'Achat de deux poules pondeuses · Espèces'),
    ('C-003', 'Transporte animales · Espèces', 'Transport des animaux · Espèces'),
    ('C-004', 'Saco de alimento iniciación · Espèces', 'Sac d’aliment de démarrage · Espèces'),
    ('C-005', '25 kg alimento iniciación · Espèces', '25 kg d’aliment de démarrage · Espèces'),
    ('C-006', '1 Sac de Litiére · Espèces', 'Un sac de litière · Espèces'),
    ('C-018', 'Achat Poussin (pour l´offrir) · Espèces', 'Achat d’un poussin à offrir · Espèces')
), updated AS (
  UPDATE expenses e
  SET description = '[DAKAR ' || t.ref || '] ' || t.translated,
      updated_at = CURRENT_TIMESTAMP,
      version = e.version + 1
  FROM confirmed_target f CROSS JOIN translations t
  WHERE (SELECT count(*) FROM confirmed_target) = 1
    AND e.farm_id = f.farm_id
    AND e.description = '[DAKAR ' || t.ref || '] ' || t.original
  RETURNING e.id, e.farm_id, e.description, '[DAKAR ' || t.ref || '] ' || t.original AS previous_description
)
INSERT INTO audit_logs (id, farm_id, entity_type, entity_id, action, summary, changes, route)
SELECT gen_random_uuid(), farm_id, 'Expense', id, 'UPDATE',
       'a traduit le libellé d’une dépense historique',
       jsonb_build_array(jsonb_build_object('field', 'description', 'before', previous_description, 'after', description)),
       '/argent'
FROM updated;

COMMIT;
