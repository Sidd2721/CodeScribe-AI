"""Authentication boundary for dev mode and Clerk session tokens."""

from __future__ import annotations

from dataclasses import dataclass
from functools import wraps
from typing import Any, Callable, TypeVar, cast

from flask import current_app, g, request

from app.errors import ProblemError


F = TypeVar("F", bound=Callable[..., Any])


@dataclass(frozen=True, slots=True)
class UserCtx:
    user_id: str | None
    signed_in: bool
    auth_source: str = "anonymous"


def _dev_user() -> UserCtx:
    settings = current_app.config["CODESCRIBE"]
    if settings.env not in {"local", "test"}:
        return UserCtx(None, False)
    user_id = request.headers.get("X-Dev-User", "").strip()
    if not user_id:
        return UserCtx(None, False)
    if len(user_id) > 255 or any(char.isspace() for char in user_id):
        raise ProblemError("UNAUTHENTICATED", "The development user identifier is invalid.")
    return UserCtx(user_id, True, "dev")


def _clerk_user() -> UserCtx:
    settings = current_app.config["CODESCRIBE"]
    if not request.headers.get("Authorization") and not request.cookies.get("__session"):
        return UserCtx(None, False)
    if not settings.clerk_jwt_key and not settings.clerk_secret_key:
        raise ProblemError("UNAUTHENTICATED", "Clerk authentication is not configured.")
    try:
        from clerk_backend_api import AuthenticateRequestOptions, authenticate_request
    except ImportError as exc:  # pragma: no cover - dependency is installed in deploy builds
        raise ProblemError("INTERNAL", "The Clerk authentication dependency is unavailable.") from exc
    try:
        state = authenticate_request(
            request,
            AuthenticateRequestOptions(
                secret_key=settings.clerk_secret_key,
                jwt_key=settings.clerk_jwt_key,
                authorized_parties=list(settings.clerk_authorized_parties),
                accepts_token=["session_token"],
            ),
        )
    except Exception as exc:  # SDK errors must never leak token details
        current_app.logger.info("clerk_authentication_rejected", extra={"error_type": type(exc).__name__})
        raise ProblemError("UNAUTHENTICATED") from exc
    signed_in = bool(getattr(state, "is_signed_in", getattr(state, "is_authenticated", False)))
    payload = getattr(state, "payload", {}) or {}
    user_id = payload.get("sub") if isinstance(payload, dict) else None
    if not signed_in or not isinstance(user_id, str) or not user_id:
        raise ProblemError("UNAUTHENTICATED")
    return UserCtx(user_id, True, "clerk")


def current_user() -> UserCtx:
    """Return the verified request principal; never trust a client user-id field."""

    cached = getattr(g, "codescribe_user", None)
    if cached is not None:
        return cast(UserCtx, cached)
    settings = current_app.config["CODESCRIBE"]
    user = _dev_user() if settings.auth_mode == "dev" else _clerk_user()
    g.codescribe_user = user
    return user


def require_auth(view: F) -> F:
    """Protect a route and return RFC 9457 401 errors for anonymous requests."""

    @wraps(view)
    def wrapped(*args: Any, **kwargs: Any) -> Any:
        user = current_user()
        if not user.signed_in:
            raise ProblemError("UNAUTHENTICATED")
        return view(*args, **kwargs)

    return cast(F, wrapped)


__all__ = ["UserCtx", "current_user", "require_auth"]
