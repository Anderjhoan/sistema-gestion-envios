"""Despachos consolidados: agrupan paquetes de distintos remitentes/destinatarios."""
from contextlib import closing
from datetime import date, datetime, timezone
from decimal import Decimal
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
from app.historial import registrar_cambio
from app.routers.paquetes import _generar_codigo_unico as generar_codigo_paquete
from app.schemas import (
    EnvioCambioEstado,
    EnvioCreate,
    EnvioDetalleOut,
    EnvioOut,
    EnvioUpdate,
    ListaPaginada,
)

router = APIRouter(prefix="/envios", tags=["envios"])

COLUMNAS_ENVIO = (
    "id, codigo, descripcion, notas, estado, distancia_km, "
    "costo_operativo, usuario_id, fecha_creacion, origen_texto, "
    "origen_lat, origen_lon"
)

TRANSICIONES = {
    "Programado": "En ruta",
    "En ruta": "Completado",
}

ESTADOS_POR_DESTINO = {
    "En ruta": "En tránsito",
    "Completado": "Entregado",
}

INDICES_METADATOS = {
    "descripcion": 2,
    "notas": 3,
    "distancia_km": 5,
    "costo_operativo": 6,
    "origen_texto": 9,
    "origen_lat": 10,
    "origen_lon": 11,
}


def _codigo_envio_existe(cursor, codigo: str) -> bool:
    cursor.execute("SELECT 1 FROM envios WHERE codigo = %s LIMIT 1", (codigo,))
    return cursor.fetchone() is not None


def _generar_codigo_envio(cursor) -> str:
    while True:
        fecha = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        candidato = f"DSP-{fecha}-{token_hex(3).upper()}"
        if not _codigo_envio_existe(cursor, candidato):
            return candidato


def _fila_envio(cursor, envio_id: int, bloquear: bool = False):
    sql = f"SELECT {COLUMNAS_ENVIO} FROM envios WHERE id = %s"
    if bloquear:
        sql += " FOR UPDATE"
    cursor.execute(sql, (envio_id,))
    fila = cursor.fetchone()
    if fila is None:
        raise HTTPException(status_code=404, detail="Despacho no encontrado")
    return fila


def _conteo_paquetes(cursor, envio_id: int):
    """Solo para operaciones puntuales; los listados usan el agregado del JOIN."""
    cursor.execute(
        "SELECT COUNT(*), COALESCE(SUM(peso), 0) FROM paquetes "
        "WHERE envio_id = %s AND eliminado_en IS NULL",
        (envio_id,),
    )
    fila = cursor.fetchone()
    return int(fila[0]), Decimal(str(fila[1] or 0)).quantize(Decimal("0.01"))


def _totales_desde_fila(fila, base: int = 12):
    """Lee cantidad_paquetes y peso_total de una fila con el LEFT JOIN agregado."""
    cantidad = int(fila[base] or 0)
    peso = Decimal(str(fila[base + 1] or 0)).quantize(Decimal("0.01"))
    return cantidad, peso


#COLUMNAS_ENVIO + los dos agregados del LEFT JOIN (evita N+1 en listados).
LISTADO_SELECT = (
    f"SELECT {', '.join('e.' + c for c in COLUMNAS_ENVIO.split(', '))}, "
    "COALESCE(agg.cantidad_paquetes, 0) AS cantidad_paquetes, "
    "COALESCE(agg.peso_total, 0) AS peso_total "
    "FROM envios e LEFT JOIN ("
    "SELECT envio_id, COUNT(*) AS cantidad_paquetes, SUM(peso) AS peso_total "
    "FROM paquetes WHERE eliminado_en IS NULL GROUP BY envio_id"
    ") agg ON agg.envio_id = e.id "
)


def _envio_out(fila, totales: tuple | None = None) -> EnvioOut:
    """Convierte una fila en EnvioOut. `totales` evita la consulta por despacho."""
    cantidad, peso_total = totales if totales is not None else (0, Decimal("0.00"))
    return EnvioOut(
        id=fila[0],
        codigo=fila[1],
        descripcion=fila[2],
        notas=fila[3],
        estado=fila[4],
        distancia_km=fila[5],
        costo_operativo=fila[6],
        usuario_id=fila[7],
        fecha_creacion=fila[8],
        origen_texto=fila[9],
        origen_lat=float(fila[10]) if fila[10] is not None else None,
        origen_lon=float(fila[11]) if fila[11] is not None else None,
        cantidad_paquetes=cantidad,
        peso_total=peso_total,
    )


