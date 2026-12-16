-- La migration simplify_breeders a créé les types enum sans les affecter
-- aux colonnes correspondantes. Convertit les valeurs existantes en place.
BEGIN;

ALTER TABLE "breeder_pools"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "breeder_pools"
  ALTER COLUMN "status" TYPE "BreederPoolStatus"
    USING ("status"::text::"BreederPoolStatus");

ALTER TABLE "breeder_pools"
  ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"BreederPoolStatus";

ALTER TABLE "breeder_pool_events"
  ALTER COLUMN "type" TYPE "BreederPoolEventType"
    USING ("type"::text::"BreederPoolEventType"),
  ALTER COLUMN "sex" TYPE "Sex"
    USING ("sex"::text::"Sex");

COMMIT;
