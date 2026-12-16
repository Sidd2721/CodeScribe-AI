"""Provider ordering, budgets, bulkheads, circuit breakers, and fallback."""

from __future__ import annotations

import random
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from threading import Lock, Semaphore
from typing import Any

from app.llm.fake import FakeProvider
from app.llm.providers import CerebrasProvider, GeminiProvider, GroqProvider, OpenRouterProvider, Provider, ProviderError, ProviderResponse


@dataclass
class _State:
    failures: int = 0
    opened_until: float = 0.0


class Router:
    def __init__(self, providers: Iterable[Any], *, enable_ai: bool = True, budgets: dict[str, int] | None = None, fallback: Callable[[str], str] | None = None, max_retries: int = 1, breaker_threshold: int = 2, cooldown_seconds: float = 30.0, bulkhead_size: int = 4, sleeper: Callable[[float], None] = time.sleep) -> None:
        self.providers = list(providers)
        self.enable_ai = enable_ai
        self.budgets = budgets or {}
        self.fallback = fallback or (lambda prompt: '{"summary":"Offline documentation.","description":"Generated from deterministic facts."}')
        self.max_retries = max_retries
        self.breaker_threshold = breaker_threshold
        self.cooldown_seconds = cooldown_seconds
        self.sleeper = sleeper
        self._states = {provider.name: _State() for provider in self.providers}
        self._counts = {provider.name: 0 for provider in self.providers}
        self._semaphores = {provider.name: Semaphore(bulkhead_size) for provider in self.providers}
        self._lock = Lock()

    def _available(self, provider: Any) -> bool:
        state = self._states[provider.name]
        with self._lock:
            if state.opened_until and state.opened_until <= time.monotonic():
                state.opened_until = 0.0
                state.failures = 0
            if state.opened_until:
                return False
            return self.budgets.get(provider.name, 2**31 - 1) > self._counts[provider.name]

    def _success(self, name: str) -> None:
        with self._lock:
            self._counts[name] += 1
            self._states[name] = _State()

    def _failure(self, name: str) -> None:
        with self._lock:
            state = self._states[name]
            state.failures += 1
            if state.failures >= self.breaker_threshold:
                state.opened_until = time.monotonic() + self.cooldown_seconds

    def generate(self, prompt: str) -> ProviderResponse:
        if not self.enable_ai:
            return ProviderResponse(self.fallback(prompt), "offline", "offline", 0)
        for provider in self.providers:
            if not self._available(provider):
                continue
            semaphore = self._semaphores[provider.name]
            if not semaphore.acquire(timeout=0.01):
                continue
            try:
                for attempt in range(self.max_retries + 1):
                    try:
                        response = provider.generate(prompt)
                        self._success(provider.name)
                        return response
                    except ProviderError as exc:
                        self._failure(provider.name)
                        if not exc.retryable or attempt >= self.max_retries:
                            break
                        self.sleeper(min(0.25, 0.02 * (2**attempt) + random.random() * 0.01))
                    except (TimeoutError, OSError):
                        self._failure(provider.name)
                        if attempt >= self.max_retries:
                            break
                        self.sleeper(min(0.25, 0.02 * (2**attempt)))
            finally:
                semaphore.release()
        return ProviderResponse(self.fallback(prompt), "offline", "offline", 0)


def build_router(settings: Any, *, client: Any = None) -> Router:
    providers: list[Any] = []
    if settings.fake_llm:
        providers.append(FakeProvider(settings.fake_mode))
    if settings.gemini_api_key:
        providers.append(GeminiProvider(settings.gemini_api_key, "gemini-2.5-flash", client=client))
    if settings.groq_api_key:
        providers.append(GroqProvider(settings.groq_api_key, "llama-3.3-70b-versatile", client=client))
    if settings.cerebras_api_key:
        providers.append(CerebrasProvider(settings.cerebras_api_key, "llama-3.3-70b", client=client))
    if settings.openrouter_api_key:
        providers.append(OpenRouterProvider(settings.openrouter_api_key, "openai/gpt-4o-mini", client=client))
    return Router(providers, enable_ai=settings.enable_ai, budgets=settings.daily_budgets)
