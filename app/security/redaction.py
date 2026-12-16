"""Redact credentials and high-entropy tokens before storage or LLM calls."""

from __future__ import annotations

import math
import re
from collections.abc import Iterable
from typing import Any


_SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("google_api_key", re.compile(r"AIza[0-9A-Za-z_-]{20,}")),
    ("groq_api_key", re.compile(r"gsk_[0-9A-Za-z_-]{20,}")),
    ("openrouter_api_key", re.compile(r"\bsk-or-v1-[0-9A-Za-z]{20,}\b")),
    ("github_token", re.compile(r"\b(?:gh[pousr]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,})\b")),
    ("stripe_secret_key", re.compile(r"sk_(?:live|test)_[0-9A-Za-z_-]{10,}")),
    (
        "database_url",
        re.compile(r"(?i)postgres(?:ql)?://[^\s:@]+:[^\s@]+@[^\s]+"),
    ),
    (
        "private_key",
        re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
    ),
    (
        "aws_access_key",
        re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    ),
)
_ASSIGNMENT_PATTERN = re.compile(
    r"(?i)(?P<prefix>\b(?:api[_-]?key|secret|token|password|authorization)\b\s*[:=]\s*)(?P<value>[^\s,;]+)"
)
_REDACTED = "<REDACTED>"


def _entropy(value: str) -> float:
    counts = {char: value.count(char) for char in set(value)}
    length = len(value)
    return -sum((count / length) * math.log2(count / length) for count in counts.values())


def _finding(kind: str, path: str, start: int) -> dict[str, Any]:
    return {"kind": kind, "path": path, "offset": start}


def scan_and_redact(text: str, path: str = "<input>") -> tuple[str, list[dict[str, Any]]]:
    """Return text with detected secret values replaced and metadata only.

    Findings intentionally contain no matched text.  Pattern matches are
    replaced in one pass per detector so the offsets remain useful without
    ever exposing the credential to logs or callers.
    """

    if not isinstance(text, str):
        raise TypeError("text must be a string")
    findings: list[dict[str, Any]] = []
    redacted = text
    for kind, pattern in _SECRET_PATTERNS:
        matches = list(pattern.finditer(redacted))
        for match in reversed(matches):
            findings.append(_finding(kind, path, match.start()))
            redacted = redacted[: match.start()] + _REDACTED + redacted[match.end() :]
    assignment_matches = list(_ASSIGNMENT_PATTERN.finditer(redacted))
    for match in reversed(assignment_matches):
        value = match.group("value")
        if len(value) < 8 and _entropy(value) < 2.8:
            continue
        findings.append(_finding("secret_assignment", path, match.start("value")))
        start, end = match.span("value")
        redacted = redacted[:start] + _REDACTED + redacted[end:]
    findings.sort(key=lambda finding: int(finding["offset"]))
    return redacted, findings


def redact_many(items: Iterable[tuple[str, str]]) -> tuple[list[str], list[dict[str, Any]]]:
    """Redact multiple named inputs while returning one aggregate finding list."""

    redacted: list[str] = []
    findings: list[dict[str, Any]] = []
    for path, text in items:
        safe, item_findings = scan_and_redact(text, path)
        redacted.append(safe)
        findings.extend(item_findings)
    return redacted, findings
