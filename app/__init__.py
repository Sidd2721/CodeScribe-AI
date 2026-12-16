"""Flask application factory for CodeScribe AI."""

from __future__ import annotations

from typing import Any

from flask import Flask, request

from app.config import Settings
from app.db import create_store
from app.quota import QuotaService
from app.errors import register_error_handlers
from app.logging_setup import configure_logging
from app.metrics import MetricsService
from app.routes import api_bp
from app.security import apply_security_headers


def create_app(settings: Settings | None = None) -> Flask:
    """Create and configure the HTTP application.

    ``Settings`` validates startup-only invariants before the Flask app is
    returned.  Keeping the factory side-effect free makes it safe for tests,
    the Vercel entry point, and the local Flask CLI.
    """

    config = settings or Settings.from_env()
    app = Flask(__name__)
    app.config.from_mapping(CODESCRIBE=config)
    app.extensions["codescribe_store"] = create_store(config)
    app.extensions["codescribe_quota"] = QuotaService(config)
    app.extensions["codescribe_metrics"] = MetricsService(app.extensions["codescribe_store"])

    configure_logging(app, config.log_level)
    app.register_blueprint(api_bp, url_prefix="/api")
    register_error_handlers(app)

    @app.after_request
    def _security_headers(response):
        if request.path.startswith("/api/"):
            return apply_security_headers(response)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response

    auth_bp: Any = None
    try:
        from app.auth.routes import auth_bp  # type: ignore[import-not-found]
    except (ImportError, ModuleNotFoundError):
        pass
    if auth_bp is not None:
        app.register_blueprint(auth_bp, url_prefix="/api")

    return app


__all__ = ["create_app"]
