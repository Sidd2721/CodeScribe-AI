"""Public routes owned by the backend scaffold."""

from __future__ import annotations

import hashlib
import time
from uuid import uuid4

from flask import Blueprint, Response, current_app, g, jsonify, request

from app.analysis import analyze_files, analyze_source
from app.analysis.graph import analyze_graph
from app.auth import current_user, require_auth
from app.errors import ProblemError
from app.idempotency import IdempotencyConflict, IdempotencyStore
from app.ingest.github import ingest_github_url
from app.ingest.zip_upload import ingest_zip_bytes
from app.llm.router import build_router
from app.pipeline.executor import PipelineExecutor
from app.ratelimit import TokenBucketLimiter
from app.security import client_fingerprint, scan_and_redact
from app.render.export import export_json
from app.render.mermaid import render_mermaid
from app.render.offline import document_symbols, render_overview, render_tree


api_bp = Blueprint("api", __name__)


@api_bp.before_request
def _quality_before_request():
    if request.path.endswith("/health"):
        return None
    settings = current_app.config["CODESCRIBE"]
    key = client_fingerprint(request, settings.ip_hash_salt)
    store = current_app.extensions.get("codescribe_store")
    if store is not None and store.__class__.__name__ == "PostgresStore":
        allowed, limit, remaining, reset = store.consume_rate_limit(key)
    else:
        limiter = current_app.extensions.setdefault("rate_limiter", TokenBucketLimiter())
        allowed, limit, remaining, reset = limiter.consume(key)
    g.rate_limit = (limit, remaining, reset)
    if not allowed:
        raise ProblemError("RATE_LIMITED", "Too many requests.", retry_after_seconds=max(1, reset - int(time.time())))
    return None


@api_bp.after_request
def _quality_after_request(response):
    if hasattr(g, "rate_limit"):
        limit, remaining, reset = g.rate_limit
        response.headers["RateLimit-Limit"] = str(limit)
        response.headers["RateLimit-Remaining"] = str(remaining)
        response.headers["RateLimit-Reset"] = str(reset)
    if request.method == "GET" and request.path.startswith("/api/jobs/") and response.status_code == 200:
        etag = '"' + hashlib.sha256(response.get_data()).hexdigest() + '"'
        response.headers["ETag"] = etag
        response.headers["Cache-Control"] = "private, no-cache"
        if request.headers.get("If-None-Match") == etag:
            response.status_code = 304
            response.set_data(b"")
    return response


@api_bp.get("/health")
def health():
    settings = current_app.config["CODESCRIBE"]
    store = current_app.extensions.get("codescribe_store")
    providers = {}
    for provider, env_name in (
        ("gemini", "gemini_api_key"),
        ("groq", "groq_api_key"),
        ("cerebras", "cerebras_api_key"),
        ("openrouter", "openrouter_api_key"),
    ):
        providers[provider] = "up" if getattr(settings, env_name) else "no_key"
    if settings.fake_llm:
        providers["fake"] = "up"
    return jsonify(
        {
            "status": "ok",
            "db": store.health() if settings.database_url and store is not None else "down",
            "ai_enabled": settings.enable_ai,
            "auth_mode": settings.auth_mode,
            "providers": providers,
        }
    )


@api_bp.get("/status")
def status():
    metrics = current_app.extensions.get("codescribe_metrics")
    if metrics is None:
        return jsonify({"window": "24h", "jobs": 0, "cache_hit_ratio": 0.0, "provider_mix": {}, "latency_ms": {"p50": 0, "p95": 0}, "degraded_share": 0.0, "error_rate": 0.0, "cost_estimate_usd": 0.0})
    return jsonify(metrics.snapshot())


def _store():
    store = current_app.extensions.get("codescribe_store")
    if store is None or not (hasattr(store, "jobs") or hasattr(store, "get_job")):
        raise ProblemError("INTERNAL", "Storage is not available.")
    return store


def _job(job_id: str) -> dict:
    store = _store()
    job = store.jobs.get(job_id) if hasattr(store, "jobs") else store.get_job(job_id)
    if job is None:
        raise ProblemError("NOT_FOUND", "The requested job was not found.")
    owner = job.get("owner_user_id")
    user = current_user()
    if owner and (not user.signed_in or user.user_id != owner):
        raise ProblemError("NOT_FOUND", "The requested job was not found.")
    return job


