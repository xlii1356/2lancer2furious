-- Add date column to responses table
ALTER TABLE responses ADD COLUMN IF NOT EXISTS date text NOT NULL DEFAULT '';

-- Backfill existing responses with the event's first date
UPDATE responses r
SET date = (
  (e.event_dates->0)::text
)
FROM events e
WHERE r.event_id = e.id
  AND r.date = '';

-- Drop the old unique constraint (event + author)
ALTER TABLE responses DROP CONSTRAINT IF EXISTS responses_event_id_author_id_key;

-- Create new unique constraint (event + author + date)
ALTER TABLE responses ADD CONSTRAINT responses_event_id_author_id_date_key UNIQUE (event_id, author_id, date);
