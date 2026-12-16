"""Vercel serverless entrypoint for CodeScribe AI."""

from __future__ import annotations

from pathlib import Path

from flask import send_from_directory

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"

try:
    from app import create_app
except ImportError:
    from flask import Flask, jsonify

    def create_app():  # type: ignore[misc]
        fallback_app = Flask(__name__)

        @fallback_app.get("/api/health")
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

        return fallback_app


app = create_app()
