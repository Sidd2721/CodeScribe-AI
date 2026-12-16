"""Safe errors raised by input security boundaries."""

from __future__ import annotations


class SecurityViolation(ValueError):
    """An input rejected before it can reach storage or an upstream provider."""

    def __init__(self, code: str, detail: str) -> None:
        self.code = code
        self.detail = detail
        super().__init__(detail)
