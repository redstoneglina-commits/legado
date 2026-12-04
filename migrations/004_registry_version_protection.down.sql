-- 004_registry_version_protection.down.sql
-- Reversão da proteção contra exclusão em registry_versions

DROP TRIGGER IF EXISTS trg_registry_versions_no_delete ON registry_versions;
DROP FUNCTION IF EXISTS prevent_registry_version_delete();

