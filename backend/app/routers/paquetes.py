from datetime import date, datetime, timezone
from secrets import token_hex

from fastapi import APIRouter, Depends, HTTPException, Query
from mysql.connector import Error as MySQLError
from mysql.connector import errors as mysql_errors

from app.auth import get_current_user, require_role
from app.auditoria import registrar as registrar_auditoria
from app.costos import calcular_costo_envio
from app.database import get_connection
from app.exportacion import csv_stream_response, lotes
from app.filtros import validar_rango
from app.historial import registrar_cambio, obtener_historial
from app.schemas import (
    EstadoPaquete,
    HistorialOut,
    ListaPaginada,
    PaqueteCreate,
    PaqueteUpdate,
    PaqueteOut,
    TipoPaquete,
)

router = APIRouter(prefix="/paquetes", tags=["paquetes"])

# IMPORTANTE: remitente_cedula se agrega AL FINAL para no desplazar los índices
# posicionales que usan facturas.py (paquete[9] = costo, paquete[11] = envio_id)
# y routers/facturas.py (fila[8] = estado).
COLUMNAS = (
    "p.id, p.codigo, p.remitente, p.destinatario, p.direccion, p.destino_ciudad, "
    "p.peso, p.tipo, p.estado, p.costo, p.fecha_creacion, p.envio_id, e.codigo, "
    "f.id, f.correlativo, p.remitente_cedula, p.origen_texto, p.origen_lat, "
    "p.origen_lon, p.destino_lat, p.destino_lon, p.creado_por_id, p.creado_por_nombre "
)
FROM_PAQUETES = (
    "FROM paquetes p LEFT JOIN envios e ON e.id = p.envio_id "
    "LEFT JOIN facturas f ON f.paquete_id = p.id"
)
COLUMNAS_EDITABLES = {
    "codigo",
    "remitente",
    "remitente_cedula",
    "destinatario",
    "direccion",
    "destino_ciudad",
    "peso",
    "tipo",
    "estado",
    "costo",
    "origen_texto",
    "origen_lat",
    "origen_lon",
    "destino_lat",
    "destino_lon",
}


def _row_to_dict(row):
    return {
        "id": row[0],
        "codigo": row[1],
        "remitente": row[2],
        "destinatario": row[3],
        "direccion": row[4],
        "destino_ciudad": row[5],
        "peso": row[6],
        "tipo": row[7],
        "estado": row[8],
        "costo": row[9],
        "fecha_creacion": row[10],
        "envio_id": row[11],
        "envio_codigo": row[12],
        "factura_id": row[13],
        "factura_correlativo": row[14],
        "remitente_cedula": row[15],
        "origen_texto": row[16],
        "origen_lat": float(row[17]) if row[17] is not None else None,
        "origen_lon": float(row[18]) if row[18] is not None else None,
        "destino_lat": float(row[19]) if row[19] is not None else None,
        "destino_lon": float(row[20]) if row[20] is not None else None,
        "creado_por_id": row[21],
        "creado_por_nombre": row[22],
    }


def _obtener_fila(cursor, paquete_id: int, bloquear: bool = False):
    sql = f"SELECT {COLUMNAS} {FROM_PAQUETES} WHERE p.id = %s AND p.eliminado_en IS NULL"
    if bloquear:
        sql += " FOR UPDATE"
    cursor.execute(sql, (paquete_id,))
    row = cursor.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Paquete no encontrado")
    return row


def _codigo_existe(cursor, codigo: str) -> bool:
    cursor.execute("SELECT 1 FROM paquetes WHERE codigo = %s LIMIT 1", (codigo,))
    return cursor.fetchone() is not None


def _generar_codigo_unico(cursor) -> str:
    """Genera ENV-AAAAMMDDHHMMSS-<hex> y verifica que no exista en la BD."""
    while True:
        fecha = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        candidato = f"ENV-{fecha}-{token_hex(3).upper()}"
        if not _codigo_existe(cursor, candidato):
            return candidato


def _filtros_paquetes(estado, sin_despacho, destino_ciudad, tipo, usuario_id, desde, hasta):
    """Construye WHERE compartido entre listado y exportación CSV.

    Los paquetes eliminados lógicamente se ocultan por defecto. Las consultas
    que necesitan verlos (historial, auditoría, facturas) no usan este helper.
    """
    where, parametros = ["p.eliminado_en IS NULL"], []
    if estado is not None:
        where.append("p.estado = %s")
        parametros.append(estado.value if hasattr(estado, "value") else estado)
    if sin_despacho:
        where.append("p.envio_id IS NULL")
    if destino_ciudad is not None:
        where.append("p.destino_ciudad = %s")
        parametros.append(destino_ciudad)
    if tipo is not None:
        where.append("p.tipo = %s")
        parametros.append(tipo.value if hasattr(tipo, "value") else tipo)
    if usuario_id is not None:
        where.append("p.creado_por_id = %s")
        parametros.append(usuario_id)
    if desde is not None:
        where.append("p.fecha_creacion >= %s")
        parametros.append(desde)
    if hasta is not None:
        where.append("p.fecha_creacion <= %s")
        parametros.append(hasta)
    return (" WHERE " + " AND ".join(where) if where else ""), tuple(parametros)


