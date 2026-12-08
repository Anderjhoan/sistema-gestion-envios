"""Limitador de intentos en memoria, sin dependencias externas.

Pensado para el proceso único de uvicorn de este proyecto. Si se ejecuta con
varios workers, el estado no se comparte; en ese caso haría falta un backend
compartido (por ejemplo, una tabla MySQL).
"""

import os
import threading
import time
from collections import defaultdict

from fastapi import HTTPException, Request

HABILITADO = os.getenv("RATE_LIMIT_ENABLED", "1") not in ("0", "false", "False")

INTENTOS_LOGIN = int(os.getenv("LOGIN_INTENTOS", "5"))
VENTANA_LOGIN_MIN = int(os.getenv("LOGIN_VENTANA_MINUTOS", "5"))
INTENTOS_LOGIN_IP = int(os.getenv("LOGIN_INTENTOS_IP", "20"))
SOLICITUDES_RECUPERACION = int(os.getenv("RECUPERACION_SOLICITUDES", "3"))
VENTANA_RECUPERACION_MIN = int(os.getenv("RECUPERACION_VENTANA_MINUTOS", "15"))
CAMBIO_PASSWORD_INTENTOS = int(os.getenv("CAMBIO_PASSWORD_INTENTOS", "5"))
VENTANA_PASSWORD_MIN = int(os.getenv("CAMBIO_PASSWORD_VENTANA_MINUTOS", "15"))

_lock = threading.Lock()
_intentos: dict[str, list[float]] = defaultdict(list)


def _clave_ip(request: Request) -> str:
    return request.client.host if request.client else "desconocida"


def _limpiar(clave: str, ventana: float, ahora: float) -> list[float]:
    eventos = [t for t in _intentos[clave] if ahora - t < ventana]
    if eventos:
        _intentos[clave] = eventos
    else:
        _intentos.pop(clave, None)
    return eventos


def verificar(scope: str, clave: str, maximo: int, ventana_segundos: float) -> None:
    """Lanza 429 con Retry-After si se superó el límite para la clave."""
    if not HABILITADO:
        return
    ahora = time.monotonic()
    with _lock:
        eventos = _limpiar(f"{scope}:{clave}", ventana_segundos, ahora)
        if len(eventos) >= maximo:
            restante = max(1, int(ventana_segundos - (ahora - eventos[0])) + 1)
            raise HTTPException(
                status_code=429,
                detail=f"Demasiados intentos. Intenta de nuevo en {restante} segundos.",
                headers={"Retry-After": str(restante)},
            )
        eventos.append(ahora)
        _intentos[f"{scope}:{clave}"] = eventos
        if len(_intentos) > 1000:
            for clave_antigua in list(_intentos):
                if not _limpiar(clave_antigua, 3600, ahora):
                    _intentos.pop(clave_antigua, None)


def reiniciar(scope: str, clave: str) -> None:
    """Limpia el contador tras un inicio de sesión correcto."""
    if not HABILITADO:
        return
    with _lock:
        _intentos.pop(f"{scope}:{clave}", None)


def limitar_por_ip(scope: str, maximo: int, ventana_minutos: int):
    """Dependencia FastAPI que limita por IP del cliente."""
    def dependencia(request: Request) -> None:
        verificar(scope, _clave_ip(request), maximo, ventana_minutos * 60)

    return dependencia
