"""Networkless Clerk JWT verification with JWKS fallback."""

from __future__ import annotations

import base64
from typing import Any

import httpx
import jwt
from clerk_backend_api.security import AuthenticateRequestOptions, authenticate_request

from app.errors import ProblemError

_JWKS_CLIENTS: dict[str, jwt.PyJWKClient] = {}


def _derive_fapi_domain(publishable_key: str) -> str | None:
    """Extract the Clerk Frontend API domain from a publishable key."""
    parts = publishable_key.split("_", 2)
    if len(parts) != 3:
        return None
    encoded = parts[2]
    padded = encoded + "=" * (-len(encoded) % 4)
    try:
        decoded = base64.b64decode(padded).decode("utf-8").rstrip("$").strip()
    except Exception:
        return None
    return decoded or None


def _normalize_pem(raw_key: str) -> str:
    return raw_key.replace("\\n", "\n").strip()


def _verify_with_sdk(
    token: str,
    request_url: str,
    request_method: str,
    headers: dict[str, str],
    jwt_key: str,
    authorized_parties: list[str] | None,
    secret_key: str | None,
) -> str:
    req_headers = dict(headers)
    req_headers["Authorization"] = f"Bearer {token}"
    httpx_req = httpx.Request(request_method, request_url, headers=req_headers)
    options = AuthenticateRequestOptions(
        secret_key=secret_key or None,
        jwt_key=_normalize_pem(jwt_key),
        authorized_parties=authorized_parties,
        accepts_token=["session_token"],
    )
    state = authenticate_request(httpx_req, options)
    if not state.is_signed_in:
        raise ProblemError("UNAUTHENTICATED", "Invalid or expired session token.")

    claims: dict[str, Any] = getattr(state, "payload", None) or {}
    state_token = getattr(state, "token", None)
    if not claims and isinstance(state_token, str):
        claims = jwt.decode(
            state_token,
            options={"verify_signature": False, "verify_exp": False},
        )
    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub:
        raise ProblemError("UNAUTHENTICATED", "Session token missing subject.")
    return sub


def _verify_with_jwks(
    token: str,
    publishable_key: str,
    authorized_parties: list[str] | None,
) -> str:
    domain = _derive_fapi_domain(publishable_key)
    if not domain:
        raise ProblemError("UNAUTHENTICATED", "Authentication configuration is incomplete.")
    jwks_url = f"https://{domain}/.well-known/jwks.json"
    client = _JWKS_CLIENTS.get(jwks_url)
    if client is None:
        client = jwt.PyJWKClient(jwks_url, cache_keys=True)
        _JWKS_CLIENTS[jwks_url] = client
    try:
        signing_key = client.get_signing_key_from_jwt(token)
        claims: dict[str, Any] = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            options={"require": ["exp", "sub"]},
        )
    except Exception as exc:
        raise ProblemError("UNAUTHENTICATED", "Invalid or expired session token.") from exc

    if authorized_parties:
        azp = claims.get("azp")
        if not isinstance(azp, str) or azp not in authorized_parties:
            raise ProblemError("UNAUTHENTICATED", "Token authorized party is not permitted.")

    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub:
        raise ProblemError("UNAUTHENTICATED", "Session token missing subject.")
    return sub


def verify_bearer_token(
    token: str,
    request_url: str,
    request_method: str,
    headers: dict[str, str],
    settings: Any,
) -> str:
    """Verify a Clerk session token and return its `sub` claim."""
    parties = list(settings.clerk_authorized_parties) if settings.clerk_authorized_parties else None

    if settings.clerk_jwt_key:
        return _verify_with_sdk(
            token=token,
            request_url=request_url,
            request_method=request_method,
            headers=headers,
            jwt_key=settings.clerk_jwt_key,
            authorized_parties=parties,
            secret_key=settings.clerk_secret_key,
        )

    if settings.clerk_publishable_key:
        return _verify_with_jwks(
            token=token,
            publishable_key=settings.clerk_publishable_key,
            authorized_parties=parties,
        )

    raise ProblemError("UNAUTHENTICATED", "Clerk verification key is not configured.")
