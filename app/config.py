"""Validated environment configuration for the application."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Mapping


def _int(env: Mapping[str, str], name: str, default: int) -> int:
    value = env.get(name)
    if value is None or value == "":
        return default
    try:
        parsed = int(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer") from exc
    if parsed < 0:
        raise ValueError(f"{name} must not be negative")
    return parsed


def _float(env: Mapping[str, str], name: str, default: float) -> float:
    value = env.get(name)
    if value is None or value == "":
        return default
    try:
        parsed = float(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be a number") from exc
    if parsed < 0:
        raise ValueError(f"{name} must not be negative")
    return parsed


def _bool(env: Mapping[str, str], name: str, default: bool) -> bool:
    value = env.get(name)
    if value is None or value == "":
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(f"{name} must be a boolean")


@dataclass(frozen=True, slots=True)
class Settings:
    """Application settings with safe defaults for local development."""

    env: str = "local"
    auth_mode: str = "dev"
    database_url: str | None = None
    test_database_url: str | None = None
    clerk_publishable_key: str | None = None
    clerk_secret_key: str | None = None
    clerk_jwt_key: str | None = None
    clerk_authorized_parties: tuple[str, ...] = ()
    gemini_api_key: str | None = None
    groq_api_key: str | None = None
    cerebras_api_key: str | None = None
    openrouter_api_key: str | None = None
    ip_hash_salt: str = "local-development-only"
    enable_ai: bool = True
    daily_budgets: dict[str, int] | None = None
    fake_llm: bool = False
    fake_mode: str = "ok"
    live_llm_tests: bool = False
    fault_inject: str | None = None
    log_level: str = "INFO"
    github_base_override: str | None = None
    anon_max_paste_bytes: int = 50_000
    max_paste_bytes: int = 200_000
    max_upload_bytes: int = 4_000_000
    max_repo_bytes: int = 8_000_000
    max_files: int = 400
    max_file_bytes: int = 300_000
    max_symbols: int = 1_500
    max_decompressed_bytes: int = 30_000_000
    advance_budget_seconds: float = 40.0
    advance_concurrency: int = 4
    lease_seconds: int = 60
    max_attempts: int = 3
    overload_max_leased: int = 40
    job_ttl_hours_anon: int = 24
    job_ttl_days_user: int = 14
    user_daily_standard_jobs: int = 5
    anon_daily_quick_jobs: int = 20

    def __post_init__(self) -> None:
        if self.env == "production" and self.auth_mode != "clerk":
            raise RuntimeError("AUTH_MODE=clerk is required when ENV=production")
        if self.auth_mode not in {"dev", "clerk"}:
            raise ValueError("AUTH_MODE must be dev or clerk")
        if self.env not in {"local", "preview", "production", "test"}:
            raise ValueError("ENV must be local, preview, production, or test")

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Settings":
        values = os.environ if env is None else env
        parties = tuple(
            item.strip()
            for item in values.get("CLERK_AUTHORIZED_PARTIES", "").split(",")
            if item.strip()
        )
        budgets: dict[str, int] | None = None
        raw_budgets = values.get("DAILY_BUDGETS")
        if raw_budgets:
            try:
                decoded = json.loads(raw_budgets)
                if not isinstance(decoded, dict) or any(
                    not isinstance(key, str) or not isinstance(value, int) or value < 0
                    for key, value in decoded.items()
                ):
                    raise ValueError
                budgets = decoded
            except (json.JSONDecodeError, ValueError) as exc:
                raise ValueError("DAILY_BUDGETS must be a JSON object of non-negative integers") from exc

        return cls(
            env=values.get("ENV", "local").strip().lower(),
            auth_mode=values.get("AUTH_MODE", "dev").strip().lower(),
            database_url=values.get("DATABASE_URL") or None,
            test_database_url=values.get("TEST_DATABASE_URL") or None,
            clerk_publishable_key=values.get("CLERK_PUBLISHABLE_KEY") or None,
            clerk_secret_key=values.get("CLERK_SECRET_KEY") or None,
            clerk_jwt_key=values.get("CLERK_JWT_KEY") or None,
            clerk_authorized_parties=parties,
            gemini_api_key=values.get("GEMINI_API_KEY") or None,
            groq_api_key=values.get("GROQ_API_KEY") or None,
            cerebras_api_key=values.get("CEREBRAS_API_KEY") or None,
            openrouter_api_key=values.get("OPENROUTER_API_KEY") or None,
            ip_hash_salt=values.get("IP_HASH_SALT", "local-development-only"),
            enable_ai=_bool(values, "ENABLE_AI", True),
            daily_budgets=budgets,
            fake_llm=_bool(values, "CODESCRIBE_FAKE_LLM", False),
            fake_mode=values.get("CODESCRIBE_FAKE_MODE", "ok"),
            live_llm_tests=_bool(values, "LIVE_LLM_TESTS", False),
            fault_inject=values.get("FAULT_INJECT") or None,
            log_level=values.get("LOG_LEVEL", "INFO").upper(),
            github_base_override=values.get("GITHUB_BASE_OVERRIDE") or None,
            anon_max_paste_bytes=_int(values, "ANON_MAX_PASTE_BYTES", 50_000),
            max_paste_bytes=_int(values, "MAX_PASTE_BYTES", 200_000),
            max_upload_bytes=_int(values, "MAX_UPLOAD_BYTES", 4_000_000),
            max_repo_bytes=_int(values, "MAX_REPO_BYTES", 8_000_000),
            max_files=_int(values, "MAX_FILES", 400),
            max_file_bytes=_int(values, "MAX_FILE_BYTES", 300_000),
            max_symbols=_int(values, "MAX_SYMBOLS", 1_500),
            max_decompressed_bytes=_int(values, "MAX_DECOMPRESSED_BYTES", 30_000_000),
            advance_budget_seconds=_float(values, "ADVANCE_BUDGET_SECONDS", 40.0),
            advance_concurrency=_int(values, "ADVANCE_CONCURRENCY", 4),
            lease_seconds=_int(values, "LEASE_SECONDS", 60),
            max_attempts=_int(values, "MAX_ATTEMPTS", 3),
            overload_max_leased=_int(values, "OVERLOAD_MAX_LEASED", 40),
            job_ttl_hours_anon=_int(values, "JOB_TTL_HOURS_ANON", 24),
            job_ttl_days_user=_int(values, "JOB_TTL_DAYS_USER", 14),
            user_daily_standard_jobs=_int(values, "USER_DAILY_STANDARD_JOBS", 5),
            anon_daily_quick_jobs=_int(values, "ANON_DAILY_QUICK_JOBS", 20),
        )

    @property
    def limits(self) -> dict[str, int | float]:
        return {
            "anon_max_paste_bytes": self.anon_max_paste_bytes,
            "max_paste_bytes": self.max_paste_bytes,
            "max_upload_bytes": self.max_upload_bytes,
            "max_repo_bytes": self.max_repo_bytes,
            "max_files": self.max_files,
            "max_file_bytes": self.max_file_bytes,
            "max_symbols": self.max_symbols,
            "max_decompressed_bytes": self.max_decompressed_bytes,
            "advance_budget_seconds": self.advance_budget_seconds,
            "advance_concurrency": self.advance_concurrency,
            "lease_seconds": self.lease_seconds,
            "max_attempts": self.max_attempts,
            "overload_max_leased": self.overload_max_leased,
            "job_ttl_hours_anon": self.job_ttl_hours_anon,
            "job_ttl_days_user": self.job_ttl_days_user,
            "user_daily_standard_jobs": self.user_daily_standard_jobs,
            "anon_daily_quick_jobs": self.anon_daily_quick_jobs,
        }
