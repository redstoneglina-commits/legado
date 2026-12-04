DROP TABLE IF EXISTS workspace_tokens;
DROP TABLE IF EXISTS workspace_accounts;
ALTER TABLE demo_sessions DROP COLUMN IF EXISTS workspace_name;
