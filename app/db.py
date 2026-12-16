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
        status = job.get("status", "queued")
        if status == "done":
            status = "complete"
        expires = datetime.now(timezone.utc) + timedelta(days=14 if owner else 1)

        def insert(connection: Any) -> None:
            connection.execute(
                """
                INSERT INTO jobs (id, owner_user_id, client_hash, source_kind,
                    source_label, mode, status, stage, total, done, expires_at, result)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status,
                    stage = EXCLUDED.stage, done = EXCLUDED.done,
                    result = EXCLUDED.result
                """,
                (
                    job_id,
                    owner,
                    job.get("client_hash", "server"),
                    "paste",
                    "pasted.py",
                    mode,
                    status,
                    status,
                    job.get("stats", {}).get("symbols", 0),
                    job.get("stats", {}).get("symbols", 0),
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
            return json.loads(row[0])

        return self.run(fetch)

    def delete_job(self, job_id: str) -> None:
        self.run(lambda connection: connection.execute("DELETE FROM jobs WHERE id = %s", (job_id,)))

    def list_jobs(self, owner_user_id: str, limit: int, offset: int) -> list[dict[str, Any]]:
        def fetch(connection: Any) -> list[dict[str, Any]]:
            rows = connection.execute(
                "SELECT result FROM jobs WHERE owner_user_id = %s ORDER BY created_at DESC LIMIT %s OFFSET %s",
                (owner_user_id, limit, offset),
            ).fetchall()
            return [json.loads(row[0]) for row in rows]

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


class InMemoryStore:
    """Deterministic local storage used when DATABASE_URL is not configured."""

    def __init__(self) -> None:
        self.jobs: dict[str, dict[str, Any]] = {}
        self.audit: list[dict[str, Any]] = []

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

    def close(self) -> None:
        return None


def create_store(settings: Any) -> PostgresStore | InMemoryStore:
    if settings.database_url:
        return PostgresStore(settings.database_url)
    return InMemoryStore()


__all__ = ["DatabaseUnavailable", "InMemoryStore", "PostgresStore", "create_store"]
