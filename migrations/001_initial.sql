CREATE TABLE IF NOT EXISTS jobs (
    id uuid PRIMARY KEY,
    owner_user_id text,
    client_hash text NOT NULL,
    source_kind text NOT NULL CHECK (source_kind IN ('paste', 'zip', 'github')),
    source_ref text,
    source_label text,
    mode text NOT NULL CHECK (mode IN ('quick', 'standard', 'ai')),
    status text NOT NULL CHECK (status IN ('queued', 'running', 'complete', 'failed', 'expired')),
    stage text NOT NULL DEFAULT 'created',
    total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
    done integer NOT NULL DEFAULT 0 CHECK (done >= 0),
    cache_hits integer NOT NULL DEFAULT 0 CHECK (cache_hits >= 0),
    degraded_count integer NOT NULL DEFAULT 0 CHECK (degraded_count >= 0),
    redaction_count integer NOT NULL DEFAULT 0 CHECK (redaction_count >= 0),
    commit_sha text,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    version integer NOT NULL DEFAULT 0,
    result jsonb
);

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS result jsonb;

CREATE TABLE IF NOT EXISTS symbols (
    id text NOT NULL,
    job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    kind text NOT NULL,
    qualified_name text NOT NULL,
    file text NOT NULL,
    start_line integer NOT NULL,
    end_line integer NOT NULL,
    facts jsonb NOT NULL DEFAULT '{}'::jsonb,
    doc jsonb,
    PRIMARY KEY (job_id, id)
);

CREATE TABLE IF NOT EXISTS edges (
    job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    source text NOT NULL,
    target text NOT NULL,
    type text NOT NULL,
    confidence text NOT NULL,
    PRIMARY KEY (job_id, source, target, type)
);

CREATE TABLE IF NOT EXISTS audit_log (
    id bigserial PRIMARY KEY,
    owner_user_id text,
    action text NOT NULL,
    job_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS user_usage (
    user_id text NOT NULL,
    day date NOT NULL,
    standard_jobs integer NOT NULL DEFAULT 0 CHECK (standard_jobs >= 0),
    PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
    owner_user_id text,
    key text NOT NULL,
    job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_user_id, key)
);

CREATE INDEX IF NOT EXISTS jobs_owner_created_idx ON jobs(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS jobs_expires_idx ON jobs(expires_at);
CREATE INDEX IF NOT EXISTS symbols_job_level_idx ON symbols(job_id, kind);
CREATE INDEX IF NOT EXISTS edges_job_source_idx ON edges(job_id, source);
CREATE INDEX IF NOT EXISTS edges_job_target_idx ON edges(job_id, target);
