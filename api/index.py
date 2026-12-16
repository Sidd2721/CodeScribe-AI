"""Vercel serverless entrypoint for CodeScribe AI."""

from __future__ import annotations

try:
    from app import create_app

    app = create_app()
except ImportError:
    from flask import Flask, jsonify

    app = Flask(__name__)

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "db": "down",
                "ai_enabled": False,
                "auth_mode": "dev",
                "providers": {},
                "fallback": True,
            }
        )