def _snapshot_envio(cursor, fila) -> dict:
    """Snapshot plano para la auditoría (sin consultas adicionales)."""
    return {
        "id": fila[0],
        "codigo": fila[1],
        "descripcion": fila[2],
        "notas": fila[3],
        "estado": fila[4],
        "distancia_km": str(fila[5]) if fila[5] is not None else None,
        "costo_operativo": str(fila[6]) if fila[6] is not None else None,
        "usuario_id": fila[7],
        "fecha_creacion": str(fila[8]),
        "origen_texto": fila[9],
    }


def _paquetes_de_envio(cursor, envio_id: int) -> list[dict]:
    cursor.execute(
        "SELECT id, codigo, remitente, destinatario, direccion, destino_ciudad, "
        "peso, tipo, estado, costo, fecha_creacion, envio_id, remitente_cedula, "
        "destino_lat, destino_lon, origen_texto, origen_lat, origen_lon "
        "FROM paquetes WHERE envio_id = %s AND eliminado_en IS NULL ORDER BY id",
        (envio_id,),
    )
    items = []
    for row in cursor.fetchall():
        items.append(
            {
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
                "envio_codigo": None,
                "remitente_cedula": row[12],
                "destino_lat": float(row[13]) if row[13] is not None else None,
                "destino_lon": float(row[14]) if row[14] is not None else None,
                "origen_texto": row[15],
                "origen_lat": float(row[16]) if row[16] is not None else None,
                "origen_lon": float(row[17]) if row[17] is not None else None,
            }
        )
    return items


def _detalle_envio(cursor, envio_id: int) -> EnvioDetalleOut:
    fila = _fila_envio(cursor, envio_id)
    paquetes = _paquetes_de_envio(cursor, envio_id)
    for paquete in paquetes:
        paquete["envio_codigo"] = fila[1]
    totales = (
        len(paquetes),
        Decimal(str(sum(p["peso"] or 0 for p in paquetes))).quantize(Decimal("0.01")),
    )
    detalle = _envio_out(fila, totales)
    return EnvioDetalleOut(**detalle.model_dump(), paquetes=paquetes)


def _codigo_paquete_existe(cursor, codigo: str) -> bool:
    cursor.execute("SELECT 1 FROM paquetes WHERE codigo = %s LIMIT 1", (codigo,))
    return cursor.fetchone() is not None


def _validar_paquete_para_asignar(cursor, paquete_id: int) -> None:
    cursor.execute(
        "SELECT estado, envio_id FROM paquetes "
        "WHERE id = %s AND eliminado_en IS NULL FOR UPDATE",
        (paquete_id,),
    )
    fila = cursor.fetchone()
    if fila is None:
        raise HTTPException(status_code=404, detail=f"Paquete {paquete_id} no encontrado")
    if fila[0] != "Pendiente":
        raise HTTPException(
            status_code=400,
            detail=f"El paquete {paquete_id} no está en estado Pendiente",
        )
    if fila[1] is not None:
        raise HTTPException(
            status_code=409,
            detail=f"El paquete {paquete_id} ya pertenece a un despacho",
        )


def _liberar_paquetes(cursor, paquete_ids: list[int], codigo_envio: str, usuario: dict) -> None:
    for paquete_id in paquete_ids:
        cursor.execute(
            "SELECT estado FROM paquetes WHERE id = %s AND eliminado_en IS NULL FOR UPDATE",
            (paquete_id,),
        )
        fila = cursor.fetchone()
        if fila is None:
            continue
        estado = fila[0]
        if estado == "En tránsito":
            cursor.execute(
                "UPDATE paquetes SET envio_id = NULL, estado = 'Pendiente' WHERE id = %s",
                (paquete_id,),
            )
            registrar_cambio(
                cursor,
                paquete_id=paquete_id,
                estado_anterior=estado,
                estado_nuevo="Pendiente",
                usuario=usuario,
                nota=f"Despacho {codigo_envio} — liberado",
            )
        else:
            cursor.execute(
                "UPDATE paquetes SET envio_id = NULL WHERE id = %s",
                (paquete_id,),
            )


