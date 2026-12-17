BEGIN;

CREATE TABLE cash_contributions (
  id UUID PRIMARY KEY,
  farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  member_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  date DATE NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  note TEXT,
  historical BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cash_contributions_farm_id_date_idx ON cash_contributions(farm_id, date);

COMMIT;
