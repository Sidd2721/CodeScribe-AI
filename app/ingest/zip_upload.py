"""Zip upload validation and in-memory extraction."""

from __future__ import annotations

from typing import Any

from app.security import safe_extract_zip


def ingest_zip_bytes(data: bytes, settings: Any) -> list[tuple[str, bytes]]:
    if len(data) > settings.max_upload_bytes:
        raise ValueError("INPUT_TOO_LARGE")
    return safe_extract_zip(data, settings)
