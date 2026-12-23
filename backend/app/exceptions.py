from typing import Any


class HTTPBaseException(Exception):
    code = 500
    message = "Erreur interne"

    def __init__(self, message: str | None = None, extra_details: dict[str, Any] | None = None):
        self.message = message or self.message
        self.extra_details = extra_details
        super().__init__(self.message)


class NotFound(HTTPBaseException):
    code = 404
    message = "Introuvable"


class Forbidden(HTTPBaseException):
    code = 403
    message = "Acces refuse"


class Conflict(HTTPBaseException):
    code = 409
    message = "Conflit"


class BadRequest(HTTPBaseException):
    code = 400
    message = "Requete invalide"


class ServiceUnavailable(HTTPBaseException):
    code = 503
    message = "Service indisponible"


class FileTooLarge(HTTPBaseException):
    code = 413
    message = "Fichier trop lourd"
