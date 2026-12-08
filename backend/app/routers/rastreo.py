"""Consulta pública de envíos por código (sin autenticación)."""

from fastapi import APIRouter, HTTPException, Path

from app.database import get_connection
from app.historial import obtener_historial
from app.schemas import RastreoOut

router = APIRouter(prefix="/rastreo", tags=["rastreo"])

CAMPOS = "id, codigo, estado, destinatario, tipo, destino_ciudad, fecha_creacion"


def _enmascarar(nombre: str) -> str:
    """'Juan Pérez' -> 'J*** P***'. Devuelve '***' si no hay palabras."""
    partes = [parte for parte in str(nombre).split() if parte]
    if not partes:
        return "***"
    return " ".join(f"{parte[0]}***" for parte in partes)


@router.get("/{codigo}", response_model=RastreoOut)
def rastrear(codigo: str = Path(min_length=1, max_length=50)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT {CAMPOS} FROM paquetes WHERE codigo = %s AND eliminado_en IS NULL LIMIT 1",
            (codigo.strip(),),
        )
        fila = cursor.fetchone()
        if fila is None:
            raise HTTPException(
                status_code=404,
                detail="No se encontro un paquete con ese codigo",
            )

        historial = obtener_historial(cursor, fila[0])
        return {
            "codigo": fila[1],
            "estado": fila[2],
            "destinatario": _enmascarar(fila[3]),
            "tipo": fila[4],
            "destino_ciudad": fila[5],
            "fecha_creacion": fila[6],
            "historial": [
                {
                    "estado_anterior": movimiento["estado_anterior"],
                    "estado_nuevo": movimiento["estado_nuevo"],
                    "nota": movimiento["nota"],
                    "fecha_cambio": movimiento["fecha_cambio"],
                }
                for movimiento in historial
            ],
        }
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
