BEGIN;

CREATE TABLE historical_hatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT,
  breed_id UUID NOT NULL REFERENCES breeds(id) ON DELETE RESTRICT,
  hatched_on DATE NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  hatched INTEGER NOT NULL CHECK (hatched > 0),
  deaths INTEGER NOT NULL CHECK (deaths >= 0 AND deaths <= hatched),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (farm_id, breed_id, hatched_on, source)
);

-- Rattacher le relevé au groupe de lots déjà repris en production.
WITH confirmed_target AS (
  SELECT farm_id, breed_id
  FROM rearing_lots
  WHERE code IN ('REPRISE-L0-20261125-F', 'REPRISE-L0-20261125-M')
    AND hatched_on = DATE '2026-11-25'
  GROUP BY farm_id, breed_id
  HAVING count(*) = 2
)
INSERT INTO historical_hatches (farm_id, breed_id, hatched_on, source, hatched, deaths)
SELECT farm_id, breed_id, incoming.hatched_on, incoming.source, incoming.hatched, incoming.deaths
FROM confirmed_target
CROSS JOIN (VALUES
    (DATE '2026-09-01', '', 1, 0),
    (DATE '2026-09-02', '', 1, 0),
    (DATE '2026-09-03', '', 4, 0),
    (DATE '2026-09-04', '', 1, 0),
    (DATE '2026-09-05', '', 1, 0),
    (DATE '2026-09-06', '', 1, 0),
    (DATE '2026-09-07', '', 1, 0),
    (DATE '2026-09-08', '', 1, 0),
    (DATE '2026-09-18', '', 2, 0),
    (DATE '2026-09-19', '', 4, 0),
    (DATE '2026-09-21', '', 2, 0),
    (DATE '2026-09-22', '', 3, 0),
    (DATE '2026-09-24', '', 1, 0),
    (DATE '2026-09-25', '', 2, 0),
    (DATE '2026-09-26', '', 1, 0),
    (DATE '2026-09-28', '', 3, 0),
    (DATE '2026-09-29', '', 2, 0),
    (DATE '2026-09-30', '', 1, 0),
    (DATE '2026-10-01', '', 1, 0),
    (DATE '2026-10-03', '', 2, 0),
    (DATE '2026-10-05', '', 3, 0),
    (DATE '2026-10-06', '', 1, 0),
    (DATE '2026-11-25', 'L0', 6, 0),
    (DATE '2026-11-26', 'L0', 1, 0),
    (DATE '2026-11-29', 'L0', 3, 0),
    (DATE '2026-11-30', 'L0', 1, 0),
    (DATE '2026-12-02', 'L0', 3, 0),
    (DATE '2026-12-03', 'L0', 5, 1),
    (DATE '2026-12-04', 'L0', 2, 0),
    (DATE '2026-12-06', 'L0', 2, 0),
    (DATE '2026-12-07', 'L0', 2, 0),
    (DATE '2026-12-12', 'L1', 2, 0),
    (DATE '2026-12-15', 'L1', 1, 0),
    (DATE '2026-12-16', 'L1', 3, 0)
) AS incoming(hatched_on, source, hatched, deaths)
WHERE (SELECT count(*) FROM confirmed_target) = 1
ON CONFLICT (farm_id, breed_id, hatched_on, source) DO NOTHING;

COMMIT;
