import json
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from mysql.connector import Error as MySQLError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.auth import _UNAUTHORIZED_HEADERS

logger = logging.getLogger("sistema_envios")


def _registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        headers = getattr(exc, "headers", None) or {}
        if exc.status_code == 401 and "WWW-Authenticate" not in headers:
            headers = {**headers, **_UNAUTHORIZED_HEADERS}
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
            headers=headers,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        # Pydantic 2.x puede incluir objetos ValueError en `ctx`; json.dumps
        # no los serializa y convertiría un 422 legítimo en un 500.
        return JSONResponse(
            status_code=422,
            content=json.loads(
                json.dumps(
                    {"detail": "Datos de entrada invalidos", "errores": exc.errors()},
                    default=str,
                )
            ),
        )

    @app.exception_handler(MySQLError)
    async def mysql_exception_handler(request: Request, exc: MySQLError):
        logger.error("Error de MySQL en %s %s: %s", request.method, request.url.path, exc)
        return JSONResponse(
            status_code=503,
            content={"detail": "Error de base de datos. Intente nuevamente mas tarde."},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception("Error no controlado en %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "Error interno del servidor"},
        )


def instalar_manejo_errores(app: FastAPI) -> None:
    _registrar_manejadores(app)
