-- Align the deployed table with the frozen API status enum while retaining
-- legacy values so existing rows can be read during a rolling migration.
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_status_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_status_check CHECK (
    status IN ('planned', 'generating', 'assembling', 'done', 'done_degraded',
               'failed', 'cancelled', 'queued', 'running', 'complete', 'expired')
);

CREATE INDEX IF NOT EXISTS jobs_status_stage_idx ON jobs(status, stage);
