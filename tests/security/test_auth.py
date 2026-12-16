from __future__ import annotations

from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
import jwt
import pytest

from app import create_app
from app.auth import current_user, require_auth
from app.config import Settings


@pytest.fixture(scope="module")
def rsa_keypair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    public_pem = (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("utf-8")
    )
    return private_pem, public_pem


def _mint_token(
    private_pem: str,
    *,
    sub: str = "user_2abc123",
    azp: str | None = "https://codescribe.example.com",
    exp_delta: timedelta = timedelta(minutes=5),
    nbf_delta: timedelta = timedelta(seconds=-10),
) -> str:
    now = datetime.now(tz=timezone.utc)
    payload: dict[str, object] = {
        "sub": sub,
        "iat": int(now.timestamp()),
        "nbf": int((now + nbf_delta).timestamp()),
        "exp": int((now + exp_delta).timestamp()),
        "sid": "sess_test_123",
    }
    if azp is not None:
        payload["azp"] = azp
    return jwt.encode(payload, private_pem, algorithm="RS256")


def _make_clerk_client(public_pem: str, *, env: str = "production", escaped_newlines: bool = False):
    pem_value = public_pem.replace("\n", "\\n") if escaped_newlines else public_pem
    settings = Settings.from_env(
        {
            "ENV": env,
            "AUTH_MODE": "clerk",
            "CLERK_PUBLISHABLE_KEY": "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k",
            "CLERK_JWT_KEY": pem_value,
            "CLERK_AUTHORIZED_PARTIES": "https://codescribe.example.com",
        }
    )
    app = create_app(settings)
    app.config.update(TESTING=True)

    @app.get("/api/_test-protected")
    @require_auth
    def _protected():
        ctx = current_user()
        return {"user_id": ctx.user_id, "signed_in": ctx.signed_in}

    return app.test_client()


def test_protected_route_without_token_returns_401_problem_json(rsa_keypair):
    _, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem)

    resp = client.get("/api/_test-protected")

    assert resp.status_code == 401
    assert resp.content_type == "application/problem+json"
    body = resp.get_json()
    assert body["code"] == "UNAUTHENTICATED"
    assert body["status"] == 401
    assert body["type"] == "/errors/UNAUTHENTICATED"


def test_valid_clerk_token_authenticates_me_and_protected_route(rsa_keypair):
    private_pem, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem, escaped_newlines=True)
    token = _mint_token(private_pem, sub="user_clerk_999")

    me_resp = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.headers["Cache-Control"] == "no-store"
    assert me_resp.get_json() == {
        "signed_in": True,
        "user_id": "user_clerk_999",
        "quota": {"standard_jobs_remaining_today": 5, "limit": 5},
    }

    prot_resp = client.get("/api/_test-protected", headers={"Authorization": f"Bearer {token}"})
    assert prot_resp.status_code == 200
    assert prot_resp.get_json() == {"user_id": "user_clerk_999", "signed_in": True}


def test_wrong_authorized_party_returns_401(rsa_keypair):
    private_pem, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem)
    token = _mint_token(private_pem, azp="https://evil.example.com")

    resp = client.get("/api/_test-protected", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 401
    assert resp.content_type == "application/problem+json"
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_tampered_signature_returns_401(rsa_keypair):
    private_pem, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem)
    token = _mint_token(private_pem)
    header, payload, signature = token.split(".")
    flipped_char = "A" if signature[0] != "A" else "B"
    tampered = f"{header}.{payload}.{flipped_char}{signature[1:]}"

    resp = client.get("/api/_test-protected", headers={"Authorization": f"Bearer {tampered}"})

    assert resp.status_code == 401
    assert resp.content_type == "application/problem+json"
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_expired_token_returns_401(rsa_keypair):
    private_pem, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem)
    token = _mint_token(private_pem, exp_delta=timedelta(minutes=-5))

    resp = client.get("/api/_test-protected", headers={"Authorization": f"Bearer {token}"})

    assert resp.status_code == 401
    assert resp.content_type == "application/problem+json"
    assert resp.get_json()["code"] == "UNAUTHENTICATED"


def test_x_dev_user_ignored_in_clerk_and_production_modes(rsa_keypair):
    _, public_pem = rsa_keypair
    client = _make_clerk_client(public_pem, env="production")

    resp = client.get("/api/_test-protected", headers={"X-Dev-User": "user_spoofed"})
    assert resp.status_code == 401
    assert resp.get_json()["code"] == "UNAUTHENTICATED"

    me_resp = client.get("/api/me", headers={"X-Dev-User": "user_spoofed"})
    assert me_resp.status_code == 200
    assert me_resp.get_json() == {
        "signed_in": False,
        "user_id": None,
        "quota": {"standard_jobs_remaining_today": 0, "limit": 0},
    }


def test_dev_mode_allows_x_dev_user_only_in_local_and_test():
    for env_name in ("local", "test"):
        app = create_app(Settings.from_env({"ENV": env_name, "AUTH_MODE": "dev"}))
        client = app.test_client()
        resp = client.get("/api/me", headers={"X-Dev-User": "user_dev_1"})
        assert resp.status_code == 200
        assert resp.get_json()["signed_in"] is True
        assert resp.get_json()["user_id"] == "user_dev_1"

    preview_app = create_app(Settings.from_env({"ENV": "preview", "AUTH_MODE": "dev"}))
    preview_resp = preview_app.test_client().get("/api/me", headers={"X-Dev-User": "user_dev_1"})
    assert preview_resp.status_code == 200
    assert preview_resp.get_json()["signed_in"] is False
    assert preview_resp.get_json()["user_id"] is None


def test_app_refuses_to_start_in_production_with_dev_auth(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.setenv("AUTH_MODE", "dev")

    with pytest.raises(RuntimeError, match="AUTH_MODE=clerk"):
        create_app()


def test_public_config_endpoint():
    settings = Settings.from_env(
        {
            "ENV": "local",
            "AUTH_MODE": "dev",
            "CLERK_PUBLISHABLE_KEY": "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k",
            "ENABLE_AI": "false",
        }
    )
    client = create_app(settings).test_client()

    resp = client.get("/api/config")

    assert resp.status_code == 200
    body = resp.get_json()
    assert body["auth_mode"] == "dev"
    assert body["clerk_publishable_key"] == "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k"
    assert body["ai_enabled"] is False
    assert body["limits"] == settings.limits
