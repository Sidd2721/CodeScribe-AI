"""Privacy-preserving client identity helpers."""

from __future__ import annotations

import hashlib
import hmac


def client_fingerprint(address: str, salt: str) -> str:
    """Return a stable salted digest without storing the client address."""

    return hmac.new(salt.encode("utf-8"), address.encode("utf-8"), hashlib.sha256).hexdigest()
