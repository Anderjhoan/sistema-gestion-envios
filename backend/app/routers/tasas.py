import logging

from fastapi import APIRouter, Depends, HTTPException

from app.auth import get_current_user, require_role
from app.database import get_connection
from app.schemas import TasaCambioOut, TasaCambioUpdate
from app.tasas import consultar_api_bcv, obtener_tasa_vigente, registrar_tasa

logger = logging.getLogger("sistema_envios")

router = APIRouter(prefix="/tasa-cambio", tags=["tasa-cambio"])


@router.get("", response_model=TasaCambioOut)
def consultar_tasa(_usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        return obtener_tasa_vigente(cursor)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("", response_model=TasaCambioOut)
def actualizar_tasa(
    datos: TasaCambioUpdate,
    usuario: dict = Depends(require_role("admin")),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        resultado = registrar_tasa(cursor, datos.tasa_bs_por_usd, "manual", usuario)
        conn.commit()
        return resultado
    except Exception:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("/sincronizar", response_model=TasaCambioOut)
def sincronizar_tasa(usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        anterior = obtener_tasa_vigente(cursor)
        try:
            tasa = consultar_api_bcv()
        except Exception as exc:
            logger.warning("No se pudo sincronizar la tasa BCV: %s", exc)
            if anterior.configurada:
                return anterior.model_copy(
                    update={
                        "sincronizada": False,
                        "advertencia": "No se pudo contactar la fuente. Se conserva la última tasa registrada.",
                    }
                )
            raise HTTPException(
                status_code=503,
                detail="No se pudo obtener la tasa BCV y no hay ninguna tasa registrada",
            )

        try:
            resultado = registrar_tasa(cursor, tasa, "api", usuario)
            conn.commit()
            return resultado
        except Exception:
            conn.rollback()
            raise

    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
