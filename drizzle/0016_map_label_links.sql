ALTER TABLE map_pois ADD COLUMN IF NOT EXISTS link_intel_id uuid REFERENCES intel_entries(id) ON DELETE SET NULL;
