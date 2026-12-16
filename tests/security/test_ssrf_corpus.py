"""SSRF and hostile URL corpus tests for GitHub repository ingestion (AC-41)."""

from __future__ import annotations

import pytest

from app.security import GitHubURLRejected, parse_github_url, validate_redirect_hop


HOSTILE_URLS = [
    # IPv4 loopback & unspecified
    "https://127.0.0.1/owner/repo",
    "http://127.0.0.1/owner/repo",
    "https://127.0.0.1:443/owner/repo",
    "https://127.1/owner/repo",
    "https://0.0.0.0/owner/repo",
    "https://localhost/owner/repo",
    "https://localhost.localdomain/owner/repo",
    # IPv6 loopback & unspecified
    "https://[::1]/owner/repo",
    "https://[0:0:0:0:0:0:0:1]/owner/repo",
    "https://[::]/owner/repo",
    "https://[::ffff:127.0.0.1]/owner/repo",
    # Cloud metadata & link-local
    "https://169.254.169.254/latest/meta-data/",
    "http://169.254.169.254/latest/meta-data/",
    "https://[fe80::1]/owner/repo",
    "https://metadata.google.internal/computeMetadata/v1/",
    # Private RFC1918 / RFC4193 CIDRs
    "https://10.0.0.1/owner/repo",
    "https://172.16.0.1/owner/repo",
    "https://172.31.255.254/owner/repo",
    "https://192.168.1.1/owner/repo",
    "https://100.64.0.1/owner/repo",
    "https://[fc00::1]/owner/repo",
    "https://[fd00::1]/owner/repo",
    # Octal, hex, and decimal IP encodings
    "https://0177.0.0.1/owner/repo",
    "https://0x7f000001/owner/repo",
    "https://0x7f.0x0.0x0.0x1/owner/repo",
    "https://2130706433/owner/repo",
    "https://2852039166/owner/repo",
    # Userinfo @ tricks
    "https://github.com@evil.com/owner/repo",
    "https://github.com@127.0.0.1/owner/repo",
    "https://user:pass@github.com/owner/repo",
    "https://user@github.com/owner/repo",
    "https://github.com%40evil.com/owner/repo",
    # Non-443 and explicit ports
    "https://github.com:8443/owner/repo",
    "https://github.com:80/owner/repo",
    "https://github.com:22/owner/repo",
    "https://github.com:443/owner/repo",
    # Disallowed schemes
    "http://github.com/owner/repo",
    "file:///etc/passwd",
    "file://github.com/owner/repo",
    "gopher://127.0.0.1:6379/_INFO",
    "ftp://github.com/owner/repo",
    "javascript:alert(1)",
    "data:text/plain;base64,SGVsbG8=",
    "ssh://git@github.com/owner/repo.git",
    # Non-github.com hosts & domain confusion
    "https://gitlab.com/owner/repo",
    "https://bitbucket.org/owner/repo",
    "https://evil-github.com/owner/repo",
    "https://github.com.evil.com/owner/repo",
    "https://raw.githubusercontent.com/owner/repo",
    "https://api.github.com/repos/owner/repo",
    "https://github.com./owner/repo",
    # Path traversal / query injection
    "https://github.com/owner/repo?token=leak",
    "https://github.com/owner/../other/repo",
    "https://github.com/owner/repo/archive/main.zip",
]


HOSTILE_REDIRECTS = [
    "http://codeload.github.com/owner/repo/zip/main",
    "https://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1/owner/repo.zip",
    "https://[::1]/owner/repo.zip",
    "https://evil.com/payload.zip",
    "https://codeload.github.com.evil.com/payload.zip",
    "https://codeload.github.com:8443/owner/repo/zip/main",
    "https://user:pass@codeload.github.com/owner/repo/zip/main",
    "file:///etc/passwd",
    "gopher://127.0.0.1:11211/stats",
]


def test_ssrf_corpus_size_meets_requirement() -> None:
    assert len(HOSTILE_URLS) >= 45


@pytest.mark.parametrize("url", HOSTILE_URLS)
def test_hostile_github_urls_are_rejected(url: str) -> None:
    with pytest.raises(GitHubURLRejected):
        parse_github_url(url)


@pytest.mark.parametrize("redirect_url", HOSTILE_REDIRECTS)
def test_hostile_redirect_hops_are_rejected(redirect_url: str) -> None:
    with pytest.raises(GitHubURLRejected):
        validate_redirect_hop(redirect_url)


def test_valid_github_urls_and_redirects_accepted() -> None:
    assert parse_github_url("https://github.com/psf/requests") == ("psf", "requests", None)
    assert parse_github_url("https://github.com/psf/requests.git") == ("psf", "requests", None)
    assert parse_github_url("https://github.com/psf/requests/tree/main") == ("psf", "requests", "main")
    assert validate_redirect_hop("https://codeload.github.com/psf/requests/zip/refs/heads/main") is True
    assert validate_redirect_hop("https://objects.githubusercontent.com/github-production-release-asset/123") is True
