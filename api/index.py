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


@app.get("/")
def serve_index():
    """Serve the static frontend shell when running locally via Flask."""
    if PUBLIC_DIR.is_dir():
        return send_from_directory(PUBLIC_DIR, "index.html")
    return ("Not Found", 404)


@app.get("/<path:asset_path>")
def serve_public_asset(asset_path: str):
    """Serve static frontend assets when running locally via Flask."""
    if asset_path.startswith("api/"):
        return ("Not Found", 404)
    target = (PUBLIC_DIR / asset_path).resolve()
    if PUBLIC_DIR.is_dir() and PUBLIC_DIR.resolve() in target.parents and target.is_file():
        return send_from_directory(PUBLIC_DIR, asset_path)
    return ("Not Found", 404)