def _payload(job: dict) -> dict:
    pipeline = job.get("pipeline", {})
    total = len(pipeline) or sum(1 for item in job.get("analysis", {}).get("symbols", []) if item.get("kind") not in {"module", "constant"})
    done = job.get("progress_done", total if job.get("status") in {"done", "done_degraded"} else 0)
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "mode": job["mode"],
        "stats": job["stats"],
        "warnings": job["warnings"],
        "stage": job.get("stage", "assemble" if job.get("status") == "done" else "ingest"),
        "progress": {"done": done, "total": total},
        "done": done >= total if total else True,
        "next_poll_ms": None if done >= total else 500,
    }


def _audit(action: str, actor: str, target: str | None = None, detail: dict | None = None) -> None:
    store = _store()
    if hasattr(store, "record_audit"):
        store.record_audit(actor, action, target, detail or {})
    elif hasattr(store, "audit"):
        store.audit.append({"actor": actor, "action": action, "target": target, "detail": detail or {}})


def _is_test_path(path: str) -> bool:
    parts = [part for part in path.replace("\\", "/").split("/") if part]
    if not parts:
        return False
    name = parts[-1]
    return "tests" in parts or "test" in parts or name.startswith("test_") or name.endswith("_test.py")


@api_bp.post("/analyze")
def analyze():
    started = time.perf_counter()
    is_multipart = bool(request.files)
    if is_multipart:
        body: dict = {}
    else:
        raw_body = request.get_json(silent=True)
        if raw_body is not None and not isinstance(raw_body, dict):
            raise ProblemError("UNSUPPORTED_SOURCE", "Request body must be a JSON object.")
        body = raw_body or {}
    settings = current_app.config["CODESCRIBE"]
    idem_key = request.headers.get("Idempotency-Key")
    idem_scope = None
    if idem_key:
        user_for_key = current_user()
        idem_scope = user_for_key.user_id or client_fingerprint(request, settings.ip_hash_salt)
        idem = current_app.extensions.setdefault("idempotency", IdempotencyStore())
        try:
            replay = idem.begin(idem_scope, idem_key, body)
        except IdempotencyConflict as exc:
            raise ProblemError("IDEMPOTENCY_CONFLICT", str(exc)) from exc
        if replay:
            if replay.get("complete"):
                return jsonify(replay["body"]), replay["status_code"]
            completed = idem.wait(idem_scope, idem_key)
            if completed:
                return jsonify(completed["body"]), completed["status_code"]
    try:
        raw_source = body.get("source")
        if raw_source is not None and not isinstance(raw_source, dict):
            raise ProblemError("UNSUPPORTED_SOURCE", "Source must be an object.")
        source = raw_source or {}
        raw_options = body.get("options")
        if raw_options is not None and not isinstance(raw_options, dict):
            raise ProblemError("UNSUPPORTED_SOURCE", "Options must be an object.")
        options = raw_options or {}
        kind = "zip" if is_multipart else source.get("kind", "paste")
        if not isinstance(kind, str):
            raise ProblemError("UNSUPPORTED_SOURCE", "The requested source kind is unsupported.")
        code = source.get("code", "")
        mode = request.form.get("mode", "quick") if is_multipart else body.get("mode", "quick")
        if not isinstance(mode, str):
            raise ProblemError("UNSUPPORTED_SOURCE", "The requested mode is unsupported.")
        include_tests = (
            request.form.get("include_tests", "true").strip().lower() != "false"
            if is_multipart
            else bool(options.get("include_tests", True))
        )
        user = current_user()
        source_files: dict[str, bytes | str] | None = None
        commit_sha = None
        if kind == "github":
            if not user.signed_in:
                raise ProblemError("AUTH_REQUIRED_FOR_MODE", "Sign in to import a repository.")
            try:
                ingested = ingest_github_url(source.get("url", ""), settings, ref=source.get("ref"))
            except ValueError as exc:
                raise ProblemError(str(exc), "The repository could not be imported.") from exc
            source_files = dict(ingested.files)
            commit_sha = ingested.commit_sha
        elif kind == "zip":
            if not user.signed_in:
                raise ProblemError("AUTH_REQUIRED_FOR_MODE", "Sign in to upload a zip archive.")
            upload = request.files.get("file")
            if upload is None:
                raise ProblemError("EMPTY_INPUT", "Upload a zip archive.")
            try:
                source_files = dict(ingest_zip_bytes(upload.read(settings.max_upload_bytes + 1), settings))
            except ValueError as exc:
                code_value = str(exc)
                raise ProblemError(code_value if code_value in {"INPUT_TOO_LARGE", "UNSUPPORTED_SOURCE"} else "UNSUPPORTED_SOURCE", "The zip archive could not be imported.") from exc
        elif kind != "paste":
            raise ProblemError("UNSUPPORTED_SOURCE", "The requested source kind is unsupported.")
        if source_files is None and (not isinstance(code, str) or not code.strip()):
            raise ProblemError("EMPTY_INPUT", "Paste Python source before analyzing.")
        if mode != "quick" and not user.signed_in:
            raise ProblemError("AUTH_REQUIRED_FOR_MODE", "Sign in to use standard analysis mode.")
        if source_files is not None and not include_tests:
            source_files = {path: content for path, content in source_files.items() if not _is_test_path(path)}
        if source_files is not None and not any(path.endswith(".py") for path in source_files):
            raise ProblemError("NO_PYTHON_FILES", "No Python files were found in the submitted source.")
        source_bytes = len(code.encode("utf-8")) if source_files is None else sum(len(value) for value in source_files.values() if isinstance(value, bytes))
        max_bytes = settings.max_paste_bytes if user.signed_in else settings.anon_max_paste_bytes
        if source_files is None and source_bytes > max_bytes:
            raise ProblemError("INPUT_TOO_LARGE", "The pasted source exceeds the configured limit.")
        if mode not in {"quick", "standard"}:
            raise ProblemError("UNSUPPORTED_SOURCE", "The requested mode is unsupported.")
        redaction_count = 0
        if source_files is None:
            _, findings = scan_and_redact(code, "pasted.py")
            redaction_count = len(findings)
        else:
            for path, content in source_files.items():
                if not path.endswith(".py"):
                    continue
                text_val = content.decode("utf-8", "replace") if isinstance(content, bytes) else str(content)
                _, findings = scan_and_redact(text_val, path)
                redaction_count += len(findings)
        analysis = analyze_source(code, "pasted.py") if source_files is None else analyze_files(source_files)
        if analysis.file_errors and not analysis.symbols:
            error = analysis.file_errors[0]
            raise ProblemError(error.get("code", "SYNTAX_ERROR"), "The pasted source could not be parsed.", file=error.get("file", "pasted.py"), line=error.get("line"))
        if mode == "standard":
            quota = current_app.extensions.get("codescribe_quota")
            if quota is not None and not quota.consume_standard_job(user):
                raise ProblemError("QUOTA_EXCEEDED", "The daily standard-job quota has been reached.")
        elif not user.signed_in:
            quota = current_app.extensions.get("codescribe_quota")
            if quota is not None and not quota.consume_anonymous_quick_job(client_fingerprint(request, settings.ip_hash_salt)):
                raise ProblemError("QUOTA_EXCEEDED", "The daily anonymous quick-job quota has been reached.")
        graph = analyze_graph(analysis.edges, analysis.symbols)
        docs = document_symbols(analysis.symbols)
        job_id = str(uuid4())
        warnings: list[dict] = [{"code": item["code"], "file": item["file"]} for item in analysis.file_errors]
        if redaction_count > 0:
            warnings.append({"code": "SECRETS_REDACTED", "count": redaction_count})
        label = source.get("url", "pasted.py") if isinstance(source.get("url"), str) and source.get("url") else "pasted.py"
        job = {
            "job_id": job_id,
            "status": "done" if mode == "quick" else "planned",
            "mode": mode,
            "owner_user_id": user.user_id,
            "client_hash": client_fingerprint(request, settings.ip_hash_salt),
            "redaction_count": redaction_count,
            "stats": {
                "files": sum(1 for item in analysis.files if item.get("python")),
                "symbols": len(analysis.symbols),
                "bytes": source_bytes,
            },
            "warnings": warnings,
            "analysis": analysis.to_dict(),
            "graph": graph,
            "docs": docs,
            "tree": render_tree(analysis.symbols),
            "overview": render_overview(analysis.symbols),
            "source": {"kind": kind, "label": label, "commit_sha": commit_sha},
        }
        _store().save_job(job)
        metrics = current_app.extensions.get("codescribe_metrics")
        if metrics is not None:
            metrics.record_job(status=job["status"], latency_ms=round((time.perf_counter() - started) * 1000), degraded=bool(warnings))
        response = jsonify(_payload(job))
        response.status_code = 200 if mode == "quick" else 202
        if idem_key and idem_scope:
            current_app.extensions["idempotency"].complete(idem_scope, idem_key, _payload(job), response.status_code)
        return response
    except Exception:
        if idem_key and idem_scope:
            current_app.extensions["idempotency"].abort(idem_scope, idem_key)
        raise


