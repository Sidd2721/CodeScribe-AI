"""Keep internal exception details out of public API responses."""

from __future__ import annotations

import re
from typing import Any


_SENSITIVE = re.compile(r"(?i)(?:password|secret|token|api[_-]?key|authorization|postgres(?:ql)?://)\s*[^\s,;]+")


def public_error_detail(error: Any, fallback: str = "The request could not be completed.") -> str:
    """Return a short safe detail without paths, SQL, credentials, or tracebacks."""

    detail = str(error).splitlines()[0][:200] if error is not None else ""
    detail = _SENSITIVE.sub("[redacted]", detail)
    if any(marker in detail.lower() for marker in ("select ", "insert ", "update ", "delete ", "traceback", "\\", "/")):
        return fallback
    return detail or fallback
