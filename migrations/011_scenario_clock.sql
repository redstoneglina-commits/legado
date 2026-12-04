-- Public control plane: clocks for each scenario are independent.
ALTER TABLE demo_instances ADD COLUMN IF NOT EXISTS clock_offset_hours INTEGER NOT NULL DEFAULT 0 CHECK (clock_offset_hours BETWEEN 0 AND 8760);
-- Preserve the clock previously shared by already existing scenarios during the upgrade.
UPDATE demo_instances i SET clock_offset_hours=s.clock_offset_hours FROM demo_sessions s WHERE s.id=i.session_id;
