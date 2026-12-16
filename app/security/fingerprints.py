"""Privacy-preserving client fingerprints."""

from __future__ import annotations

import hashlib
import os
from typing import Any


def client_fingerprint(client: Any, salt: str | None = None) -> str:
    """Hash the trusted peer address; forwarded headers are deliberately ignored."""

    address = getattr(client, "remote_addr", client) or "unknown"
    if not isinstance(address, str):
        raise TypeError("client address must be a string")
    secret = salt if salt is not None else os.environ.get("IP_HASH_SALT", "")
    return hashlib.sha256(f"{secret}\0{address}".encode("utf-8")).hexdigest()
