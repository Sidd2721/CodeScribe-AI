-- Enforce the normalized pipeline states used by the lease worker.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'symbols_status_check'
          AND conrelid = 'symbols'::regclass
    ) THEN
        ALTER TABLE symbols ADD CONSTRAINT symbols_status_check
            CHECK (status IN ('pending', 'leased', 'done', 'failed'));
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'jobs_stage_check'
          AND conrelid = 'jobs'::regclass
    ) THEN
        ALTER TABLE jobs ADD CONSTRAINT jobs_stage_check
            CHECK (stage IN ('created', 'ingest', 'analyze', 'graph', 'generate', 'verify', 'assemble'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS symbols_active_lease_idx
    ON symbols (status, locked_until)
    WHERE status = 'leased';
