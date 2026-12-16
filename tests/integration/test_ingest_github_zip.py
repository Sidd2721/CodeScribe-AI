from __future__ import annotations

import io
import zipfile

import httpx
import pytest

from app.config import Settings
from app.ingest.github import IngestRejected, ingest_github_url
from app.ingest.zip_upload import ingest_zip_bytes


def archive(name: str = "repo-main/main.py", content: bytes = b"def main(): pass\n") -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as handle:
        handle.writestr(name, content)
    return buffer.getvalue()


def test_github_override_fetches_zipball_and_records_sha():
    settings = Settings(github_base_override="https://fixture.test", max_repo_bytes=10000)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/acme/project/zip/main"
        return httpx.Response(200, headers={"X-GitHub-Commit-Sha": "abc123"}, content=archive())

    source = ingest_github_url("https://github.com/acme/project/tree/main", settings, client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert source.commit_sha == "abc123"
    assert source.files[0][0] == "repo-main/main.py"


def test_github_redirect_hop_is_validated():
    settings = Settings(github_base_override="https://fixture.test")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "https://evil.test/archive.zip"})

    with pytest.raises(IngestRejected, match="UPSTREAM_FETCH_FAILED"):
        ingest_github_url("https://github.com/acme/project", settings, client=httpx.Client(transport=httpx.MockTransport(handler)))


def test_zip_upload_caps_and_extracts():
    settings = Settings(max_upload_bytes=10000, max_file_bytes=1000)
    assert ingest_zip_bytes(archive("main.py"), settings)[0][0] == "main.py"
    with pytest.raises(ValueError, match="INPUT_TOO_LARGE"):
        ingest_zip_bytes(b"x" * 10001, settings)
