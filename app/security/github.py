"""Strict GitHub URL parsing used by the repository importer."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import unquote, urlparse


class GitHubURLRejected(ValueError):
    """The URL is not an allowed public GitHub repository URL."""


_SEGMENT = re.compile(r"^[A-Za-z0-9_.-]+$")
_ALLOWED_REDIRECT_HOSTS = {"github.com", "codeload.github.com", "objects.githubusercontent.com"}


def _reject(message: str) -> GitHubURLRejected:
    return GitHubURLRejected(message)


def _valid_host(hostname: str | None) -> bool:
    if not hostname or hostname != "github.com":
        return False
    try:
        ipaddress.ip_address(hostname)
    except ValueError:
        return True
    return False


def parse_github_url(url: str) -> tuple[str, str, str | None]:
    """Parse ``https://github.com/{owner}/{repo}`` and optional tree ref."""

    if not isinstance(url, str) or len(url) > 2048:
        raise _reject("URL is invalid")
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port:
        raise _reject("GitHub URL must use HTTPS without credentials or a port")
    if not _valid_host(parsed.hostname):
        raise _reject("only github.com is allowed")
    if parsed.query or parsed.fragment:
        raise _reject("query parameters and fragments are not allowed")
    raw_parts = [unquote(part) for part in parsed.path.split("/") if part]
    if len(raw_parts) < 2 or len(raw_parts) > 4 or any("\\" in part or part in {".", ".."} for part in raw_parts):
        raise _reject("URL must identify one repository")
    owner, repo = raw_parts[:2]
    if repo.endswith(".git"):
        repo = repo[:-4]
    if not owner or not repo or not _SEGMENT.fullmatch(owner) or not _SEGMENT.fullmatch(repo):
        raise _reject("repository name is invalid")
    ref = None
    if len(raw_parts) > 2:
        if raw_parts[2] != "tree" or len(raw_parts) != 4 or not _SEGMENT.fullmatch(raw_parts[3]):
            raise _reject("only a tree ref may follow the repository")
        ref = raw_parts[3]
    return owner, repo, ref


def validate_redirect_hop(url: str) -> bool:
    """Allow only HTTPS hops to GitHub's documented download hosts."""

    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port:
        raise _reject("redirect must use HTTPS without credentials or a port")
    if parsed.hostname not in _ALLOWED_REDIRECT_HOSTS:
        raise _reject("redirect host is not an allowed GitHub download host")
    try:
        if ipaddress.ip_address(parsed.hostname):
            raise _reject("IP redirect targets are not allowed")
    except ValueError:
        pass
    return True
