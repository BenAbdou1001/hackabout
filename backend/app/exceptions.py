from typing import Any


class AppError(Exception):
    code = 500
    message = "Erreur interne"

    def __init__(self, message: str | None = None, extra_details: dict[str, Any] | None = None):
        self.message = message or self.message
        self.extra_details = extra_details
        super().__init__(self.message)


class NotFound(AppError):
    code = 404
    message = "Introuvable"


class Conflict(AppError):
    code = 409
    message = "Conflit"


class BadRequest(AppError):
    code = 400
    message = "Requete invalide"


class ServiceUnavailable(AppError):
    code = 503
    message = "Service indisponible"
