ALTER TABLE events ADD COLUMN IF NOT EXISTS location_poi_id uuid REFERENCES map_pois(id) ON DELETE SET NULL;
--> statement-breakpoint
UPDATE events e SET location_poi_id = p.id FROM map_pois p WHERE p.event_id = e.id;
--> statement-breakpoint
UPDATE map_pois p SET label = e.title, event_id = NULL FROM events e WHERE p.event_id = e.id;
