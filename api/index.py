"""Vercel serverless entrypoint for CodeScribe AI."""

from __future__ import annotations

from pathlib import Path

from flask import send_from_directory

from app import create_app

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"
app = create_app()


class _VercelPathMiddleware:
    """Remove Vercel's function filename before Flask performs routing."""

    def __init__(self, wsgi_app):
        self.wsgi_app = wsgi_app

    def __call__(self, environ, start_response):
        prefix = "/api/index.py"
        path = environ.get("PATH_INFO", "")
        if path == prefix:
            environ["PATH_INFO"] = "/"
        elif path.startswith(f"{prefix}/"):
            environ["PATH_INFO"] = path[len(prefix) :]
        return self.wsgi_app(environ, start_response)


app.wsgi_app = _VercelPathMiddleware(app.wsgi_app)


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