@api_bp.get("/jobs/<job_id>")
def get_job(job_id: str):
    return jsonify(_payload(_job(job_id)))


@api_bp.post("/jobs/<job_id>/advance")
def advance(job_id: str):
    job = _job(job_id)
    settings = current_app.config["CODESCRIBE"]
    executor = current_app.extensions.get("pipeline_executor")
    if executor is None:
        executor = PipelineExecutor(
            router=build_router(settings),
            metrics=current_app.extensions.get("codescribe_metrics"),
            fault_inject=settings.fault_inject,
            store=_store(),
            lease_seconds=settings.lease_seconds,
        )
        current_app.extensions["pipeline_executor"] = executor
    try:
        value = executor.advance(job, budget_seconds=settings.advance_budget_seconds, max_attempts=settings.max_attempts, overload_max_leased=settings.overload_max_leased)
    except RuntimeError as exc:
        if str(exc) == "OVERLOADED":
            raise ProblemError("OVERLOADED", "The executor is temporarily full.", retry_after_seconds=1) from exc
        raise
    finally:
        # Persist the result even when a fault injection simulates a worker
        # crash; the leased symbol is then eligible for a later retry.
        _store().save_job(job)
    metrics = current_app.extensions.get("codescribe_metrics")
    if metrics is not None and value.get("done"):
        metrics.record_job(status=value.get("status", "done"), latency_ms=0, degraded=bool(value.get("degraded_count")))
    return jsonify(value)


