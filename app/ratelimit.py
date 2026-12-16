"""Atomic in-memory token bucket used until the Postgres bucket is enabled."""

from __future__ import annotations

import time
from dataclasses import dataclass
from threading import Lock


@dataclass
class _Bucket:
    tokens: float
    updated: float


class TokenBucketLimiter:
    def __init__(self, capacity: float = 60.0, refill_per_second: float = 1.0) -> None:
        self.capacity = capacity
        self.refill_per_second = refill_per_second
        self._buckets: dict[str, _Bucket] = {}
        self._lock = Lock()

    def consume(self, key: str, cost: float = 1.0, now: float | None = None) -> tuple[bool, int, int, int]:
        current = time.time() if now is None else now
        with self._lock:
            bucket = self._buckets.setdefault(key, _Bucket(self.capacity, current))
            bucket.tokens = min(self.capacity, bucket.tokens + max(0.0, current - bucket.updated) * self.refill_per_second)
            bucket.updated = current
            allowed = bucket.tokens >= cost
            if allowed:
                bucket.tokens -= cost
            remaining = max(0, int(bucket.tokens))
            wait = 0.0 if bucket.tokens >= cost else (1.0 if self.refill_per_second <= 0 else (cost - bucket.tokens) / self.refill_per_second)
            reset = int(current + wait)
            return allowed, int(self.capacity), remaining, reset


class PostgresTokenBucket:
    """Atomic token bucket backed by the jobs database connection boundary."""

    def __init__(self, store, *, capacity: float = 60.0, refill_per_second: float = 1.0) -> None:
        self.store = store
        self.capacity = capacity
        self.refill_per_second = refill_per_second

    def consume(self, key: str, cost: float = 1.0) -> tuple[bool, int, int, int]:
        if hasattr(self.store, "consume_rate_limit"):
            return self.store.consume_rate_limit(
                key,
                capacity=self.capacity,
                refill_per_second=self.refill_per_second,
                cost=cost,
            )
        raise RuntimeError("store does not provide an atomic rate-limit operation")
