from __future__ import annotations

import io
import zipfile

import pytest

from app.security import (
    GitHubURLRejected,
    ZipRejected,
    apply_security_headers,
    client_fingerprint,
    parse_github_url,
    public_error_detail,
    safe_extract_zip,
    scan_and_redact,
    validate_redirect_hop,
    wrap_untrusted_code,
)


def archive(*entries: tuple[str, bytes], external_attr: int = 0) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as handle:
        for name, content in entries:
            info = zipfile.ZipInfo(name)
            info.external_attr = external_attr
            handle.writestr(info, content)
    return buffer.getvalue()


def test_redacts_known_tokens_without_returning_secret_value():
    secret = "AIza" + "A" * 24
    safe, findings = scan_and_redact(f"key={secret}", "x.py")
    assert secret not in safe
    assert secret not in repr(findings)
    assert findings[0]["kind"] == "google_api_key"


def test_redacts_database_url():
    database_url = "postgres" + "ql://user:password@db.example/app"
    safe, findings = scan_and_redact(database_url, "config.py")
    assert "password" not in safe
    assert findings[0]["kind"] == "database_url"


def test_redacts_private_key():
    begin = "-----BEGIN " + "PRIVATE KEY-----"
    end = "-----END " + "PRIVATE KEY-----"
    safe, findings = scan_and_redact(begin + "abc" + end)
    assert "BEGIN PRIVATE KEY" not in safe
    assert findings[0]["kind"] == "private_key"


def test_redacts_secret_assignment():
    safe, findings = scan_and_redact("api_key = 'long-random-value-123456789'")
    assert "long-random-value" not in safe
    assert findings


def test_github_url_without_ref():
    assert parse_github_url("https://github.com/acme/project") == ("acme", "project", None)


def test_github_url_with_tree_ref():
    assert parse_github_url("https://github.com/acme/project/tree/main") == ("acme", "project", "main")


@pytest.mark.parametrize(
    "url",
    [
        "http://github.com/acme/project",
        "https://www.github.com/acme/project",
        "https://github.com:443/acme/project",
        "https://user:pass@github.com/acme/project",
        "https://github.com/acme/project/../../etc",
        "https://127.0.0.1/acme/project",
        "https://github.com/acme/project?download=1",
    ],
)
def test_rejects_hostile_github_urls(url):
    with pytest.raises(GitHubURLRejected):
        parse_github_url(url)


def test_redirect_hop_allows_codeload():
    assert validate_redirect_hop("https://codeload.github.com/acme/project/zip/main")


def test_redirect_hop_rejects_non_github():
    with pytest.raises(GitHubURLRejected):
        validate_redirect_hop("https://evil.example/download")


def test_zip_extracts_regular_file():
    assert safe_extract_zip(archive(("src/main.py", b"print(1)"))) == [("src/main.py", b"print(1)")]


@pytest.mark.parametrize("name", ["/absolute.py", "../escape.py", "a/../../escape.py", "a\\..\\escape.py"])
def test_zip_rejects_path_traversal(name):
    with pytest.raises(ZipRejected):
        safe_extract_zip(archive((name, b"x")))


def test_zip_rejects_too_many_files():
    with pytest.raises(ZipRejected):
        safe_extract_zip(archive(("a", b"1"), ("b", b"2")), {"max_files": 1})


def test_zip_rejects_large_file():
    with pytest.raises(ZipRejected):
        safe_extract_zip(archive(("a", b"1234")), {"max_file_bytes": 3})


def test_zip_rejects_symlink():
    with pytest.raises(ZipRejected):
        safe_extract_zip(archive(("link", b"target"), external_attr=0o120777 << 16))


def test_prompt_wrapper_uses_untrusted_delimiter():
    wrapped = wrap_untrusted_code("print('hello')")
    assert "print('hello')" in wrapped
    assert wrapped.startswith("<CODESCRIBE_UNTRUSTED_")
    assert wrapped.count("CODESCRIBE_UNTRUSTED_") == 2


def test_client_fingerprint_ignores_forwarded_headers():
    class Client:
        remote_addr = "192.0.2.1"
        headers = {"X-Forwarded-For": "198.51.100.2"}

    assert client_fingerprint(Client(), "salt") == client_fingerprint("192.0.2.1", "salt")


def test_headers_and_error_hygiene():
    class Response:
        headers = {}

    response = apply_security_headers(Response())
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert public_error_detail("SELECT password FROM users at C:\\secret.db") == "The request could not be completed."
