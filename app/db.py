"""Neon/Postgres connection and migration boundary.

The application uses psycopg's pool with short timeouts suitable for Neon
serverless cold starts. SQL is kept in migrations and all runtime values are
passed as parameters; credentials are read only from environment-backed
settings and are never included in logs or API responses.
"""

from __future__ import annotations

import time
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, TypeVar


T = TypeVar("T")
MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"


def _job_summary(job: dict[str, Any]) -> dict[str, Any]:
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "mode": job["mode"],
        "stats": job.get("stats", {}),
        "warnings": job.get("warnings", []),
    }


class DatabaseUnavailable(RuntimeError):
    """Raised when the configured database cannot be reached."""


def _test_database_allowed(url: str) -> bool:
    from urllib.parse import urlsplit

    database = urlsplit(url).path.rsplit("/", 1)[-1].split("?", 1)[0].lower()
    return "test" in database


class PostgresStore:
    """Thin transaction boundary over a psycopg connection pool."""

    def __init__(self, url: str, *, min_size: int = 1, max_size: int = 4, test_mode: bool = False) -> None:
        if test_mode and not _test_database_allowed(url):
            raise ValueError("TEST_DATABASE_URL must identify a database containing 'test'")
        self.url = url
        self.min_size = min_size
        self.max_size = max_size
        self._pool: Any = None

    def _ensure_pool(self) -> Any:
        if self._pool is None:
            try:
                from psycopg_pool import ConnectionPool
            except ImportError as exc:  # pragma: no cover - deployment dependency
                raise DatabaseUnavailable("psycopg pool is unavailable") from exc
            self._pool = ConnectionPool(
                conninfo=self.url,
                min_size=self.min_size,
                max_size=self.max_size,
                timeout=5,
                kwargs={"connect_timeout": 5},
                open=False,
            )
            self._pool.open(wait=True, timeout=5)
        return self._pool

    def close(self) -> None:
        if self._pool is not None:
            self._pool.close()
            self._pool = None

    def run(self, operation: Callable[[Any], T], *, retry: bool = True) -> T:
        pool = self._ensure_pool()
        try:
            with pool.connection() as connection:
                result = operation(connection)
                connection.commit()
                return result
        except Exception as exc:
            try:
                from psycopg import OperationalError
            except ImportError:
                raise
            if not retry or not isinstance(exc, OperationalError):
                raise
            self.close()
            time.sleep(0.05)
            return self.run(operation, retry=False)

    def health(self) -> str:
        try:
            self.run(lambda connection: connection.execute("SELECT 1").fetchone(), retry=True)
        except Exception:
            return "down"
        return "ok"

    def migrate(self) -> None:
        sql_files = sorted(MIGRATIONS.glob("*.sql"))
        if not sql_files:
            return

        def apply(connection: Any) -> None:
            for path in sql_files:
                connection.execute(path.read_text(encoding="utf-8"))

        self.run(apply)

    def save_job(self, job: dict[str, Any]) -> None:
        job_id = job["job_id"]
        owner = job.get("owner_user_id")
        mode = job.get("mode", "quick")
        status = job.get("status", "planned")
        expires = datetime.now(timezone.utc) + timedelta(days=14 if owner else 1)
        source = job.get("source", {}) or {}
        source_kind = source.get("kind", "paste") if source.get("kind", "paste") in {"paste", "zip", "github"} else "paste"
        source_label = source.get("label", "pasted.py")
        total = len(job.get("pipeline", {})) or job.get("stats", {}).get("symbols", 0)
        done = job.get("progress_done", total if status in {"done", "done_degraded", "complete"} else 0)

        def insert(connection: Any) -> None:
            connection.execute(
                """
                INSERT INTO jobs (id, owner_user_id, client_hash, source_kind,
                    source_ref, source_label, mode, status, stage, total, done, expires_at, result)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status,
                    stage = EXCLUDED.stage, done = EXCLUDED.done,
                    result = EXCLUDED.result
                """,
                (
                    job_id,
                    owner,
                    job.get("client_hash", "server"),
                    source_kind,
                    source.get("commit_sha"),
                    source_label,
                    mode,
                    status,
                    job.get("stage", status),
                    total,
                    done,
                    expires,
                    json.dumps(job),
                ),
            )

        self.run(insert)

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        def fetch(connection: Any) -> dict[str, Any] | None:
            row = connection.execute(
                "SELECT result FROM jobs WHERE id = %s AND expires_at > now()",
                (job_id,),
            ).fetchone()
            if not row:
                return None
            value = row[0]
            return value if isinstance(value, dict) else json.loads(value)

        return self.run(fetch)

    def delete_job(self, job_id: str) -> None:
        self.run(lambda connection: connection.execute("DELETE FROM jobs WHERE id = %s", (job_id,)))

    def list_jobs(self, owner_user_id: str, limit: int, offset: int) -> list[dict[str, Any]]:
        def fetch(connection: Any) -> list[dict[str, Any]]:
            rows = connection.execute(
                "SELECT result FROM jobs WHERE owner_user_id = %s ORDER BY created_at DESC LIMIT %s OFFSET %s",
                (owner_user_id, limit, offset),
            ).fetchall()
            return [row[0] if isinstance(row[0], dict) else json.loads(row[0]) for row in rows]

        return self.run(fetch)

    def export_user_data(self, owner_user_id: str) -> dict[str, Any]:
        return {"jobs": self.list_jobs(owner_user_id, 1000, 0), "audit": []}

    def erase_user_data(self, owner_user_id: str) -> None:
        def erase(connection: Any) -> None:
            connection.execute("DELETE FROM jobs WHERE owner_user_id = %s", (owner_user_id,))
            connection.execute("DELETE FROM user_usage WHERE user_id = %s", (owner_user_id,))
            connection.execute("INSERT INTO audit_log (owner_user_id, action, metadata) VALUES (%s, %s, %s)", (owner_user_id, "erase_data", json.dumps({"retained": "minimal audit record"})))

        self.run(erase)

    def record_audit(self, actor: str, action: str, target: str | None, detail: dict[str, Any]) -> None:
        self.run(lambda connection: connection.execute("INSERT INTO audit_log (owner_user_id, action, job_id, metadata) VALUES (%s, %s, %s, %s)", (actor, action, target, json.dumps(detail))))

    def record_llm_call(self, event: dict[str, Any]) -> None:
        self.run(lambda connection: connection.execute(
            "INSERT INTO llm_calls (ts, provider, model, latency_ms, tokens, cost_usd, outcome, cache_hit, job_id) VALUES (to_timestamp(%s), %s, %s, %s, %s, %s, %s, %s, %s)",
            (event["ts"], event["provider"], event.get("model"), event["latency_ms"], event["tokens"], event["cost_usd"], event["outcome"], event["cache_hit"], event.get("job_id")),
        ))

    def metrics_snapshot(self) -> dict[str, Any]:
        def read(connection: Any) -> dict[str, Any]:
            calls = connection.execute("SELECT provider, tokens, cost_usd, latency_ms, outcome, cache_hit FROM llm_calls WHERE ts >= now() - interval '24 hours'").fetchall()
            jobs = connection.execute("SELECT status, done, degraded_count FROM jobs WHERE created_at >= now() - interval '24 hours'").fetchall()
            provider_mix: dict[str, int] = {}
            for row in calls:
                provider_mix[row[0]] = provider_mix.get(row[0], 0) + 1
            total = len(jobs)
            degraded = sum(1 for row in jobs if (row[2] or 0) > 0)
            errors = sum(1 for row in jobs if row[0] in {"failed", "error"})
            return {"window": "24h", "jobs": total, "cache_hit_ratio": sum(1 for row in calls if row[5]) / len(calls) if calls else 0.0, "provider_mix": provider_mix, "latency_ms": {"p50": 0, "p95": 0}, "degraded_share": degraded / total if total else 0.0, "error_rate": errors / total if total else 0.0, "cost_estimate_usd": float(sum(row[2] or 0 for row in calls))}
        return self.run(read)

    def consume_rate_limit(self, client_key: str, *, capacity: float = 60.0, refill_per_second: float = 1.0, cost: float = 1.0) -> tuple[bool, int, int, int]:
        """Consume a token from the Neon-backed bucket in one transaction."""
        def consume(connection: Any) -> tuple[bool, int, int, int]:
            connection.execute("INSERT INTO rate_limits (client_key, tokens, updated_at) VALUES (%s, %s, now()) ON CONFLICT (client_key) DO NOTHING", (client_key, capacity))
            row = connection.execute("SELECT tokens, updated_at FROM rate_limits WHERE client_key = %s FOR UPDATE", (client_key,)).fetchone()
            if row is None:
                raise DatabaseUnavailable("rate-limit bucket could not be created")
            available = min(capacity, float(row[0]) + max(0.0, (datetime.now(timezone.utc) - row[1]).total_seconds()) * refill_per_second)
            allowed = available >= cost
            remaining_tokens = available - cost if allowed else available
            connection.execute("UPDATE rate_limits SET tokens = %s, updated_at = now() WHERE client_key = %s", (remaining_tokens, client_key))
            remaining = max(0, int(remaining_tokens))
            reset = int(time.time() + max(0.0, (cost - remaining_tokens) / refill_per_second))
            return allowed, int(capacity), remaining, reset
        return self.run(consume)

    def consume_daily_quota(self, user_id: str, limit: int, *, day: Any = None) -> bool:
        usage_day = day or datetime.now(timezone.utc).date()
        def consume(connection: Any) -> bool:
            row = connection.execute("""
                INSERT INTO user_usage (user_id, day, standard_jobs) VALUES (%s, %s, 1)
                ON CONFLICT (user_id, day) DO UPDATE SET standard_jobs = user_usage.standard_jobs + 1
                WHERE user_usage.standard_jobs < %s RETURNING standard_jobs
            """, (user_id, usage_day, limit)).fetchone()
            return row is not None
        return self.run(consume)

    def daily_quota(self, user_id: str, limit: int, *, day: Any = None) -> dict[str, int]:
        usage_day = day or datetime.now(timezone.utc).date()
        def read(connection: Any) -> dict[str, int]:
            row = connection.execute("SELECT standard_jobs FROM user_usage WHERE user_id = %s AND day = %s", (user_id, usage_day)).fetchone()
            used = int(row[0]) if row else 0
            return {"standard_jobs_remaining_today": max(0, limit - used), "limit": limit}
        return self.run(read)

