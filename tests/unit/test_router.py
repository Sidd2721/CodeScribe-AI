from __future__ import annotations

import httpx

from app.llm import FakeProvider, GeminiProvider, GroqProvider, OpenRouterProvider, ProviderError, Router


def test_fake_provider_modes_are_deterministic():
    assert '"summary"' in FakeProvider("ok").generate("facts").text
    assert "invalid json" in FakeProvider("invalid_json").generate("facts").text
    assert "nonexistent_identifier" in FakeProvider("hallucinate").generate("facts").text


def test_router_failover_and_offline_kill_switch():
    class Failing:
        name = "first"

        def generate(self, prompt):
            raise ProviderError("down", retryable=False)

    second = FakeProvider("ok")
    router = Router([Failing(), second], max_retries=0)
    assert router.generate("facts").provider == "fake"
    assert Router([second], enable_ai=False).generate("facts").provider == "offline"


def test_budget_and_breaker_are_respected():
    provider = FakeProvider("rate_limit")
    router = Router([provider], budgets={"fake": 10}, max_retries=0, breaker_threshold=1, cooldown_seconds=60)
    assert router.generate("facts").provider == "offline"
    assert router.generate("facts").provider == "offline"
    assert provider.calls == 1


def test_openai_compatible_adapter_shape():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer key"
        assert request.url.path.endswith("/chat/completions")
        return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}], "usage": {"total_tokens": 4}})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    response = GroqProvider("key", "model", client=client).generate("hello")
    assert response.text == "ok" and response.tokens == 4
    response = OpenRouterProvider("key", "model", client=client).generate("hello")
    assert response.text == "ok"


def test_gemini_adapter_shape():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-goog-api-key"] == "key"
        assert request.url.path.endswith(":generateContent")
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "ok"}]}}], "usageMetadata": {"totalTokenCount": 5}})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    response = GeminiProvider("key", "model", client=client).generate("hello")
    assert response.text == "ok" and response.tokens == 5
