"""Deterministic provider for tests and offline development."""

from __future__ import annotations

import json
import time

from app.llm.providers import ProviderError, ProviderResponse


class FakeProvider:
    name = "fake"

    def __init__(self, mode: str = "ok") -> None:
        self.mode = mode
        self.calls = 0

    def generate(self, prompt: str) -> ProviderResponse:
        self.calls += 1
        if self.mode == "invalid_json":
            return ProviderResponse("{invalid json", self.name, "fake", 2)
        if self.mode == "hallucinate":
            text = json.dumps({"summary": "Mentions `nonexistent_identifier`.", "description": "hallucination"})
            return ProviderResponse(text, self.name, "fake", 8)
        if self.mode == "rate_limit":
            raise ProviderError("fake rate limit", status_code=429, retryable=True)
        if self.mode == "timeout":
            raise ProviderError("fake timeout", retryable=True)
        if self.mode == "slow":
            time.sleep(0.02)
        if self.mode == "flaky" and self.calls % 3 == 0:
            raise ProviderError("fake intermittent failure", retryable=True)
        return ProviderResponse(json.dumps({"summary": "Grounded summary.", "description": prompt[:80]}), self.name, "fake", 12)
