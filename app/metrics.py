"""Privacy-safe request and LLM metrics for local and Neon-backed runs."""

from __future__ import annotations

import time
from threading import Lock
from typing import Any

_COST_PER_TOKEN = {"gemini": 0.00000030, "groq": 0.00000059, "cerebras": 0.00000060, "openrouter": 0.00000200, "fake": 0.0, "offline": 0.0}


class MetricsService:
    def __init__(self, store: Any = None) -> None:
        self.store = store
        self._lock = Lock()
        self._calls: list[dict[str, Any]] = []
        self._jobs: list[dict[str, Any]] = []

    def record_llm_call(self, response: Any, *, job_id: str | None = None, outcome: str = "success", cache_hit: bool = False) -> None:
        provider = str(getattr(response, "provider", "offline"))
        tokens = int(getattr(response, "tokens", 0) or 0)
        event = {"ts": time.time(), "provider": provider, "model": getattr(response, "model", None), "latency_ms": int(getattr(response, "latency_ms", 0) or 0), "tokens": tokens, "cost_usd": round(tokens * _COST_PER_TOKEN.get(provider, 0.0), 8), "outcome": outcome, "cache_hit": bool(cache_hit), "job_id": job_id}
        with self._lock:
            self._calls.append(event)
        if self.store is not None and hasattr(self.store, "record_llm_call"):
            self.store.record_llm_call(event)

    def record_job(self, *, status: str, latency_ms: int, degraded: bool = False) -> None:
        with self._lock:
            self._jobs.append({"ts": time.time(), "status": status, "latency_ms": int(latency_ms), "degraded": bool(degraded)})

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            calls, jobs = list(self._calls), list(self._jobs)
        if self.store is not None and hasattr(self.store, "metrics_snapshot"):
            return self.store.metrics_snapshot()
        latencies = sorted(item["latency_ms"] for item in jobs)
        provider_mix: dict[str, int] = {}
        for item in calls:
            provider_mix[item["provider"]] = provider_mix.get(item["provider"], 0) + 1
        total = len(jobs)
        degraded = sum(1 for item in jobs if item["degraded"])
        errors = sum(1 for item in jobs if item["status"] in {"failed", "error"})
        return {"window": "24h", "jobs": total, "cache_hit_ratio": sum(1 for item in calls if item["cache_hit"]) / len(calls) if calls else 0.0, "provider_mix": provider_mix, "latency_ms": {"p50": _percentile(latencies, .50), "p95": _percentile(latencies, .95)}, "degraded_share": degraded / total if total else 0.0, "error_rate": errors / total if total else 0.0, "cost_estimate_usd": round(sum(float(item["cost_usd"]) for item in calls), 8)}


def _percentile(values: list[int], percentile: float) -> int:
    if not values:
        return 0
    return int(values[min(len(values) - 1, max(0, int(round((len(values) - 1) * percentile))))])


__all__ = ["MetricsService"]
