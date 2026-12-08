import asyncio
import logging
import os

from app.database import get_connection
from app.tasas import consultar_api_bcv, registrar_tasa

logger = logging.getLogger("sistema_envios")

INTERVALO_MINUTOS = int(os.getenv("BCV_SYNC_INTERVAL_MINUTES", "60"))
USUARIO_SISTEMA = {"id": None, "nombre_completo": "Sincronización automática"}


def _sincronizar():
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        tasa = consultar_api_bcv()
        registrar_tasa(cursor, tasa, "api", USUARIO_SISTEMA)
        conn.commit()
        logger.info("Tasa BCV sincronizada automáticamente: %s", tasa)
    except Exception as exc:
        conn.rollback()
        logger.warning("Sincronización automática de BCV fallida: %s", exc)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


async def iniciar():
    if INTERVALO_MINUTOS <= 0:
        return

    async def bucle():
        while True:
            await asyncio.sleep(INTERVALO_MINUTOS * 60)
            await asyncio.to_thread(_sincronizar)

    tarea = asyncio.create_task(bucle())

    async def detener():
        tarea.cancel()
        try:
            await tarea
        except asyncio.CancelledError:
            pass

    return detener
