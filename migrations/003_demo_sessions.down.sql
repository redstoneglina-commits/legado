-- 003_demo_sessions.down.sql
-- Reversão da tabela de sessões do modo demonstração

DROP INDEX IF EXISTS idx_demo_sessions_updated_at;
DROP TABLE IF EXISTS demo_sessions;

