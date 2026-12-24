from typing import Any


class AppError(Exception):
    code = 500
    message = "Something went wrong"

    def __init__(self, message: str | None = None, extra_details: dict[str, Any] | None = None):
        self.message = message or self.message
        self.extra_details = extra_details
        super().__init__(self.message)


class Unauthorized(AppError):
    code = 401
    message = "Please log in"


class Forbidden(AppError):
    code = 403
    message = "Access denied"


class TooManyRequests(AppError):
    code = 429
    message = "Too many attempts, please try again later"


class NotFound(AppError):
    code = 404
    message = "Not found"


class Conflict(AppError):
    code = 409
    message = "Conflict"


class BadRequest(AppError):
    code = 400
    message = "Invalid request"


class ServiceUnavailable(AppError):
    code = 503
    message = "Service unavailable"
