"""Authentication context, decorators, and request verification."""

from __future__ import annotations

from dataclasses import dataclass
from functools import wraps
from typing import Any, Callable, TypeVar

from flask import current_app, g, request

from app.auth.verifier import verify_bearer_token
from app.errors import ProblemError

F = TypeVar("F", bound=Callable[..., Any])


@dataclass(frozen=True, slots=True)
class UserCtx:
    """Resolved authentication context for the current request."""

    user_id: str | None
    signed_in: bool


def current_user() -> UserCtx:
    """Resolve the current user from dev headers or a verified Clerk session token."""
    cached = getattr(g, "_user_ctx", None)
    if cached is not None:
        return cached

    settings = current_app.config["CODESCRIBE"]

    if settings.auth_mode == "dev":
        if settings.env not in {"local", "test"}:
            raise ProblemError("UNAUTHENTICATED", "Dev authentication is disabled in this environment.")
        dev_user = (request.headers.get("X-Dev-User") or "").strip()
        if dev_user:
            ctx = UserCtx(user_id=dev_user, signed_in=True)
            g._user_ctx = ctx
            return ctx
        ctx = UserCtx(user_id=None, signed_in=False)
        g._user_ctx = ctx
        return ctx

    # AUTH_MODE == "clerk": never trust X-Dev-User
    auth_header = request.headers.get("Authorization", "")
    if not auth_header:
        ctx = UserCtx(user_id=None, signed_in=False)
        g._user_ctx = ctx
        return ctx

    if not auth_header.startswith("Bearer "):
        raise ProblemError("UNAUTHENTICATED", "Invalid authorization header.")

    token = auth_header[7:].strip()
    if not token:
        raise ProblemError("UNAUTHENTICATED", "Empty bearer token.")

    user_id = verify_bearer_token(
        token=token,
        request_url=request.url,
        request_method=request.method,
        headers=dict(request.headers),
        settings=settings,
    )
    ctx = UserCtx(user_id=user_id, signed_in=True)
    g._user_ctx = ctx
    return ctx


def require_auth(fn: F) -> F:
    """Decorator enforcing a signed-in user; returns 401 problem+json otherwise."""

    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        ctx = current_user()
        if not ctx.signed_in or not ctx.user_id:
            raise ProblemError("UNAUTHENTICATED", "Authentication required.")
        return fn(*args, **kwargs)

    return wrapper  # type: ignore[return-value]


__all__ = ["UserCtx", "current_user", "require_auth"]
