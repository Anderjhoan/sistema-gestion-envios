"""Consulta de auditoría interna (solo administradores)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auditoria import ACCIONES, ENTIDADES, obtener, listar, listar_para_exportacion
from app.auth import require_role
from app.database import get_connection
from app.exportacion import csv_stream_response
from app.exportacion import csv_response
from app.filtros import texto_busqueda, validar_rango
from app.schemas import AuditoriaOut, ListaPaginada

router = APIRouter(prefix="/auditoria", tags=["auditoria"])


@router.get("", response_model=ListaPaginada)
def listar_auditoria(
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    entidad: str | None = Query(None),
    accion: str | None = Query(None),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    q: str | None = Query(None, max_length=100),
    _admin: dict = Depends(require_role("admin")),
):
    if entidad is not None and entidad not in ENTIDADES:
        raise HTTPException(
            status_code=422, detail=f"Entidad no válida. Use: {', '.join(ENTIDADES)}"
        )
    if accion is not None and accion not in ACCIONES:
        raise HTTPException(
            status_code=422, detail=f"Acción no válida. Use: {', '.join(ACCIONES)}"
        )
    inicio, fin = validar_rango(desde, hasta)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        resultado = listar(
            cursor,
            pagina=pagina,
            por_pagina=por_pagina,
            entidad=entidad,
            accion=accion,
            usuario_id=usuario_id,
            desde=inicio,
            hasta=fin,
            q=texto_busqueda(q),
        )
        resultado["items"] = [AuditoriaOut(**item) for item in resultado["items"]]
        return resultado
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/export.csv")
def exportar_auditoria_csv(
    entidad: str | None = Query(None),
    accion: str | None = Query(None),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    q: str | None = Query(None, max_length=100),
    _admin: dict = Depends(require_role("admin")),
):
    if entidad is not None and entidad not in ENTIDADES:
        raise HTTPException(status_code=422, detail="Entidad no válida")
    if accion is not None and accion not in ACCIONES:
        raise HTTPException(status_code=422, detail="Acción no válida")
    inicio, fin = validar_rango(desde, hasta)
    columnas = (
        "fecha", "usuario_nombre", "entidad", "entidad_codigo", "accion",
        "detalle", "datos_antes", "datos_despues", "ip",
    )
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        filas = listar_para_exportacion(
            cursor,
            entidad=entidad,
            accion=accion,
            usuario_id=usuario_id,
            desde=inicio,
            hasta=fin,
            q=texto_busqueda(q),
        )
        return csv_stream_response("auditoria", list(columnas), filas)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{registro_id}", response_model=AuditoriaOut)
def detalle_auditoria(
    registro_id: int,
    _admin: dict = Depends(require_role("admin")),
):
    """Detalle de un evento: incluye datos_antes/datos_despues."""
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        item = obtener(cursor, registro_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Registro de auditoría no encontrado")
        return AuditoriaOut(**item)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