def _sincronizar_estado_paquetes(
    cursor,
    envio_id: int,
    envio_codigo: str,
    estado_destino: str,
    usuario: dict,
) -> None:
    estado_texto = getattr(estado_destino, "value", estado_destino)
    estado_paquete = ESTADOS_POR_DESTINO[estado_texto]
    nota = f"Despacho {envio_codigo} — {estado_texto}"
    cursor.execute(
        "SELECT id, estado FROM paquetes WHERE envio_id = %s AND eliminado_en IS NULL FOR UPDATE",
        (envio_id,),
    )
    paquetes = cursor.fetchall()
    for paquete_id, estado_anterior in paquetes:
        if estado_anterior == estado_paquete:
            continue
        cursor.execute(
            "UPDATE paquetes SET estado = %s WHERE id = %s",
            (estado_paquete, paquete_id),
        )
        registrar_cambio(
            cursor,
            paquete_id=paquete_id,
            estado_anterior=estado_anterior,
            estado_nuevo=estado_paquete,
            usuario=usuario,
            nota=nota,
        )


def _validar_transicion(estado_actual: str, estado_destino: str) -> None:
    esperado = TRANSICIONES.get(estado_actual)
    if esperado is None:
        raise HTTPException(
            status_code=400,
            detail="El despacho ya está completado; no se pueden hacer más cambios de estado",
        )
    if estado_destino != esperado:
        raise HTTPException(
            status_code=400,
            detail=f"Transición inválida: {estado_actual} solo puede pasar a {esperado}",
        )


def _reemplazar_paquetes(
    cursor,
    envio_id: int,
    codigo: str,
    solicitados: list[int],
    usuario: dict,
) -> None:
    cursor.execute(
        "SELECT id FROM paquetes WHERE envio_id = %s AND eliminado_en IS NULL FOR UPDATE",
        (envio_id,),
    )
    actuales = [fila[0] for fila in cursor.fetchall()]
    destino = set(solicitados)
    origen = set(actuales)

    if not destino:
        raise HTTPException(
            status_code=400,
            detail="El despacho debe conservar al menos un paquete",
        )

    _liberar_paquetes(cursor, sorted(origen - destino), codigo, usuario)

    for paquete_id in sorted(destino - origen):
        _validar_paquete_para_asignar(cursor, paquete_id)
        cursor.execute(
            "UPDATE paquetes SET envio_id = %s WHERE id = %s",
            (envio_id, paquete_id),
        )


def _actualizar_metadatos(cursor, fila, cambios: dict) -> None:
    valores = [cambios.get(campo, fila[indice]) for campo, indice in INDICES_METADATOS.items()]
    cursor.execute(
        "UPDATE envios SET descripcion = %s, notas = %s, distancia_km = %s, "
        "costo_operativo = %s, origen_texto = %s, origen_lat = %s, origen_lon = %s "
        "WHERE id = %s",
        (*valores, fila[0]),
    )


def _paquetes_con_factura(cursor, envio_id: int) -> list[str]:
    cursor.execute(
        "SELECT p.codigo FROM paquetes p "
        "JOIN facturas f ON f.paquete_id = p.id "
        "WHERE p.envio_id = %s AND p.eliminado_en IS NULL ORDER BY p.id",
        (envio_id,),
    )
    return [fila[0] for fila in cursor.fetchall()]


def _filtros_envios(estado, usuario_id, desde, hasta):
    """WHERE compartido entre listado y exportación CSV."""
    where, parametros = [], []
    if estado:
        where.append("e.estado = %s")
        parametros.append(estado)
    if usuario_id is not None:
        where.append("e.usuario_id = %s")
        parametros.append(usuario_id)
    if desde is not None:
        where.append("e.fecha_creacion >= %s")
        parametros.append(desde)
    if hasta is not None:
        where.append("e.fecha_creacion <= %s")
        parametros.append(hasta)
    return (" WHERE " + " AND ".join(where) if where else ""), tuple(parametros)


