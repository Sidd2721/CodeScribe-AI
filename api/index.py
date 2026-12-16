"""Vercel serverless entrypoint for CodeScribe AI."""

from __future__ import annotations

from pathlib import Path

from flask import send_from_directory

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"

try:
    from app import create_app

    app = create_app()
except ImportError:
    import os
    from flask import Flask, jsonify

    app = Flask(__name__)

    @app.get("/api/health")
    def _fallback_health():
        db_status = "down"
        dsn = os.environ.get("DATABASE_URL")
        if dsn:
            try:
                import psycopg

                with psycopg.connect(dsn, connect_timeout=3) as conn:
                    with conn.cursor() as cur:
                        cur.execute("SELECT 1")
                db_status = "ok"
            except Exception:
                db_status = "down"
        return jsonify(
            {
                "status": "ok",
                "db": db_status,
                "ai_enabled": os.environ.get("ENABLE_AI", "true").lower() == "true",
                "auth_mode": os.environ.get("AUTH_MODE", "dev"),
                "providers": {},
            }
        )


@app.get("/")
def _serve_index():
    """Serve public/index.html for local Flask dev (Vercel CDN serves public/ directly)."""
    return send_from_directory(PUBLIC_DIR, "index.html")


@app.get("/<path:filename>")
def _serve_public(filename: str):
    """Serve static assets from public/ for local Flask dev."""
    target = PUBLIC_DIR / filename
    if target.is_file():
        return send_from_directory(PUBLIC_DIR, filename)
    return send_from_directory(PUBLIC_DIR, "index.html")
