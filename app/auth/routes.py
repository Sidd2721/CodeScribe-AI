"""Small auth/config routes used by the frontend integration boundary."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify

from app.auth import current_user, require_auth
from app.quota import get_quota


auth_bp = Blueprint("auth", __name__)


@auth_bp.get("/config")
def config():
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
def me():
    user = current_user()
    return jsonify({"signed_in": user.signed_in, "user_id": user.user_id, "quota": get_quota(user)})


@auth_bp.get("/me/private-check")
@require_auth
def private_check():
    user = current_user()
    return jsonify({"signed_in": True, "user_id": user.user_id})


__all__ = ["auth_bp"]