@router.get("", response_model=ListaPaginada)
def listar_envios(
    pagina: int = Query(1, ge=1, description="Número de página (empieza en 1)"),
    por_pagina: int = Query(20, ge=1, le=100, description="Elementos por página (máx. 100)"),
    estado: str | None = Query(None, description="Filtrar por estado del despacho"),
    usuario_id: int | None = Query(None, ge=1, description="Filtrar por operador"),
    desde: date | None = Query(None, description="Fecha de creación inicial"),
    hasta: date | None = Query(None, description="Fecha de creación final"),
    _usuario: dict = Depends(get_current_user),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula, parametros = _filtros_envios(estado, usuario_id, inicio, fin)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT COUNT(*) FROM envios e{clausula}",
            parametros,
        )
        total = cursor.fetchone()[0]
        offset = (pagina - 1) * por_pagina
        cursor.execute(
            LISTADO_SELECT + f"{clausula} ORDER BY e.id DESC LIMIT %s OFFSET %s",
            parametros + (por_pagina, offset),
        )
        return {
            "total": int(total),
            "pagina": pagina,
            "por_pagina": por_pagina,
            "items": [
                _envio_out(fila, _totales_desde_fila(fila)).model_dump(mode="json")
                for fila in cursor.fetchall()
            ],
        }
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


COLUMNAS_CSV = (
    "codigo", "descripcion", "estado", "cantidad_paquetes", "peso_total",
    "distancia_km", "costo_operativo", "origen_texto", "fecha_creacion",
)


@router.get("/export.csv")
def exportar_envios_csv(
    estado: str | None = Query(None),
    usuario_id: int | None = Query(None, ge=1),
    desde: date | None = Query(None),
    hasta: date | None = Query(None),
    _usuario: dict = Depends(get_current_user),
):
    inicio, fin = validar_rango(desde, hasta)
    clausula, parametros = _filtros_envios(estado, usuario_id, inicio, fin)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            LISTADO_SELECT + f"{clausula} ORDER BY e.id DESC",
            parametros,
        )
        filas = (
            _envio_out(fila, _totales_desde_fila(fila)).model_dump(mode="json")
            for fila in lotes(cursor)
        )
        return csv_stream_response("despachos", list(COLUMNAS_CSV), filas)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{envio_id}", response_model=EnvioDetalleOut)
