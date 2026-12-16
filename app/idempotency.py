"""Idempotency-key semantics with body-hash conflict detection."""

from __future__ import annotations

import hashlib
import json
import time
from threading import Lock
from typing import Any


class IdempotencyConflict(ValueError):
    pass


class IdempotencyStore:
    def __init__(self) -> None:
        self._items: dict[tuple[str, str], dict[str, Any]] = {}
        self._lock = Lock()

    @staticmethod
    def body_hash(body: Any) -> str:
        return hashlib.sha256(json.dumps(body, sort_keys=True, separators=(",", ":")).encode()).hexdigest()

    def begin(self, scope: str, key: str, body: Any) -> dict[str, Any] | None:
        request_hash = self.body_hash(body)
        with self._lock:
            existing = self._items.get((scope, key))
            if existing:
                if existing["request_hash"] != request_hash:
                    raise IdempotencyConflict("idempotency key was reused with a different request body")
                return dict(existing)
            self._items[(scope, key)] = {"request_hash": request_hash, "complete": False}
            return None

    def complete(self, scope: str, key: str, body: Any, status_code: int) -> None:
        with self._lock:
            item = self._items[(scope, key)]
            item.update({"body": body, "status_code": status_code, "complete": True})

    def abort(self, scope: str, key: str) -> None:
        with self._lock:
            item = self._items.get((scope, key))
            if item and not item.get("complete"):
                self._items.pop((scope, key), None)

    def wait(self, scope: str, key: str, timeout: float = 2.0) -> dict[str, Any] | None:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            with self._lock:
                item = self._items.get((scope, key))
                if item and item.get("complete"):
                    return dict(item)
            time.sleep(0.005)
        return None
