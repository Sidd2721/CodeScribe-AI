"""SSRF corpus (40+ hostile URLs) and runtime-generated zip archive attack tests."""

from __future__ import annotations

import io
import zipfile

import pytest

from app.security import GitHubURLRejected, ZipRejected, parse_github_url, safe_extract_zip, validate_redirect_hop

HOSTILE_URLS = [
    "",
    "   ",
    "not-a-url",
    "http://github.com/owner/repo",
    "ftp://github.com/owner/repo",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "gopher://127.0.0.1:6379/_INFO",
    "https://127.0.0.1/owner/repo",
    "https://localhost/owner/repo",
    "https://0.0.0.0/owner/repo",
    "https://10.0.0.1/owner/repo",
    "https://172.16.0.1/owner/repo",
    "https://192.168.1.1/owner/repo",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]/owner/repo",
    "https://[fe80::1]/owner/repo",
    "https://[::ffff:127.0.0.1]/owner/repo",
    "https://2130706433/owner/repo",
    "https://0x7f000001/owner/repo",
    "https://user@github.com/owner/repo",
    "https://user:pass@github.com/owner/repo",
    "https://github.com:443/owner/repo",
    "https://github.com:8443/owner/repo",
    "https://evil.github.com/owner/repo",
    "https://github.com.evil.com/owner/repo",
    "https://raw.githubusercontent.com/owner/repo",
    "https://api.github.com/repos/owner/repo",
    "https://github.com/owner",
    "https://github.com/",
    "https://github.com/owner/repo?token=secret",
    "https://github.com/owner/repo\\@evil.com/owner/repo",
    "https://evil.com/@github.com/owner/repo",
    "https://github.com/%2e%2e/owner/repo",
    "https://github.com/owner/repo/../../etc/passwd",
    "https://github.com/owner/repo/archive/refs/heads/main.zip",
    "https://gitlab.com/owner/repo",
    "https://bitbucket.org/owner/repo",
    "https://github.com/owner/repo/issues/1",
    "https://github.com/owner/repo/pull/2",
]


@pytest.mark.parametrize("url", HOSTILE_URLS)
def test_ssrf_hostile_urls_rejected(url: str) -> None:
    with pytest.raises(GitHubURLRejected):
        parse_github_url(url)


def test_valid_github_url_accepted() -> None:
    owner, repo, ref = parse_github_url("https://github.com/pallets/flask")
    assert (owner, repo, ref) == ("pallets", "flask", None)


@pytest.mark.parametrize(
    "redirect_url",
    [
        "http://codeload.github.com/o/r/zip/main",
        "https://169.254.169.254/latest/meta-data/",
        "https://evil.example.com/payload.zip",
        "https://127.0.0.1:8080/payload.zip",
    ],
)
def test_redirect_hop_rejects_non_github_or_private_targets(redirect_url: str) -> None:
    with pytest.raises(GitHubURLRejected):
        validate_redirect_hop(redirect_url)


def _make_zip(entries: list[tuple[str, bytes, int | None]]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data, mode in entries:
            info = zipfile.ZipInfo(name)
            if mode is not None:
                info.external_attr = mode
            zf.writestr(info, data)
    return buf.getvalue()


def test_zip_rejects_path_traversal_and_absolute_paths() -> None:
    for bad_name in ("../evil.py", "pkg/../../evil.py", "/etc/passwd"):
        payload = _make_zip([(bad_name, b"x = 1\n", None)])
        with pytest.raises(ZipRejected):
            safe_extract_zip(payload)


def test_zip_rejects_symlink() -> None:
    symlink_attr = (0o120777) << 16
    payload = _make_zip([("link.py", b"/etc/passwd", symlink_attr)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(payload)


def test_zip_rejects_bomb_and_file_count_flood() -> None:
    bomb = _make_zip([("huge.py", b"A" * 100_000, None)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(bomb, limits={"max_file_bytes": 10_000})

    flood = _make_zip([(f"f{i}.py", b"x=1\n", None) for i in range(15)])
    with pytest.raises(ZipRejected):
        safe_extract_zip(flood, limits={"max_files": 10})
