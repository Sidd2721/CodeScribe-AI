"""Clerk and local-dev authentication helpers."""

from __future__ import annotations

import base64
import logging
from collections.abc import Callable
from dataclasses import dataclass
from functools import wraps
from typing import Any, TypeVar

import httpx
from flask import current_app, g, request

from app.config import Settings
from app.errors import ProblemError

logger = logging.getLogger(__name__)

F = TypeVar("F", bound=Callable[..., Any])


@dataclass(frozen=True, slots=True)
class UserCtx:
    """Authenticated user context for the current request."""

    user_id: str | None
    signed_in: bool


def _get_settings() -> Settings:
    settings: Settings | None = current_app.config.get("CODESCRIBE")
    if settings is None:
        settings = Settings.from_env()
    if settings.env == "production" and settings.auth_mode != "clerk":
        raise RuntimeError("AUTH_MODE=clerk is required when ENV=production")
    return settings


def _normalize_pem(raw_key: str | None) -> str | None:
    if not raw_key:
        return None
    normalized = raw_key.strip().replace("\\n", "\n")
    return normalized or None


def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header:
        return None
    scheme, _, token = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def _frontend_api_domain(publishable_key: str | None) -> str | None:
    if not publishable_key:
        return None
    parts = publishable_key.split("_", 2)
    if len(parts) != 3 or not parts[2]:
        return None
    encoded = parts[2]
    padding = "=" * (-len(encoded) % 4)
    try:
        decoded = base64.b64decode(encoded + padding).decode("utf-8")
    except (ValueError, UnicodeDecodeError):
        return None
    domain = decoded.rstrip("$").strip()
    return domain or None


def _verify_with_jwks_fallback(
    token: str,
    settings: Settings,
    authorized_parties: list[str] | None,
) -> UserCtx:
    domain = _frontend_api_domain(settings.clerk_publishable_key)
    if not domain:
        return UserCtx(user_id=None, signed_in=False)

    try:
        import jwt
        from jwt import PyJWKClient

        jwks_url = f"https://{domain}/.well-known/jwks.json"
        jwk_client = PyJWKClient(jwks_url)
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            options={"verify_aud": False},
        )
    except (jwt.PyJWTError, OSError, ValueError):
        logger.warning("clerk_jwks_fallback_failed")
        return UserCtx(user_id=None, signed_in=False)

    if authorized_parties:
        azp = payload.get("azp")
        if not isinstance(azp, str) or azp not in authorized_parties:
            logger.warning("clerk_authorized_party_mismatch")
            return UserCtx(user_id=None, signed_in=False)

    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub:
        return UserCtx(user_id=None, signed_in=False)
    return UserCtx(user_id=sub, signed_in=True)


def _verify_clerk_request(settings: Settings) -> UserCtx:
    from clerk_backend_api.security import authenticate_request
    from clerk_backend_api.security.types import AuthenticateRequestOptions

    jwt_key = _normalize_pem(settings.clerk_jwt_key)
    authorized_parties = (
        list(settings.clerk_authorized_parties)
        if settings.clerk_authorized_parties
        else None
    )

    if not jwt_key and not settings.clerk_secret_key:
        token = _extract_bearer_token()
        if not token:
            return UserCtx(user_id=None, signed_in=False)
        return _verify_with_jwks_fallback(token, settings, authorized_parties)

    options = AuthenticateRequestOptions(
        secret_key=settings.clerk_secret_key,
        jwt_key=jwt_key,
        authorized_parties=authorized_parties,
        accepts_token=["session_token"],
    )
    clerk_req = httpx.Request(
        request.method,
        request.url,
        headers=dict(request.headers),
    )
    request_state = authenticate_request(clerk_req, options)
    if not request_state.is_signed_in or not request_state.payload:
        return UserCtx(user_id=None, signed_in=False)

    sub = request_state.payload.get("sub")
    if not isinstance(sub, str) or not sub:
        return UserCtx(user_id=None, signed_in=False)
    return UserCtx(user_id=sub, signed_in=True)


def current_user() -> UserCtx:
    """Resolve the current user from the request without trusting client-supplied IDs."""

    cached: UserCtx | None = getattr(g, "_codescribe_user_ctx", None)
    if cached is not None:
        return cached

    settings = _get_settings()

    if settings.auth_mode == "dev":
        if settings.env in {"local", "test"}:
            dev_user = request.headers.get("X-Dev-User", "").strip()
            ctx = UserCtx(user_id=dev_user, signed_in=True) if dev_user else UserCtx(user_id=None, signed_in=False)
        else:
            ctx = UserCtx(user_id=None, signed_in=False)
    else:
        ctx = _verify_clerk_request(settings)

    g._codescribe_user_ctx = ctx
    return ctx


def require_auth(fn: F) -> F:
    """Decorator enforcing an authenticated user on a Flask route."""

    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        ctx = current_user()
        if not ctx.signed_in or not ctx.user_id:
            raise ProblemError("UNAUTHENTICATED", "Authentication is required.")
        return fn(*args, **kwargs)

    return wrapper  # type: ignore[return-value]


__all__ = ["UserCtx", "current_user", "require_auth"]
