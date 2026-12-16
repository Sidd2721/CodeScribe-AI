"""Public routes owned by the backend scaffold."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify


api_bp = Blueprint("api", __name__)


@api_bp.get("/health")
def health():
    settings = current_app.config["CODESCRIBE"]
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
            "db": "ok" if settings.database_url else "down",
            "ai_enabled": settings.enable_ai,
            "auth_mode": settings.auth_mode,
            "providers": providers,
        }
    )