@api_bp.get("/jobs")
@require_auth
def list_jobs():
    user = current_user()
    raw_limit = request.args.get("limit", "20")
    try:
        limit = min(max(int(raw_limit), 1), 100)
    except (TypeError, ValueError) as exc:
        raise ProblemError("UNSUPPORTED_SOURCE", "The limit parameter must be an integer.") from exc
    cursor = request.args.get("cursor")
    offset = int(cursor) if cursor and cursor.isdigit() else 0
    store = _store()
    if hasattr(store, "list_jobs"):
        items = store.list_jobs(user.user_id, limit, offset)
    else:
        jobs = [job for job in store.jobs.values() if job.get("owner_user_id") == user.user_id]
        items = [_payload(job) for job in sorted(jobs, key=lambda item: item["job_id"], reverse=True)[offset : offset + limit]]
    next_cursor = str(offset + limit) if len(items) == limit else None
    return jsonify({"items": items, "next_cursor": next_cursor})


@api_bp.get("/me/export")
@require_auth
def export_user_data():
    user = current_user()
    store = _store()
    if hasattr(store, "export_user_data"):
        value = store.export_user_data(user.user_id)
    else:
        value = {"jobs": [_payload(job) for job in store.jobs.values() if job.get("owner_user_id") == user.user_id], "audit": [entry for entry in getattr(store, "audit", []) if entry.get("actor") == user.user_id]}
    _audit("export_data", user.user_id)
    return jsonify(value)


@api_bp.delete("/me/data")
@require_auth
def erase_user_data():
    user = current_user()
    store = _store()
    if hasattr(store, "erase_user_data"):
        store.erase_user_data(user.user_id)
    else:
        for job_id in [job_id for job_id, job in store.jobs.items() if job.get("owner_user_id") == user.user_id]:
            del store.jobs[job_id]
        _audit("erase_data", user.user_id, detail={"retained": "minimal audit record"})
    return ("", 204)


@api_bp.get("/jobs/<job_id>/tree")
def get_tree(job_id: str):
    return jsonify(_job(job_id)["tree"])


