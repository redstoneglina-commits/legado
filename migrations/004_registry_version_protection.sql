-- 004_registry_version_protection.sql
-- Impede exclusão física de versões históricas de registro de beneficiários

CREATE OR REPLACE FUNCTION prevent_registry_version_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'registry_versions history cannot be deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_registry_versions_no_delete
  BEFORE DELETE ON registry_versions
  FOR EACH ROW
  EXECUTE FUNCTION prevent_registry_version_delete();