@router.get("", response_model=ListaPaginada)
def listar_paquetes(
    pagina: int = Query(1, ge=1, description="Numero de pagina (empieza en 1)"),
    por_pagina: int = Query(20, ge=1, le=100, description="Elementos por pagina (max. 100)"),
    estado: EstadoPaquete | None = Query(None, description="Filtrar por estado"),
    sin_despacho: bool = Query(False, description="Solo paquetes sin despacho asignado"),
    destino_ciudad: str | None = Query(None, max_length=100, description="Filtrar por ciudad de destino"),
    tipo: TipoPaquete | None = Query(None, description="Filtrar por tipo"),
    usuario_id: int | None = Query(None, ge=1, description="Filtrar por operador creador"),
    desde: date | None = Query(None, description="Fecha de creación inicial"),
    hasta: date | None = Query(None, description="Fecha de creación final"),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula_where, parametros = _filtros_paquetes(
        estado, sin_despacho, destino_ciudad, tipo, usuario_id, inicio, fin
    )

    offset = (pagina - 1) * por_pagina
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT COUNT(*) {FROM_PAQUETES}{clausula_where}", tuple(parametros))
        total = cursor.fetchone()[0]

        cursor.execute(
            f"SELECT {COLUMNAS} {FROM_PAQUETES}{clausula_where} ORDER BY p.id LIMIT %s OFFSET %s",
            parametros + (por_pagina, offset),
        )
        items = [_row_to_dict(row) for row in cursor.fetchall()]
        return {
            "total": total,
            "pagina": pagina,
            "por_pagina": por_pagina,
            "items": items,
        }
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


COLUMNAS_CSV = (
    "codigo", "estado", "remitente", "remitente_cedula", "destinatario",
    "direccion", "destino_ciudad", "peso", "tipo", "costo", "envio_codigo",
    "factura_correlativo", "creado_por_nombre", "fecha_creacion",
)


@router.get("/export.csv")
def exportar_paquetes_csv(
    estado: EstadoPaquete | None = Query(None),
    sin_despacho: bool = Query(False),
    destino_ciudad: str | None = Query(None, max_length=100),
    tipo: TipoPaquete | None = Query(None),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    _usuario: dict = Depends(get_current_user),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula, parametros = _filtros_paquetes(
        estado, sin_despacho, destino_ciudad, tipo, usuario_id, inicio, fin
    )
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT {COLUMNAS} {FROM_PAQUETES}{clausula} ORDER BY p.id",
            parametros,
        )
        filas = (_row_to_dict(fila) for fila in lotes(cursor))
        return csv_stream_response("paquetes", list(COLUMNAS_CSV), filas)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{paquete_id}", response_model=PaqueteOut)
def obtener_paquete(paquete_id: int):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        return _row_to_dict(_obtener_fila(cursor, paquete_id))
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{paquete_id}/historial", response_model=list[HistorialOut])
def obtener_historial_paquete(
    paquete_id: int,
    _usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        _obtener_fila(cursor, paquete_id)
        return obtener_historial(cursor, paquete_id)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("", response_model=PaqueteOut, status_code=201)
def crear_paquete(paquete: PaqueteCreate, usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        codigo = paquete.codigo
        if codigo:
            if _codigo_existe(cursor, codigo):
                raise HTTPException(status_code=409, detail="El codigo ya existe")
        else:
            codigo = _generar_codigo_unico(cursor)

        costo = paquete.costo
        if costo is None:
            costo = calcular_costo_envio(paquete.peso, paquete.tipo)
        try:
            cursor.execute(
                "INSERT INTO paquetes "
                "(codigo, remitente, remitente_cedula, destinatario, direccion, "
                "destino_ciudad, peso, tipo, estado, costo, origen_texto, "
                "origen_lat, origen_lon, destino_lat, destino_lon, "
                "creado_por_id, creado_por_nombre) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    codigo,
                    paquete.remitente,
                    paquete.remitente_cedula,
                    paquete.destinatario,
                    paquete.direccion,
                    paquete.destino_ciudad,
                    paquete.peso,
                    paquete.tipo.value,
                    paquete.estado.value,
                    costo,
                    paquete.origen_texto,
                    paquete.origen_lat,
                    paquete.origen_lon,
                    paquete.destino_lat,
                    paquete.destino_lon,
                    usuario["id"],
                    usuario["nombre_completo"],
                ),
            )
            paquete_id = cursor.lastrowid
            registrar_cambio(
                cursor,
                paquete_id=paquete_id,
                estado_anterior=None,
                estado_nuevo=paquete.estado.value,
                usuario=usuario,
            )
            registrar_auditoria(
                cursor,
                usuario=usuario,
                entidad="paquete",
                accion="crear",
                entidad_id=paquete_id,
                entidad_codigo=codigo,
                detalle=f"Alta de paquete {codigo} — {paquete.destinatario}",
                datos_despues=_row_to_dict(_obtener_fila(cursor, paquete_id)),
            )
            conn.commit()
        except mysql_errors.IntegrityError:
            conn.rollback()
            raise HTTPException(status_code=409, detail="El codigo ya existe")

        return _row_to_dict(_obtener_fila(cursor, paquete_id))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{paquete_id}", response_model=PaqueteOut)
@router.patch("/{paquete_id}", response_model=PaqueteOut)
def actualizar_paquete(
    paquete_id: int,
    paquete: PaqueteUpdate,
    usuario: dict = Depends(get_current_user),
):
    cambios = paquete.model_dump(exclude_unset=True, exclude_none=True)
    for campo in ("origen_texto", "origen_lat", "origen_lon", "destino_lat", "destino_lon"):
        if campo in paquete.model_fields_set and getattr(paquete, campo) is None:
            cambios[campo] = None
    nota = cambios.pop("nota", None)
    if set(cambios) - COLUMNAS_EDITABLES:
        raise HTTPException(status_code=400, detail="Campos no permitidos")
    if nota is not None and "estado" not in cambios:
        raise HTTPException(
            status_code=400,
            detail="La nota solo se puede agregar cuando cambia el estado",
        )
    for campo in ("tipo", "estado"):
        if campo in cambios and cambios[campo] is not None:
            cambios[campo] = cambios[campo].value if hasattr(cambios[campo], "value") else cambios[campo]

    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _obtener_fila(cursor, paquete_id, bloquear=True)
        estado_anterior = fila[8]
        peso_actual, tipo_actual = fila[6], fila[7]
        antes = _row_to_dict(fila)

        if ("peso" in cambios or "tipo" in cambios) and "costo" not in cambios:
            peso_final = cambios.get("peso", peso_actual)
            tipo_final = cambios.get("tipo", tipo_actual)
            cambios["costo"] = calcular_costo_envio(peso_final, tipo_final)

        if cambios:
            columnas = ", ".join(f"{campo} = %s" for campo in cambios)
            valores = list(cambios.values()) + [paquete_id]
            try:
                cursor.execute(
                    f"UPDATE paquetes SET {columnas} WHERE id = %s",
                    tuple(valores),
                )
                if "estado" in cambios and cambios["estado"] != estado_anterior:
                    registrar_cambio(
                        cursor,
                        paquete_id=paquete_id,
                        estado_anterior=estado_anterior,
                        estado_nuevo=cambios["estado"],
                        usuario=usuario,
                        nota=nota,
                    )
                estado_final = cambios.get("estado", estado_anterior)
                if estado_final == "Cancelado" and estado_anterior != "Cancelado":
                    accion = "anular"
                elif "estado" in cambios and estado_final != estado_anterior:
                    accion = "cambio_estado"
                else:
                    accion = "editar"
                registrar_auditoria(
                    cursor,
                    usuario=usuario,
                    entidad="paquete",
                    accion=accion,
                    entidad_id=paquete_id,
                    entidad_codigo=antes["codigo"],
                    detalle=(
                        f"Edición de paquete {antes['codigo']}: "
                        + ", ".join(sorted(cambios))
                        + (f" — {nota}" if nota else "")
                    )[:500],
                    datos_antes=antes,
                    datos_despues=_row_to_dict(_obtener_fila(cursor, paquete_id)),
                )
                conn.commit()
            except mysql_errors.IntegrityError:
                conn.rollback()
                raise HTTPException(status_code=409, detail="El codigo ya existe")
            except Exception:
                conn.rollback()
                raise

        return _row_to_dict(_obtener_fila(cursor, paquete_id))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.delete(
    "/{paquete_id}",
    status_code=204,
    dependencies=[Depends(require_role("admin"))],
)
def eliminar_paquete(paquete_id: int, usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _obtener_fila(cursor, paquete_id, bloquear=True)
        antes = _row_to_dict(fila)
        # Borrado lógico: se conservan el historial de estados, las facturas
        # (snapshot) y las referencias de despachos/auditoría.
        cursor.execute(
            "UPDATE paquetes SET eliminado_en = NOW() WHERE id = %s AND eliminado_en IS NULL",
            (paquete_id,),
        )
        registrar_auditoria(
            cursor,
            usuario=usuario,
            entidad="paquete",
            accion="eliminar",
            entidad_id=paquete_id,
            entidad_codigo=antes["codigo"],
            detalle=f"Eliminación lógica de paquete {antes['codigo']} — {antes['destinatario']}",
            datos_antes=antes,
        )
        conn.commit()
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