def obtener_envio(envio_id: int, _usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        return _detalle_envio(cursor, envio_id)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("", response_model=EnvioDetalleOut, status_code=201)
def crear_envio(datos: EnvioCreate, usuario: dict = Depends(get_current_user)):
    total_paquetes = len(datos.paquetes_nuevos) + len(datos.paquetes_existentes)
    if total_paquetes < 1:
        raise HTTPException(
            status_code=400,
            detail="El despacho debe incluir al menos un paquete",
        )

    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        codigo = _generar_codigo_envio(cursor)
        try:
            cursor.execute(
                "INSERT INTO envios "
                "(codigo, descripcion, notas, estado, distancia_km, costo_operativo, "
                "usuario_id, origen_texto, origen_lat, origen_lon) "
                "VALUES (%s, %s, %s, 'Programado', %s, %s, %s, %s, %s, %s)",
                (
                    codigo,
                    datos.descripcion,
                    datos.notas,
                    datos.distancia_km,
                    datos.costo_operativo,
                    usuario["id"],
                    datos.origen_texto,
                    datos.origen_lat,
                    datos.origen_lon,
                ),
            )
            envio_id = cursor.lastrowid

            for paquete in datos.paquetes_nuevos:
                codigo_paquete = paquete.codigo or generar_codigo_paquete(cursor)
                if _codigo_paquete_existe(cursor, codigo_paquete):
                    raise HTTPException(status_code=409, detail=f"El codigo {codigo_paquete} ya existe")
                costo = paquete.costo
                if costo is None:
                    costo = calcular_costo_envio(paquete.peso, paquete.tipo)
                cursor.execute(
                    "INSERT INTO paquetes "
                    "(codigo, remitente, remitente_cedula, destinatario, direccion, "
                    "destino_ciudad, peso, tipo, estado, costo, envio_id, "
                    "origen_texto, origen_lat, origen_lon, destino_lat, destino_lon, "
                    "creado_por_id, creado_por_nombre) "
                    "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                    (
                        codigo_paquete,
                        paquete.remitente,
                        paquete.remitente_cedula,
                        paquete.destinatario,
                        paquete.direccion,
                        paquete.destino_ciudad,
                        paquete.peso,
                        paquete.tipo.value,
                        "Pendiente",
                        costo,
                        envio_id,
                        paquete.origen_texto or datos.origen_texto,
                        paquete.origen_lat if paquete.origen_lat is not None else datos.origen_lat,
                        paquete.origen_lon if paquete.origen_lon is not None else datos.origen_lon,
                        paquete.destino_lat,
                        paquete.destino_lon,
                        usuario["id"],
                        usuario["nombre_completo"],
                    ),
                )
                registrar_cambio(
                    cursor,
                    paquete_id=cursor.lastrowid,
                    estado_anterior=None,
                    estado_nuevo="Pendiente",
                    usuario=usuario,
                )

            for paquete_id in datos.paquetes_existentes:
                _validar_paquete_para_asignar(cursor, paquete_id)
                cursor.execute(
                    "UPDATE paquetes SET envio_id = %s WHERE id = %s",
                    (envio_id, paquete_id),
                )

            registrar_auditoria(
                cursor,
                usuario=usuario,
                entidad="envio",
                accion="crear",
                entidad_id=envio_id,
                entidad_codigo=codigo,
                detalle=(
                    f"Alta de despacho {codigo} con "
                    f"{len(datos.paquetes_nuevos)} paquetes nuevos y "
                    f"{len(datos.paquetes_existentes)} existentes"
                ),
                datos_despues=_snapshot_envio(cursor, _fila_envio(cursor, envio_id)),
            )
            conn.commit()
        except mysql_errors.IntegrityError:
            conn.rollback()
            raise HTTPException(status_code=409, detail="Codigo duplicado o despacho inválido")
        except Exception:
            conn.rollback()
            raise

        return _detalle_envio(cursor, envio_id)
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{envio_id}", response_model=EnvioDetalleOut)
def actualizar_envio(
    envio_id: int,
    datos: EnvioUpdate,
    usuario: dict = Depends(get_current_user),
):
    cambios = datos.model_dump(exclude_unset=True)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _fila_envio(cursor, envio_id, bloquear=True)
        codigo = fila[1]
        estado_actual = fila[4]
        estado_final = cambios.get("estado", estado_actual)
        antes = _snapshot_envio(cursor, fila)

        if estado_actual == "Completado":
            if "paquetes_existentes" in cambios:
                raise HTTPException(
                    status_code=400,
                    detail="No se pueden modificar los paquetes de un despacho completado",
                )
            if estado_final != "Completado":
                raise HTTPException(
                    status_code=400,
                    detail="No se puede cambiar el estado de un despacho completado",
                )
        else:
            if estado_final != estado_actual:
                _validar_transicion(estado_actual, estado_final)
            if estado_final == "Completado" and "paquetes_existentes" in cambios:
                raise HTTPException(
                    status_code=400,
                    detail="No se pueden modificar los paquetes al completar el despacho",
                )

        try:
            _actualizar_metadatos(cursor, fila, cambios)

            if estado_final == "Completado" and estado_final != estado_actual:
                cursor.execute(
                    "SELECT estado FROM paquetes WHERE envio_id = %s FOR UPDATE",
                    (envio_id,),
                )
                if any(fila_paq[0] in ("Entregado", "Cancelado") for fila_paq in cursor.fetchall()):
                    raise HTTPException(
                        status_code=400,
                        detail="Retire del despacho los paquetes entregados o cancelados antes de completarlo",
                    )

            if "paquetes_existentes" in cambios:
                _reemplazar_paquetes(
                    cursor,
                    envio_id,
                    codigo,
                    cambios["paquetes_existentes"],
                    usuario,
                )

            if estado_final != estado_actual:
                cursor.execute(
                    "UPDATE envios SET estado = %s WHERE id = %s",
                    (estado_final, envio_id),
                )
                _sincronizar_estado_paquetes(
                    cursor,
                    envio_id,
                    codigo,
                    estado_final,
                    usuario,
                )

            registrar_auditoria(
                cursor,
                usuario=usuario,
                entidad="envio",
                accion="cambio_estado" if estado_final != estado_actual else "editar",
                entidad_id=envio_id,
                entidad_codigo=codigo,
                detalle=(
                    f"Edición de despacho {codigo}: "
                    + ", ".join(sorted(c for c in cambios if c != "paquetes_existentes"))
                    + (f"; lote actualizado ({len(cambios['paquetes_existentes'])} paquetes)"
                       if "paquetes_existentes" in cambios else "")
                    + (f"; estado {estado_actual} → {estado_final}"
                       if estado_final != estado_actual else "")
                )[:500],
                datos_antes=antes,
                datos_despues=_snapshot_envio(cursor, _fila_envio(cursor, envio_id)),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise

        return _detalle_envio(cursor, envio_id)
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.patch("/{envio_id}/estado", response_model=EnvioDetalleOut)
def cambiar_estado_envio(
    envio_id: int,
    cambio: EnvioCambioEstado,
    usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _fila_envio(cursor, envio_id, bloquear=True)
        estado_actual = fila[4]
        antes = _snapshot_envio(cursor, fila)
        estado_destino = TRANSICIONES.get(estado_actual)
        if estado_destino is None:
            raise HTTPException(
                status_code=400,
                detail="El despacho ya está completado; no se pueden hacer más cambios de estado",
            )
        if cambio.estado != estado_destino:
            raise HTTPException(
                status_code=400,
                detail=f"Transición inválida: {estado_actual} solo puede pasar a {estado_destino}",
            )

        try:
            cursor.execute(
                "UPDATE envios SET estado = %s WHERE id = %s",
                (estado_destino, envio_id),
            )
            _sincronizar_estado_paquetes(
                cursor,
                envio_id,
                fila[1],
                estado_destino,
                usuario,
            )
            registrar_auditoria(
                cursor,
                usuario=usuario,
                entidad="envio",
                accion="cambio_estado",
                entidad_id=envio_id,
                entidad_codigo=fila[1],
                detalle=f"Despacho {fila[1]} — estado {estado_actual} → {estado_destino}",
                datos_antes=antes,
                datos_despues=_snapshot_envio(cursor, _fila_envio(cursor, envio_id)),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise

        return _detalle_envio(cursor, envio_id)
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.delete("/{envio_id}", status_code=204)
def eliminar_envio(
    envio_id: int,
    usuario: dict = Depends(require_role("admin")),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        fila = _fila_envio(cursor, envio_id, bloquear=True)
        codigo = fila[1]
        antes = _snapshot_envio(cursor, fila)
        if fila[4] == "Completado":
            raise HTTPException(
                status_code=400,
                detail="No se puede eliminar un despacho completado",
            )

        facturados = _paquetes_con_factura(cursor, envio_id)
        if facturados:
            raise HTTPException(
                status_code=400,
                detail=(
                    "No se puede eliminar el despacho: los paquetes "
                    + ", ".join(facturados)
                    + " tienen factura emitida. Libéreos del lote primero."
                ),
            )

        try:
            cursor.execute(
                "SELECT id, estado FROM paquetes WHERE envio_id = %s AND eliminado_en IS NULL FOR UPDATE",
                (envio_id,),
            )
            paquetes = cursor.fetchall()
            for paquete_id, estado in paquetes:
                if estado == "En tránsito":
                    cursor.execute(
                        "UPDATE paquetes SET envio_id = NULL, estado = 'Pendiente' WHERE id = %s",
                        (paquete_id,),
                    )
                    registrar_cambio(
                        cursor,
                        paquete_id=paquete_id,
                        estado_anterior=estado,
                        estado_nuevo="Pendiente",
                        usuario=usuario,
                        nota=f"Despacho {codigo} — eliminado",
                    )
                else:
                    cursor.execute(
                        "UPDATE paquetes SET envio_id = NULL WHERE id = %s",
                        (paquete_id,),
                    )
            cursor.execute("DELETE FROM envios WHERE id = %s", (envio_id,))
            registrar_auditoria(
                cursor,
                usuario=usuario,
                entidad="envio",
                accion="eliminar",
                entidad_id=envio_id,
                entidad_codigo=codigo,
                detalle=f"Eliminación de despacho {codigo}",
                datos_antes=antes,
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
