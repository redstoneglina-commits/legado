-- Only the control table is removed. Session schemas must be removed explicitly
-- by the disposable-test cleanup command; production history is never erased here.
DROP TABLE IF EXISTS demo_instances;
ALTER TABLE demo_sessions DROP COLUMN IF EXISTS clock_offset_hours;
ALTER TABLE demo_sessions DROP COLUMN IF EXISTS starting_point;
