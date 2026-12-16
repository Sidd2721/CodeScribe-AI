"""Bounded GitHub zipball importer without invoking git."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

import httpx

from app.security import parse_github_url, safe_extract_zip, validate_redirect_hop


_REF_SEGMENT = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")


class IngestRejected(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class IngestedSource:
    files: list[tuple[str, bytes]]
    owner: str
    repo: str
    ref: str | None
    commit_sha: str | None


def ingest_github_url(url: str, settings: Any, *, ref: str | None = None, client: httpx.Client | None = None) -> IngestedSource:
    if not isinstance(url, str):
        raise IngestRejected("INVALID_URL")
    try:
        owner, repo, parsed_ref = parse_github_url(url)
    except ValueError as exc:
        raise IngestRejected("INVALID_URL") from exc
    if parsed_ref is None and ref is not None:
        if not isinstance(ref, str):
            raise IngestRejected("INVALID_URL")
        candidate_ref = ref.strip()
        if candidate_ref:
            if not all(_REF_SEGMENT.fullmatch(part) for part in candidate_ref.split("/")):
                raise IngestRejected("INVALID_URL")
            parsed_ref = candidate_ref
    resolved_ref = parsed_ref
    base = (
        settings.github_base_override
        if getattr(settings, "env", "local") in {"local", "test"} and settings.github_base_override
        else "https://codeload.github.com"
    )
    path = f"/{owner}/{repo}/zip/{resolved_ref or 'HEAD'}"
    target = base.rstrip("/") + path
    http = client or httpx.Client(timeout=httpx.Timeout(15.0, connect=5.0), follow_redirects=False)
    close = client is None
    try:
        response = None
        for _ in range(5):
            try:
                response = http.get(target)
            except httpx.HTTPError as exc:
                raise IngestRejected("UPSTREAM_FETCH_FAILED") from exc
            if response.status_code in {301, 302, 303, 307, 308}:
                location = response.headers.get("location")
                if not location:
                    raise IngestRejected("UPSTREAM_FETCH_FAILED")
                try:
                    validate_redirect_hop(location)
                except ValueError as exc:
                    raise IngestRejected("UPSTREAM_FETCH_FAILED") from exc
                target = location
                continue
            break
        if response is None or response.status_code >= 400:
            raise IngestRejected("PRIVATE_OR_MISSING_REPO" if response is not None and response.status_code == 404 else "UPSTREAM_FETCH_FAILED")
        limit = settings.max_repo_bytes
        content_length = response.headers.get("content-length")
        if content_length and int(content_length) > limit:
            raise IngestRejected("INPUT_TOO_LARGE")
        data = response.content
        if len(data) > limit:
            raise IngestRejected("INPUT_TOO_LARGE")
        files = safe_extract_zip(data, settings)
        commit_sha = response.headers.get("x-github-commit-sha")
        return IngestedSource(files, owner, repo, resolved_ref, commit_sha)
    finally:
        if close:
            http.close()
