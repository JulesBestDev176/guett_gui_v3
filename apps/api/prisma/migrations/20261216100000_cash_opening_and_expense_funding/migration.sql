BEGIN;

CREATE TYPE "ExpenseFunding" AS ENUM ('CASH', 'PERSONAL');
ALTER TABLE expenses ADD COLUMN funding "ExpenseFunding";

CREATE TABLE cash_openings (
  farm_id UUID PRIMARY KEY REFERENCES farms(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  date DATE NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