class InMemoryStore:
    """Deterministic local storage used when DATABASE_URL is not configured."""

    def __init__(self) -> None:
        self.jobs: dict[str, dict[str, Any]] = {}
        self.audit: list[dict[str, Any]] = []
        self.llm_calls: list[dict[str, Any]] = []

    def health(self) -> str:
        return "ok"

    def save_job(self, job: dict[str, Any]) -> None:
        self.jobs[job["job_id"]] = job

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        return self.jobs.get(job_id)

    def delete_job(self, job_id: str) -> None:
        self.jobs.pop(job_id, None)

    def list_jobs(self, owner_user_id: str, limit: int, offset: int) -> list[dict[str, Any]]:
        jobs = [job for job in self.jobs.values() if job.get("owner_user_id") == owner_user_id]
        return [_job_summary(job) for job in sorted(jobs, key=lambda item: item["job_id"], reverse=True)[offset : offset + limit]]

    def export_user_data(self, owner_user_id: str) -> dict[str, Any]:
        return {"jobs": self.list_jobs(owner_user_id, 1000, 0), "audit": [item for item in self.audit if item.get("actor") == owner_user_id]}

    def erase_user_data(self, owner_user_id: str) -> None:
        for job_id in [job_id for job_id, job in self.jobs.items() if job.get("owner_user_id") == owner_user_id]:
            del self.jobs[job_id]
        self.audit.append({"actor": owner_user_id, "action": "erase_data", "target": None, "detail": {"retained": "minimal audit record"}})

    def record_audit(self, actor: str, action: str, target: str | None, detail: dict[str, Any]) -> None:
        self.audit.append({"actor": actor, "action": action, "target": target, "detail": detail})

    def consume_rate_limit(self, client_key: str, **kwargs: Any) -> tuple[bool, int, int, int]:
        raise NotImplementedError

    def consume_daily_quota(self, user_id: str, limit: int, *, day: Any = None) -> bool:
        raise NotImplementedError

    def daily_quota(self, user_id: str, limit: int, *, day: Any = None) -> dict[str, int]:
        raise NotImplementedError

    def record_llm_call(self, event: dict[str, Any]) -> None:
        self.llm_calls.append(dict(event))

    def close(self) -> None:
        return None


def create_store(settings: Any) -> PostgresStore | InMemoryStore:
    if settings.database_url:
        return PostgresStore(settings.database_url)
    return InMemoryStore()


__all__ = ["DatabaseUnavailable", "InMemoryStore", "PostgresStore", "create_store"]
