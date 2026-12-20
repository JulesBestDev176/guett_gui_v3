-- La migration simplify_breeders a créé les types enum sans les affecter
-- aux colonnes correspondantes. Convertit les valeurs existantes en place.
BEGIN;

DO $$
DECLARE
  pools_exist boolean := to_regclass(format('%I.%I', current_schema(), 'breeder_pools')) IS NOT NULL;
  events_exist boolean := to_regclass(format('%I.%I', current_schema(), 'breeder_pool_events')) IS NOT NULL;
BEGIN
  IF pools_exist <> events_exist THEN
    RAISE EXCEPTION 'Schéma incomplet : breeder_pools et breeder_pool_events doivent exister ensemble';
  END IF;

  IF pools_exist THEN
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
  END IF;
END $$;

COMMIT;
