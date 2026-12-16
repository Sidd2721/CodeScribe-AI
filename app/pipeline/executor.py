"""Lease-safe in-memory pipeline executor.

The state shape mirrors the Postgres implementation planned for production:
each symbol has a status, lease expiry, attempt count, and persisted document.
The lock protects claim/process transitions so concurrent ``advance`` calls
cannot process a symbol twice.
"""

from __future__ import annotations

import hashlib
import json
import threading
import time
from collections.abc import Callable
from typing import Any

from app.llm.prompts import PROMPT_VERSION, build_prompt, empty_doc, parse_doc_output
from app.llm.router import Router
from app.llm.providers import ProviderError
from app.llm.verifier import verify_or_offline
from app.pipeline.cache import DocumentCache, cache_key


class PipelineExecutor:
    def __init__(self, *, router: Router | None = None, cache: DocumentCache | None = None, now: Callable[[], float] = time.monotonic, metrics: Any = None, fault_inject: str | None = None, store: Any = None, lease_seconds: int = 60) -> None:
        self.router = router
        self.cache = cache or DocumentCache()
        self.now = now
        self.metrics = metrics
        self.fault_inject = fault_inject
        self.store = store
        self.lease_seconds = lease_seconds
        self._fault_symbols = 0
        self._locks: dict[str, threading.RLock] = {}
        self._locks_guard = threading.Lock()
        self._leased = 0

    def _lock(self, job_id: str) -> threading.RLock:
        with self._locks_guard:
            return self._locks.setdefault(job_id, threading.RLock())

    def _initialize(self, job: dict[str, Any]) -> None:
        if "pipeline" in job:
            return
        levels = job.get("graph", {}).get("levels", {})
        job["pipeline"] = {
            symbol["id"]: {"status": "pending", "attempts": 0, "level": levels.get(symbol["id"], 0), "locked_until": 0.0}
            for symbol in job.get("analysis", {}).get("symbols", [])
            if symbol.get("kind") not in {"module", "constant"}
        }
        job["progress_done"] = 0
        job["stage"] = "generate"
        job["cache_hits"] = 0
        job["degraded_count"] = 0

    def _candidate(self, job: dict[str, Any]) -> str | None:
        items = job["pipeline"]
        pending = [
            (state["level"], symbol_id)
            for symbol_id, state in items.items()
            if state["status"] == "pending" or (state["status"] == "leased" and state["locked_until"] <= self.now())
        ]
        if not pending:
            return None
        minimum = min(level for level, _ in pending)
        return min(symbol_id for level, symbol_id in pending if level == minimum)

    def _process(self, job: dict[str, Any], symbol_id: str, state: dict[str, Any]) -> None:
        if self.fault_inject == "db_slow":
            time.sleep(0.05)
        if self.fault_inject == "provider_429":
            raise ProviderError("fault-injected provider rate limit", status_code=429, retryable=False)
        symbol = next(item for item in job["analysis"]["symbols"] if item["id"] == symbol_id)
        dependency_hashes = [job["docs"].get(edge["target"], {}).get("summary", "") for edge in job["analysis"]["edges"] if edge["source"] == symbol_id]
        key = cache_key(symbol.get("source_hash", ""), [hashlib.sha256(value.encode()).hexdigest() for value in dependency_hashes], PROMPT_VERSION)
        cached = self.cache.get(key)
        meta_map = job.setdefault("symbol_meta", {})
        commit_sha = (job.get("source") or {}).get("commit_sha")
        if cached:
            job["docs"][symbol_id] = cached["doc"]
            job["cache_hits"] += 1
            state["status"] = "done"
            state["cache_key"] = key
            cached_provider = cached.get("provider", "offline")
            cached_grounding = cached.get("grounding") or {"score": 1.0, "badge": "green", "issues": []}
            state["grounding_score"] = cached_grounding.get("score")
            meta_map[symbol_id] = {
                "doc_tier": "offline" if cached_provider == "offline" or cached_grounding.get("badge") == "red" else "ai",
                "grounding": cached_grounding,
                "provenance": {
                    "provider": cached_provider,
                    "model": cached.get("model"),
                    "cache_hit": True,
                    "prompt_version": PROMPT_VERSION,
                    "commit": commit_sha,
                },
            }
            return
        facts = dict(symbol.get("facts", {}))
        facts.update({"file": symbol.get("file"), "qualified_name": symbol.get("qualified_name"), "parameters": symbol.get("params", [])})
        prompt = build_prompt(facts, "")
        if self.router is None:
            from app.llm.providers import ProviderResponse
            response = ProviderResponse(json.dumps(empty_doc()), "offline", "offline", 0)
        else:
            response = self.router.generate(prompt)
        if self.metrics is not None:
            self.metrics.record_llm_call(response, job_id=str(job.get("job_id")))
        text = response.text
        doc, parse_meta = parse_doc_output(text, fallback=lambda: empty_doc("invalid provider output"))
        doc, verification = verify_or_offline(doc, facts)
        if verification.badge == "red":
            job["degraded_count"] += 1
        job["docs"][symbol_id] = doc
        used_offline = response.provider == "offline" or parse_meta.get("fallback") or verification.badge == "red"
        provider_name = "offline" if used_offline else response.provider
        model_name = None if used_offline else response.model
        grounding_dict = verification.to_dict()
        state["cache_key"] = key
        state["grounding_score"] = verification.score
        meta_map[symbol_id] = {
            "doc_tier": "offline" if used_offline else "ai",
            "grounding": grounding_dict,
            "provenance": {
                "provider": provider_name,
                "model": model_name,
                "cache_hit": False,
                "prompt_version": PROMPT_VERSION,
                "commit": commit_sha,
            },
        }
        self.cache.put_if_absent(key, {"doc": doc, "provider": provider_name, "model": model_name, "grounding": grounding_dict})
        state["status"] = "done"

    def advance(self, job: dict[str, Any], *, budget_seconds: float = 40.0, max_attempts: int = 3, overload_max_leased: int = 40) -> dict[str, Any]:
        job_id = str(job["job_id"])
        lock = self._lock(job_id)
        with lock:
            self._initialize(job)
            started = self.now()
            processed = 0
            while self.now() - started < budget_seconds:
                if self.fault_inject == "crash_after_n_symbols":
                    threshold = int(job.get("fault_after_symbols", 1))
                    if processed >= threshold:
                        job["status"] = "generating"
                        raise RuntimeError("FAULT_INJECT crash_after_n_symbols")
                if self.store is not None and hasattr(self.store, "claim_next_symbol"):
                    if self.store.active_leases() >= overload_max_leased:
                        raise RuntimeError("OVERLOADED")
                    claim = self.store.claim_next_symbol(job_id, self.lease_seconds)
                    symbol_id = claim["id"] if claim else None
                    if symbol_id is not None:
                        job["pipeline"].setdefault(symbol_id, {})["attempts"] = claim["attempts"]
                else:
                    symbol_id = self._candidate(job)
                if symbol_id is None:
                    break
                state = job["pipeline"][symbol_id]
                state["status"] = "leased"
                state["locked_until"] = self.now() + 60
                self._leased += 1
                if self._leased > overload_max_leased:
                    state["status"] = "pending"
                    self._leased -= 1
                    raise RuntimeError("OVERLOADED")
                try:
                    self._process(job, symbol_id, state)
                except Exception as exc:
                    if not (self.store is not None and hasattr(self.store, "claim_next_symbol")):
                        state["attempts"] += 1
                    state["last_error"] = type(exc).__name__
                    if state["attempts"] >= max_attempts:
                        state["status"] = "failed"
                        job["docs"][symbol_id] = empty_doc("poison symbol parked after maximum attempts")
                        job["degraded_count"] += 1
                    else:
                        state["status"] = "pending"
                    if self.store is not None and hasattr(self.store, "update_symbol"):
                        self.store.update_symbol(
                            job_id,
                            symbol_id,
                            status="failed" if state["status"] == "failed" else "pending",
                            attempts=state["attempts"],
                            last_error=state["last_error"],
                            doc=job["docs"].get(symbol_id),
                        )
                finally:
                    if self.store is not None and hasattr(self.store, "update_symbol") and state["status"] == "done":
                        self.store.update_symbol(
                            job_id,
                            symbol_id,
                            status="done",
                            attempts=state.get("attempts", 0),
                            doc=job["docs"].get(symbol_id),
                            cache_key=state.get("cache_key"),
                            grounding_score=state.get("grounding_score"),
                        )
                    self._leased -= 1
                self._fault_symbols += 1
                if state["status"] in {"done", "failed"}:
                    job["progress_done"] += 1
                    processed += 1
            total = len(job["pipeline"])
            done = job["progress_done"] >= total
            if done:
                job["status"] = "done_degraded" if job.get("degraded_count") else "done"
                job["stage"] = "assemble"
            else:
                job["status"] = "generating"
            return {
                "job_id": job_id,
                "status": job["status"],
                "stage": job.get("stage", "generate"),
                "progress": {"done": job["progress_done"], "total": total},
                "cache_hits": job.get("cache_hits", 0),
                "providers": {},
                "degraded_count": job.get("degraded_count", 0),
                "done": done,
                "next_poll_ms": 500 if not done else None,
                "processed": processed,
            }


def advance_job(job: dict[str, Any], *, router: Router | None = None, budget_seconds: float = 40.0, max_attempts: int = 3, overload_max_leased: int = 40, executor: PipelineExecutor | None = None, fault_inject: str | None = None) -> dict[str, Any]:
    worker = executor or PipelineExecutor(router=router, fault_inject=fault_inject)
    return worker.advance(job, budget_seconds=budget_seconds, max_attempts=max_attempts, overload_max_leased=overload_max_leased)
