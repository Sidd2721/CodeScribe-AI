"""Strict URL validation for GitHub repository ingestion."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlsplit

from app.security.errors import SecurityViolation


_SEGMENT = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
_ALLOWED_REDIRECT_HOSTS = {
    "github.com",
    "codeload.github.com",
    "raw.githubusercontent.com",
    "api.github.com",
}


def _reject_if_ip(host: str) -> None:
    try:
        ipaddress.ip_address(host)
    except ValueError:
        return
    raise SecurityViolation("INVALID_URL", "IP-literal hosts are not allowed")


def validate_redirect_hop(url: str) -> str:
    """Validate a redirect destination against GitHub download hosts."""

    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme != "https" or not host or parsed.username or parsed.password:
        raise SecurityViolation("INVALID_URL", "Redirect must be an HTTPS GitHub host")
    if parsed.port is not None:
        raise SecurityViolation("INVALID_URL", "Explicit ports are not allowed")
    _reject_if_ip(host)
    if host not in _ALLOWED_REDIRECT_HOSTS:
        raise SecurityViolation("INVALID_URL", "Redirect host is not an approved GitHub host")
    return url


def parse_github_url(url: str) -> tuple[str, str, str | None]:
    """Parse a public github.com repository URL into owner, repo and ref."""

    parsed = urlsplit(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme != "https" or host != "github.com":
        raise SecurityViolation("INVALID_URL", "Only https://github.com repository URLs are allowed")
    if parsed.username or parsed.password or parsed.port:
        raise SecurityViolation("INVALID_URL", "Userinfo and ports are not allowed")
    _reject_if_ip(host)
    if parsed.query or parsed.fragment:
        raise SecurityViolation("INVALID_URL", "Queries and fragments are not allowed")
    parts = [part for part in parsed.path.split("/") if part]
    if len(parts) not in {2, 4}:
        raise SecurityViolation("INVALID_URL", "Expected /owner/repository or /owner/repository/tree/ref")
    owner, repo = parts[0], parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]
    if not _SEGMENT.fullmatch(owner) or not _SEGMENT.fullmatch(repo):
        raise SecurityViolation("INVALID_URL", "Invalid repository path")
    ref = None
    if len(parts) == 4:
        if parts[2] != "tree" or not all(_SEGMENT.fullmatch(part) for part in parts[3].split("/")):
            raise SecurityViolation("INVALID_URL", "Invalid repository ref")
        ref = parts[3]
    return owner, repo, ref
