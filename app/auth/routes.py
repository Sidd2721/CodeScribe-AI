"""Authentication and public configuration routes."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, make_response

from app.auth import UserCtx, current_user, require_auth
from app.config import Settings

auth_bp = Blueprint("auth", __name__)


def _default_quota(ctx: UserCtx, settings: Settings) -> dict[str, int]:
    if not ctx.signed_in:
        return {"standard_jobs_remaining_today": 0, "limit": 0}
    limit = settings.user_daily_standard_jobs
    return {"standard_jobs_remaining_today": limit, "limit": limit}


def _resolve_quota(ctx: UserCtx, settings: Settings) -> dict[str, int]:
    try:
        from app.quota import get_quota  # type: ignore[import-not-found]
    except (ImportError, ModuleNotFoundError):
        return _default_quota(ctx, settings)
    return get_quota(ctx)


@auth_bp.get("/config")
def get_config():
    """Return public frontend configuration including Clerk publishable key."""

    settings: Settings = current_app.config["CODESCRIBE"]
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
    """Return the current authentication state and daily quota."""

    settings: Settings = current_app.config["CODESCRIBE"]
    ctx = current_user()
    quota = _resolve_quota(ctx, settings)
    response = make_response(
        jsonify(
            {
                "signed_in": ctx.signed_in,
                "user_id": ctx.user_id,
                "quota": quota,
            }
        )
    )
    response.headers["Cache-Control"] = "no-store"
    return response


@auth_bp.get("/me/private-check")
@require_auth
def get_me_private_check():
    """Protected auth check endpoint."""
    ctx = current_user()
    return jsonify({"signed_in": ctx.signed_in, "user_id": ctx.user_id})
