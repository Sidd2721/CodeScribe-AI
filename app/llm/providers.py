"""HTTP adapters for current provider APIs.

Gemini uses ``models/{model}:generateContent`` and ``x-goog-api-key``. Groq,
Cerebras, and OpenRouter use the OpenAI-compatible chat-completions shape with
Bearer authentication. All HTTP is injected or created with explicit
timeouts; provider responses are normalized before reaching the pipeline.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any

import httpx


class ProviderError(RuntimeError):
    def __init__(self, message: str, *, status_code: int | None = None, retryable: bool = True) -> None:
        self.status_code = status_code
        self.retryable = retryable
        super().__init__(message)


@dataclass(frozen=True, slots=True)
class ProviderResponse:
    text: str
    provider: str
    model: str
    tokens: int = 0
    latency_ms: int = 0


def _error(response: httpx.Response) -> ProviderError:
    retryable = response.status_code in {408, 425, 429} or response.status_code >= 500
    return ProviderError(f"provider returned HTTP {response.status_code}", status_code=response.status_code, retryable=retryable)


class Provider:
    name = "provider"

    def __init__(self, api_key: str, model: str, *, client: httpx.Client | None = None, timeout: float = 30.0) -> None:
        self.api_key = api_key
        self.model = model
        self.client = client or httpx.Client(timeout=httpx.Timeout(timeout, connect=min(5.0, timeout)))

    def generate(self, prompt: str) -> ProviderResponse:
        raise NotImplementedError


class OpenAICompatibleProvider(Provider):
    endpoint = ""

    def generate(self, prompt: str) -> ProviderResponse:
        started = time.perf_counter()
        try:
            response = self.client.post(
                self.endpoint,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": "user", "content": prompt}], "temperature": 0},
            )
        except httpx.TimeoutException as exc:
            raise ProviderError("provider request timed out", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError("provider request failed", retryable=True) from exc
        if response.status_code >= 400:
            raise _error(response)
        try:
            body = response.json()
            text = body["choices"][0]["message"]["content"]
            usage = body.get("usage", {})
            tokens = int(usage.get("total_tokens", 0))
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderError("provider returned an invalid response", retryable=False) from exc
        if not isinstance(text, str):
            raise ProviderError("provider returned non-text content", retryable=False)
        return ProviderResponse(text, self.name, self.model, tokens, round((time.perf_counter() - started) * 1000))


class GroqProvider(OpenAICompatibleProvider):
    name = "groq"
    endpoint = "https://api.groq.com/openai/v1/chat/completions"


class CerebrasProvider(OpenAICompatibleProvider):
    name = "cerebras"
    endpoint = "https://api.cerebras.ai/v1/chat/completions"


class OpenRouterProvider(OpenAICompatibleProvider):
    name = "openrouter"
    endpoint = "https://openrouter.ai/api/v1/chat/completions"


class GeminiProvider(Provider):
    name = "gemini"
    endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def generate(self, prompt: str) -> ProviderResponse:
        started = time.perf_counter()
        try:
            response = self.client.post(
                self.endpoint.format(model=self.model),
                headers={"x-goog-api-key": self.api_key, "Content-Type": "application/json"},
                json={"contents": [{"role": "user", "parts": [{"text": prompt}]}]},
            )
        except httpx.TimeoutException as exc:
            raise ProviderError("provider request timed out", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError("provider request failed", retryable=True) from exc
        if response.status_code >= 400:
            raise _error(response)
        try:
            body: dict[str, Any] = response.json()
            text = body["candidates"][0]["content"]["parts"][0]["text"]
            tokens = int(body.get("usageMetadata", {}).get("totalTokenCount", 0))
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderError("provider returned an invalid response", retryable=False) from exc
        if not isinstance(text, str):
            raise ProviderError("provider returned non-text content", retryable=False)
        return ProviderResponse(text, self.name, self.model, tokens, round((time.perf_counter() - started) * 1000))
