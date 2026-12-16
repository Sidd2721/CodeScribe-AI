"""Auth and public config endpoints owned by Agent C."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify

from app.auth import current_user, require_auth

auth_bp = Blueprint("auth", __name__)


@auth_bp.get("/config")
def get_config():
    """Public runtime configuration for the frontend."""
    settings = current_app.config["CODESCRIBE"]
    return jsonify(
        {
            "auth_mode": settings.auth_mode,
            "clerk_publishable_key": settings.clerk_publishable_key,
            "limits": settings.limits,
            "ai_enabled": settings.enable_ai,
        }
    )


@auth_bp.get("/me")
def get_me():
    """Return current user identity and daily quota."""
    settings = current_app.config["CODESCRIBE"]
    ctx = current_user()

    quota = None
    try:
        from app.quota import get_quota  # type: ignore[import-not-found]

        quota = get_quota(ctx)
    except (ImportError, ModuleNotFoundError):
        quota = None

    if quota is None:
        limit = settings.user_daily_standard_jobs
        quota = {
            "standard_jobs_remaining_today": limit if ctx.signed_in else 0,
            "limit": limit,
        }

    return jsonify(
        {
            "signed_in": ctx.signed_in,
            "user_id": ctx.user_id,
            "quota": quota,
        }
    )


@auth_bp.get("/me/private-check")
@require_auth
def get_me_private_check():
    """Protected auth check endpoint."""
    ctx = current_user()
    return jsonify({"signed_in": ctx.signed_in, "user_id": ctx.user_id})
