"""Structured logging that excludes source, tokens, and secret values."""

from __future__ import annotations

import json
import logging
import time
from typing import Any

from flask import Flask, g, request


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "time": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        request_id = getattr(record, "request_id", None) or getattr(g, "request_id", None)
        if request_id:
            payload["request_id"] = request_id
        if hasattr(record, "error_type"):
            payload["error_type"] = record.error_type
        if record.exc_info:
            payload["exception"] = type(record.exc_info[1]).__name__
        return json.dumps(payload, separators=(",", ":"))


def configure_logging(app: Flask, level: str) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    app.logger.handlers.clear()
    app.logger.addHandler(handler)
    app.logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    app.logger.propagate = False

    @app.before_request
    def _start_timer() -> None:
        g.request_started = time.monotonic()

    @app.after_request
    def _log_request(response):
        started = getattr(g, "request_started", None)
        app.logger.info(
            "request_complete",
            extra={
                "request_id": getattr(g, "request_id", None),
                "http_method": request.method,
                "http_path": request.path,
                "status": response.status_code,
                "duration_ms": round((time.monotonic() - started) * 1000, 2) if started else None,
            },
        )
        return response
