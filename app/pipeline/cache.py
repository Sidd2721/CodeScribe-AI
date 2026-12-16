"""Content-addressed in-memory documentation cache."""

from __future__ import annotations

import hashlib
import json
from threading import Lock
from typing import Any


def cache_key(source_hash: str, dependency_doc_hashes: list[str] | tuple[str, ...] = (), prompt_version: str = "1.0") -> str:
    value = {"source": source_hash, "dependencies": sorted(dependency_doc_hashes), "prompt_version": prompt_version}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


class DocumentCache:
    def __init__(self) -> None:
        self._items: dict[str, dict[str, Any]] = {}
        self._lock = Lock()

    def get(self, key: str) -> dict[str, Any] | None:
        with self._lock:
            value = self._items.get(key)
            return dict(value) if value else None

    def put_if_absent(self, key: str, value: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._items.setdefault(key, dict(value))
            return dict(self._items[key])

    def clear(self) -> None:
        with self._lock:
            self._items.clear()
