"""Prompt-injection boundary for source text."""

from __future__ import annotations

import secrets


def wrap_untrusted_code(code: str) -> str:
    """Put source inside a per-call delimiter that is not present in the source."""

    if not isinstance(code, str):
        raise TypeError("code must be a string")
    while True:
        delimiter = f"CODESCRIBE_UNTRUSTED_{secrets.token_hex(16)}"
        if delimiter not in code:
            break
    return f"<{delimiter}>\n{code}\n</{delimiter}>"
