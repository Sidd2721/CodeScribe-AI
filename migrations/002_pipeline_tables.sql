ALTER TABLE symbols ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 0;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS rank double precision NOT NULL DEFAULT 0;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS src_hash text;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS cache_key text;
ALTER TABLE symbols ADD COLUMN IF NOT EXISTS grounding_score real;

CREATE TABLE IF NOT EXISTS doc_cache (
    cache_key text PRIMARY KEY,
    doc jsonb NOT NULL,
    provider text NOT NULL,
    model text,
    prompt_version text NOT NULL,
    grounding_score real,
    tokens integer NOT NULL DEFAULT 0,
    cost_usd numeric NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS provider_usage (
    provider text NOT NULL,
    day date NOT NULL,
    requests integer NOT NULL DEFAULT 0,
    tokens integer NOT NULL DEFAULT 0,
    failures integer NOT NULL DEFAULT 0,
    PRIMARY KEY (provider, day)
);

CREATE TABLE IF NOT EXISTS rate_limits (
    client_key text PRIMARY KEY,
    tokens double precision NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS llm_calls (
    id bigserial PRIMARY KEY,
    ts timestamptz NOT NULL DEFAULT now(),
    provider text NOT NULL,
    model text,
    latency_ms integer NOT NULL DEFAULT 0,
    tokens integer NOT NULL DEFAULT 0,
    cost_usd numeric NOT NULL DEFAULT 0,
    outcome text NOT NULL,
    cache_hit boolean NOT NULL DEFAULT false,
    job_id uuid REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS symbols_job_level_status_idx ON symbols(job_id, level, status);
CREATE INDEX IF NOT EXISTS llm_calls_ts_idx ON llm_calls(ts);
CREATE INDEX IF NOT EXISTS idempotency_keys_created_idx ON idempotency_keys(created_at);
