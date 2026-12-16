"""RFC 9457 problem-detail responses and error hygiene."""

from __future__ import annotations

import uuid
from typing import Any

from flask import Flask, Response, g, jsonify, request
from werkzeug.exceptions import HTTPException


ERROR_STATUSES: dict[str, int] = {
    "EMPTY_INPUT": 400,
    "SYNTAX_ERROR": 400,
    "UNSUPPORTED_SOURCE": 400,
    "INVALID_URL": 400,
    "INPUT_TOO_LARGE": 413,
    "NO_PYTHON_FILES": 422,
    "UNAUTHENTICATED": 401,
    "AUTH_REQUIRED_FOR_MODE": 401,
    "NOT_FOUND": 404,
    "PRIVATE_OR_MISSING_REPO": 404,
    "IDEMPOTENCY_CONFLICT": 409,
    "RATE_LIMITED": 429,
    "QUOTA_EXCEEDED": 429,
    "UPSTREAM_FETCH_FAILED": 502,
    "OVERLOADED": 503,
    "INTERNAL": 500,
}


class ProblemError(Exception):
    """An expected API error with safe, serializable extensions."""

    def __init__(self, code: str, detail: str | None = None, **extensions: Any) -> None:
        if code not in ERROR_STATUSES:
            raise ValueError(f"unknown problem code: {code}")
        self.code = code
        self.status = ERROR_STATUSES[code]
        self.detail = detail or code.replace("_", " ").title()
        self.extensions = extensions
        super().__init__(self.detail)


def request_id() -> str:
    candidate = request.headers.get("X-Request-ID", "")
    if 1 <= len(candidate) <= 128 and all(char.isalnum() or char in "._:-" for char in candidate):
        return candidate
    return str(uuid.uuid4())


def problem_response(error: ProblemError) -> Response:
    body: dict[str, Any] = {
        "type": f"/errors/{error.code}",
        "title": error.code.replace("_", " ").title(),
        "status": error.status,
        "detail": error.detail,
        "code": error.code,
        "request_id": getattr(g, "request_id", request_id()),
    }
    body.update(error.extensions)
    response = jsonify(body)
    response.status_code = error.status
    response.content_type = "application/problem+json"
    if error.status in {429, 503} and "retry_after_seconds" in error.extensions:
        response.headers["Retry-After"] = str(error.extensions["retry_after_seconds"])
    return response


def register_error_handlers(app: Flask) -> None:
    @app.before_request
    def assign_request_id() -> None:
        g.request_id = request_id()

    @app.after_request
    def add_request_id(response: Response) -> Response:
        response.headers["X-Request-ID"] = getattr(g, "request_id", request_id())
        return response

    @app.errorhandler(ProblemError)
    def handle_problem(error: ProblemError) -> Response:
        return problem_response(error)

    @app.errorhandler(HTTPException)
    def handle_http(error: HTTPException) -> Response:
        code = "NOT_FOUND" if error.code == 404 else "INTERNAL"
        detail = "The requested resource was not found." if error.code == 404 else "The request could not be completed."
        return problem_response(ProblemError(code, detail))

    @app.errorhandler(Exception)
    def handle_unexpected(error: Exception) -> Response:
        app.logger.exception("unhandled_request_error", extra={"error_type": type(error).__name__})
        return problem_response(ProblemError("INTERNAL", "The request could not be completed."))
