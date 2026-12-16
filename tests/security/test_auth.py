"""Security tests for Clerk JWT verification, auth modes, and fail-closed production invariants."""

from __future__ import annotations

import time
from typing import Tuple

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from flask import jsonify

from app import create_app
from app.auth import require_auth
from app.config import Settings


def _generate_rsa_pair() -> Tuple[bytes, str]:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("ascii")
    return priv_pem, pub_pem


def _mint_jwt(
    private_pem: bytes,
    *,
    sub: str = "user_test_123",
    azp: str = "http://localhost:5000",
    exp_offset: int = 120,
    nbf_offset: int = -10,
) -> str:
    now = int(time.time())
    payload = {
        "sub": sub,
        "azp": azp,
        "iat": now,
        "nbf": now + nbf_offset,
        "exp": now + exp_offset,
    }
    return jwt.encode(payload, private_pem, algorithm="RS256", headers={"kid": "test-kid"})


def _make_clerk_app(pub_pem: str, authorized_parties: tuple[str, ...] = ("http://localhost:5000",)):
    settings = Settings(
        env="production",
        auth_mode="clerk",
        clerk_publishable_key="pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk",
        clerk_jwt_key=pub_pem,
        clerk_authorized_parties=authorized_parties,
    )
    app = create_app(settings)

    @app.get("/api/_test_protected")
    @require_auth
    def _protected():
        return jsonify({"ok": True})

    return app


def test_production_refuses_dev_auth_mode() -> None:
    with pytest.raises(RuntimeError, match="AUTH_MODE=clerk"):
        Settings(env="production", auth_mode="dev")


def test_valid_clerk_token_authenticates_user() -> None:
    priv_pem, pub_pem = _generate_rsa_pair()
    token = _mint_jwt(priv_pem, sub="user_abc123", azp="http://localhost:5000")
    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    resp = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["signed_in"] is True
    assert data["user_id"] == "user_abc123"
    assert "quota" in data

    prot = client.get("/api/_test_protected", headers={"Authorization": f"Bearer {token}"})
    assert prot.status_code == 200


def test_expired_token_returns_401_problem_json() -> None:
    priv_pem, pub_pem = _generate_rsa_pair()
    token = _mint_jwt(priv_pem, exp_offset=-120, nbf_offset=-240)
    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    resp = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401
    assert resp.content_type.startswith("application/problem+json")
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_wrong_authorized_party_is_rejected() -> None:
    priv_pem, pub_pem = _generate_rsa_pair()
    token = _mint_jwt(priv_pem, azp="https://evil.example.com")
    app = _make_clerk_app(pub_pem, authorized_parties=("https://app.codescribe.dev",))
    client = app.test_client()

    resp = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_tampered_token_is_rejected() -> None:
    priv_pem, pub_pem = _generate_rsa_pair()
    token = _mint_jwt(priv_pem)
    header, payload, sig = token.split(".")
    tampered_sig = ("A" if sig[0] != "A" else "B") + sig[1:]
    tampered = f"{header}.{payload}.{tampered_sig}"

    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    resp = client.get("/api/me", headers={"Authorization": f"Bearer {tampered}"})
    assert resp.status_code == 401
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_missing_token_anonymous_me_and_protected_401() -> None:
    _, pub_pem = _generate_rsa_pair()
    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    me = client.get("/api/me")
    assert me.status_code == 200
    assert me.get_json()["signed_in"] is False
    assert me.get_json()["user_id"] is None

    prot = client.get("/api/_test_protected")
    assert prot.status_code == 401
    assert prot.content_type.startswith("application/problem+json")
    assert prot.get_json()["code"] == "UNAUTHENTICATED"


def test_dev_header_ignored_in_clerk_mode() -> None:
    _, pub_pem = _generate_rsa_pair()
    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    me = client.get("/api/me", headers={"X-Dev-User": "user_spoofed"})
    assert me.status_code == 200
    assert me.get_json()["signed_in"] is False
    assert me.get_json()["user_id"] is None

    prot = client.get("/api/_test_protected", headers={"X-Dev-User": "user_spoofed"})
    assert prot.status_code == 401


def test_config_endpoint_exposes_publishable_key_only() -> None:
    _, pub_pem = _generate_rsa_pair()
    app = _make_clerk_app(pub_pem)
    client = app.test_client()

    resp = client.get("/api/config")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["auth_mode"] == "clerk"
    assert data["clerk_publishable_key"] == "pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk"
    assert "limits" in data
    assert "clerk_secret_key" not in data
    assert "clerk_jwt_key" not in data