@api_bp.get("/jobs/<job_id>/symbols/<path:symbol_id>")
def get_symbol(job_id: str, symbol_id: str):
    from urllib.parse import unquote

    job = _job(job_id)
    candidates = (symbol_id, unquote(symbol_id))
    symbol = next((item for item in job["analysis"]["symbols"] if item["id"] in candidates), None)
    if symbol is None:
        raise ProblemError("NOT_FOUND", "The requested symbol was not found.")
    resolved_id = symbol["id"]
    meta = (job.get("symbol_meta") or {}).get(resolved_id, {})
    value = dict(symbol)
    value["doc"] = job["docs"].get(resolved_id)
    value["doc_tier"] = meta.get("doc_tier", "offline")
    value["grounding"] = meta.get("grounding", {"score": 1.0, "badge": "green", "issues": []})
    value["provenance"] = meta.get("provenance", {"provider": "offline", "model": None, "cache_hit": False, "prompt_version": None, "commit": (job.get("source") or {}).get("commit_sha")})
    value["calls"] = [{"target": edge["target"], "confidence": edge["confidence"]} for edge in job["analysis"]["edges"] if edge["source"] == resolved_id and edge["type"] == "calls"]
    value["called_by"] = [{"source": edge["source"], "confidence": edge["confidence"]} for edge in job["analysis"]["edges"] if edge["target"] == resolved_id and edge["type"] == "calls"]
    return jsonify(value)


@api_bp.get("/jobs/<job_id>/graph")
def get_graph(job_id: str):
    return jsonify(_job(job_id)["graph"])


@api_bp.get("/jobs/<job_id>/diagram")
def get_diagram(job_id: str):
    job = _job(job_id)
    try:
        depth = int(request.args.get("depth", 3))
    except (TypeError, ValueError) as exc:
        raise ProblemError("UNSUPPORTED_SOURCE", "The depth parameter must be an integer.") from exc
    try:
        value = render_mermaid(job["analysis"]["symbols"], job["analysis"]["edges"], request.args.get("type", "architecture"), request.args.get("root"), depth)
    except ValueError as exc:
        raise ProblemError("UNSUPPORTED_SOURCE", "The requested diagram type is unsupported.") from exc
    return jsonify(value)


@api_bp.get("/jobs/<job_id>/insights")
def get_insights(job_id: str):
    job = _job(job_id)
    graph = job["graph"]
    return jsonify({"central": sorted([{"id": key, "rank": value} for key, value in graph["pagerank"].items()], key=lambda item: item["rank"], reverse=True), "cycles": graph["cycles"], "entry_points": [item["id"] for item in job["analysis"]["symbols"] if item.get("is_entry_point")], "dead_code_candidates": graph["dead_code_candidates"], "coverage": graph["docstring_coverage"], "hotspots": []})


@api_bp.get("/jobs/<job_id>/overview")
def get_overview(job_id: str):
    return jsonify(_job(job_id)["overview"])


@api_bp.get("/jobs/<job_id>/export")
def get_export(job_id: str):
    job = _job(job_id)
    value = {"overview": job["overview"], "symbols": job["analysis"]["symbols"], "graph": job["graph"], "docs": job["docs"]}
    value["diagrams"] = [
        render_mermaid(job["analysis"]["symbols"], job["analysis"]["edges"], diagram_type)
        for diagram_type in ("architecture", "callflow", "class")
    ]
    format_name = request.args.get("format", "json")
    if format_name == "json":
        return Response(export_json(value), mimetype="application/json", headers={"Content-Disposition": f"attachment; filename={job_id}.json"})
    if format_name == "md":
        from app.render.export import export_bundle
        return Response(export_bundle(value), mimetype="application/zip", headers={"Content-Disposition": f"attachment; filename={job_id}-docs.zip"})
    if format_name == "html":
        from app.render.export import export_bundle
        return Response(export_bundle(value, html_mode=True), mimetype="application/zip", headers={"Content-Disposition": f"attachment; filename={job_id}-html.zip"})
    raise ProblemError("UNSUPPORTED_SOURCE", "The requested export format is unsupported.")


@api_bp.delete("/jobs/<job_id>")
def delete_job(job_id: str):
    _job(job_id)
    user = current_user()
    _store().delete_job(job_id)
    _audit("delete_job", user.user_id or "anonymous", job_id)
    return ("", 204)
