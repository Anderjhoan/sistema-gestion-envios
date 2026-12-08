import logging

from fastapi import APIRouter, Depends, HTTPException
from mysql.connector import Error as MySQLError
from mysql.connector import errors as mysql_errors

from datetime import date

from fastapi import Query

from app.auth import get_current_user
from app.auditoria import registrar as registrar_auditoria
from app.database import get_connection
from app.exportacion import csv_stream_response
from app.facturas import FACTURA_SELECT, emitir_factura, factura_out, row_a_factura, tasa_para_facturar
from app.filtros import texto_busqueda, validar_rango
from app.routers.paquetes import _obtener_fila
from app.schemas import FacturaCreate, FacturaListaOut, FacturaOut

logger = logging.getLogger("sistema_envios")

router = APIRouter(prefix="/paquetes", tags=["facturas"])


@router.post("/{paquete_id}/factura", response_model=FacturaOut, status_code=201)
def crear_factura(
    paquete_id: int,
    datos: FacturaCreate,
    usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _obtener_fila(cursor, paquete_id, bloquear=True)
        if fila[8] == "Cancelado":
            raise HTTPException(
                status_code=400,
                detail="No se puede facturar un paquete cancelado",
            )
        tasa = tasa_para_facturar(cursor)
        resultado = emitir_factura(cursor, fila, datos, usuario, tasa)
        registrar_auditoria(
            cursor,
            usuario=usuario,
            entidad="factura",
            accion="pago",
            entidad_id=resultado.id,
            entidad_codigo=resultado.correlativo,
            detalle=(
                f"Emisión de factura {resultado.correlativo} — "
                f"{resultado.paquete.codigo}: {resultado.total_usd} USD / "
                f"{resultado.total_ves} Bs. — {resultado.metodo_pago}"
                + (f" (Ref.: {resultado.referencia_pago})" if resultado.referencia_pago else "")
            )[:500],
            datos_despues=resultado.model_dump(mode="json"),
        )
        conn.commit()
        return resultado
    except mysql_errors.IntegrityError as exc:
        conn.rollback()
        logger.error("Error de integridad al emitir factura para paquete %s: %s", paquete_id, exc)
        raise HTTPException(status_code=409, detail="El paquete ya tiene una factura emitida")
    except MySQLError as exc:
        conn.rollback()
        logger.error("Error de MySQL al emitir factura para paquete %s: %s", paquete_id, exc)
        raise
    except HTTPException:
        conn.rollback()
        raise
    except Exception as exc:
        conn.rollback()
        logger.exception("Error inesperado al emitir factura para paquete %s: %s", paquete_id, exc)
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{paquete_id}/factura", response_model=FacturaOut)
def consultar_factura(
    paquete_id: int,
    _usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        _obtener_fila(cursor, paquete_id)
        cursor.execute("SELECT id FROM facturas WHERE paquete_id = %s", (paquete_id,))
        fila = cursor.fetchone()
        if fila is None:
            raise HTTPException(status_code=404, detail="El paquete no tiene factura emitida")
        return factura_out(cursor, fila[0])
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


# Listado general de facturas (para filtros, reportes y exportación).
router_facturas = APIRouter(prefix="/facturas", tags=["facturas"])


def _filtros_facturas(metodo_pago, usuario_id, desde, hasta, q):
    where, params = [], []
    if metodo_pago:
        where.append("f.metodo_pago = %s")
        params.append(metodo_pago)
    if usuario_id is not None:
        where.append("f.usuario_id = %s")
        params.append(usuario_id)
    if desde is not None:
        where.append("f.fecha_emision >= %s")
        params.append(desde)
    if hasta is not None:
        where.append("f.fecha_emision <= %s")
        params.append(hasta)
    if q:
        where.append(
            "(f.correlativo LIKE %s OR f.paquete_codigo LIKE %s OR "
            "f.remitente LIKE %s OR f.destinatario LIKE %s OR f.referencia_pago LIKE %s)"
        )
        params.extend([f"%{q}%"] * 5)
    return (" WHERE " + " AND ".join(where) if where else ""), tuple(params)


@router_facturas.get("", response_model=FacturaListaOut)
def listar_facturas(
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    metodo_pago: str | None = Query(None, max_length=30),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    q: str | None = Query(None, max_length=100),
    _usuario: dict = Depends(get_current_user),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula, params = _filtros_facturas(metodo_pago, usuario_id, inicio, fin, texto_busqueda(q))
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT COUNT(*), COALESCE(SUM(total_usd), 0), COALESCE(SUM(total_ves), 0) "
            f"FROM facturas f{clausula}",
            params,
        )
        total, suma_usd, suma_ves = cursor.fetchone()
        offset = (pagina - 1) * por_pagina
        cursor.execute(
            FACTURA_SELECT + f"{clausula} "
            "ORDER BY f.fecha_emision DESC, f.id DESC LIMIT %s OFFSET %s",
            params + (por_pagina, offset),
        )
        return {
            "total": int(total),
            "pagina": pagina,
            "por_pagina": por_pagina,
            "items": [row_a_factura(fila) for fila in cursor.fetchall()],
            "totales": {
                "cantidad": int(total),
                "total_usd": str(suma_usd),
                "total_ves": str(suma_ves),
            },
        }
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


COLUMNAS_FACTURAS_CSV = (
    "correlativo", "fecha_emision", "paquete_codigo", "remitente", "destinatario",
    "destino_ciudad", "subtotal_usd", "iva_usd", "total_usd", "tasa_bcv",
    "total_ves", "metodo_pago", "referencia_pago", "usuario_nombre",
)


@router_facturas.get("/export.csv")
def exportar_facturas_csv(
    metodo_pago: str | None = Query(None, max_length=30),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    q: str | None = Query(None, max_length=100),
    _usuario: dict = Depends(get_current_user),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula, params = _filtros_facturas(metodo_pago, usuario_id, inicio, fin, texto_busqueda(q))
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            FACTURA_SELECT + f"{clausula} ORDER BY f.fecha_emision DESC, f.id DESC",
            params,
        )
        filas = []
        while True:
            lote = cursor.fetchmany(500)
            if not lote:
                break
            for fila in lote:
                f = row_a_factura(fila).model_dump(mode="json")
                filas.append({**f, **f["paquete"]})
        return csv_stream_response("facturas", list(COLUMNAS_FACTURAS_CSV), filas)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
