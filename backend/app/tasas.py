import logging
import os
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from urllib.error import URLError
from urllib.request import Request, urlopen

import json

from app.schemas import TASA_MAXIMA, TasaCambioOut

logger = logging.getLogger("sistema_envios")

BCV_API_URL = os.getenv("BCV_API_URL", "https://ve.dolarapi.com/v1/dolares/oficial")
BCV_API_TIMEOUT = float(os.getenv("BCV_API_TIMEOUT", "5"))


def _redondear(valor: Decimal) -> Decimal:
    return valor.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def obtener_tasa_vigente(cursor) -> TasaCambioOut:
    cursor.execute(
        "SELECT tasa_bs_por_usd, fuente, fecha_actualizacion, usuario_nombre "
        "FROM tasas_cambio ORDER BY fecha_actualizacion DESC, id DESC LIMIT 1"
    )
    fila = cursor.fetchone()
    if fila is None:
        return TasaCambioOut(configurada=False)
    return TasaCambioOut(
        tasa_bs_por_usd=fila[0],
        fuente=fila[1],
        fecha_actualizacion=fila[2],
        usuario_nombre=fila[3],
        configurada=True,
    )


def registrar_tasa(cursor, tasa: Decimal, fuente: str, usuario: dict) -> TasaCambioOut:
    tasa = _redondear(tasa)
    cursor.execute(
        "INSERT INTO tasas_cambio (tasa_bs_por_usd, fuente, usuario_id, usuario_nombre) "
        "VALUES (%s, %s, %s, %s)",
        (tasa, fuente, usuario["id"], usuario["nombre_completo"]),
    )
    return TasaCambioOut(
        tasa_bs_por_usd=tasa,
        fuente=fuente,
        fecha_actualizacion=datetime.now(timezone.utc).replace(tzinfo=None),
        usuario_nombre=usuario["nombre_completo"],
        configurada=True,
    )


def consultar_api_bcv() -> Decimal:
    peticion = Request(
        BCV_API_URL,
        headers={"User-Agent": "sistema-envios/1.0", "Accept": "application/json"},
    )
    with urlopen(peticion, timeout=BCV_API_TIMEOUT) as respuesta:
        datos = json.loads(respuesta.read().decode("utf-8"))

    valor = datos.get("promedio")
    if valor in (None, ""):
        valor = datos.get("venta")
    if valor in (None, ""):
        raise ValueError("La API no devolvió una tasa válida")

    try:
        tasa = Decimal(str(valor))
    except (InvalidOperation, ValueError):
        raise ValueError("La API devolvió un valor no numérico")

    if tasa <= 0 or tasa > TASA_MAXIMA:
        raise ValueError("La tasa devuelta está fuera de rango")
    return _redondear(tasa)
