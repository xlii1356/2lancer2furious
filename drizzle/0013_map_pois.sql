CREATE TABLE IF NOT EXISTS map_pois (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text,
  x double precision NOT NULL,
  y double precision NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  intel_id uuid UNIQUE REFERENCES intel_entries(id) ON DELETE CASCADE,
  event_id uuid UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
