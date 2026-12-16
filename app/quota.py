"""Quota policy interface used by auth and job routes."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from threading import Lock
from typing import Any


class QuotaService:
    """Small deterministic counter; Postgres-backed counters can replace it."""

    def __init__(self, settings: Any) -> None:
        self.settings = settings
        self._counts: defaultdict[tuple[str, date], int] = defaultdict(int)
        self._anonymous_counts: defaultdict[tuple[str, date], int] = defaultdict(int)
        self._lock = Lock()

    def get_quota(self, ctx: Any) -> dict[str, int]:
        if not getattr(ctx, "signed_in", False) or not getattr(ctx, "user_id", None):
            return {"standard_jobs_remaining_today": 0, "limit": 0}
        key = (str(ctx.user_id), date.today())
        store = self._store()
        if store is not None and store.__class__.__name__ == "PostgresStore":
            return store.daily_quota(str(ctx.user_id), self.settings.user_daily_standard_jobs)
        with self._lock:
            used = self._counts[key]
        limit = self.settings.user_daily_standard_jobs
        return {"standard_jobs_remaining_today": max(0, limit - used), "limit": limit}

    def consume_standard_job(self, ctx: Any) -> bool:
        if not getattr(ctx, "signed_in", False) or not getattr(ctx, "user_id", None):
            return False
        store = self._store()
        if store is not None and store.__class__.__name__ == "PostgresStore":
            return store.consume_daily_quota(str(ctx.user_id), self.settings.user_daily_standard_jobs)
        key = (str(ctx.user_id), date.today())
        with self._lock:
            if self._counts[key] >= self.settings.user_daily_standard_jobs:
                return False
            self._counts[key] += 1
        return True

    def consume_anonymous_quick_job(self, client_key: str) -> bool:
        scoped_key = f"anon:{client_key}"
        store = self._store()
        if store is not None and store.__class__.__name__ == "PostgresStore":
            return store.consume_daily_quota(scoped_key, self.settings.anon_daily_quick_jobs)
        key = (scoped_key, date.today())
        with self._lock:
            if self._anonymous_counts[key] >= self.settings.anon_daily_quick_jobs:
                return False
            self._anonymous_counts[key] += 1
        return True

    def _store(self) -> Any:
        try:
            from flask import current_app
            return current_app.extensions.get("codescribe_store")
        except RuntimeError:
            return None


def get_quota(ctx: Any) -> dict[str, int]:
    """Compatibility function for the auth blueprint and later job routes."""

    from flask import current_app

    service = current_app.extensions.get("codescribe_quota")
    if service is None:
        return {"standard_jobs_remaining_today": 0, "limit": 0}
    return service.get_quota(ctx)


__all__ = ["QuotaService", "get_quota"]
