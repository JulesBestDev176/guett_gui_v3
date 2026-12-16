BEGIN;

-- Le groupe existe dès l’insertion de la race, quelle que soit son origine.
CREATE FUNCTION ensure_breeder_pool_for_breed() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO breeder_pools (farm_id, breed_id, created_by, updated_by)
  VALUES (NEW.farm_id, NEW.id, NEW.created_by, NEW.created_by)
  ON CONFLICT (farm_id, breed_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER breeds_create_breeder_pool
AFTER INSERT ON breeds
FOR EACH ROW EXECUTE FUNCTION ensure_breeder_pool_for_breed();

-- Complète les élevages existants sans toucher aux effectifs ni à l’historique.
INSERT INTO breeder_pools (farm_id, breed_id, created_by, updated_by)
SELECT farm_id, id, created_by, created_by FROM breeds
ON CONFLICT (farm_id, breed_id) DO NOTHING;

COMMIT;
