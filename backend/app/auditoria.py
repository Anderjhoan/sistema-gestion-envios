"""Registro y consulta de auditoría interna (logs_auditoria).

Complementa a app/historial.py: ese módulo guarda el historial público de
estados de paquetes; aquí se registra TODA operación relevante. Todas las
escrituras se hacen con el cursor de la transacción en curso, antes del commit.
"""

import json

# El listado paginado no arrastra los LONGTEXT (datos_antes/datos_despues).
# Se cargan solo en el detalle de un registro (obtener) y en la exportación CSV.
CAMPOS = (
    "id, fecha, usuario_id, usuario_nombre, entidad, entidad_id, "
    "entidad_codigo, accion, detalle, datos_antes, datos_despues, ip"
)
CAMPOS_LISTA = (
    "id, fecha, usuario_id, usuario_nombre, entidad, entidad_id, "
    "entidad_codigo, accion, detalle, ip"
)

ENTIDADES = ("paquete", "envio", "factura", "usuario", "tasa")
ACCIONES = (
    "crear", "editar", "anular", "cambio_estado", "pago", "eliminar",
    "asignar", "liberar",
)


def _json(value) -> str | None:
    if value is None:
        return None
    try:
        return json.dumps(value, default=str, ensure_ascii=False)
    except (TypeError, ValueError):
        return str(value)[:4000]


def _row_to_dict(row, pesados: bool = True) -> dict:
    datos = {
        "id": row[0],
        "fecha": row[1],
        "usuario_id": row[2],
        "usuario_nombre": row[3],
        "entidad": row[4],
        "entidad_id": row[5],
        "entidad_codigo": row[6],
        "accion": row[7],
        "detalle": row[8],
        "ip": row[9] if not pesados else row[11],
    }
    if pesados:
        datos["datos_antes"] = row[9]
        datos["datos_despues"] = row[10]
    return datos


def registrar(
    cursor,
    *,
    usuario: dict,
    entidad: str,
    accion: str,
    entidad_id: int | None = None,
    entidad_codigo: str | None = None,
    detalle: str | None = None,
    datos_antes=None,
    datos_despues=None,
    ip: str | None = None,
) -> None:
    """Inserta un evento. Llamar antes del commit de la transacción."""
    if entidad not in ENTIDADES or accion not in ACCIONES:
        raise ValueError(f"Entidad o acción de auditoría no válida: {entidad}/{accion}")
    cursor.execute(
        "INSERT INTO logs_auditoria "
        "(usuario_id, usuario_nombre, entidad, entidad_id, entidad_codigo, "
        "accion, detalle, datos_antes, datos_despues, ip) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            usuario.get("id"),
            usuario.get("nombre_completo"),
            entidad,
            entidad_id,
            (str(entidad_codigo)[:50] if entidad_codigo else None),
            accion,
            (str(detalle)[:500] if detalle else None),
            _json(datos_antes),
            _json(datos_despues),
            (str(ip)[:45] if ip else None),
        ),
    )


def _filtros(entidad, accion, usuario_id, desde, hasta, q):
    where = []
    params: list = []
    if entidad:
        where.append("entidad = %s")
        params.append(entidad)
    if accion:
        where.append("accion = %s")
        params.append(accion)
    if usuario_id is not None:
        where.append("usuario_id = %s")
        params.append(usuario_id)
    if desde is not None:
        where.append("fecha >= %s")
        params.append(desde)
    if hasta is not None:
        where.append("fecha <= %s")
        params.append(hasta)
    if q:
        where.append("(entidad_codigo LIKE %s OR detalle LIKE %s OR usuario_nombre LIKE %s)")
        params.extend([f"%{q}%"] * 3)
    return (" WHERE " + " AND ".join(where) if where else ""), tuple(params)


def listar(
    cursor,
    *,
    pagina: int = 1,
    por_pagina: int = 20,
    entidad: str | None = None,
    accion: str | None = None,
    usuario_id: int | None = None,
    desde=None,
    hasta=None,
    q: str | None = None,
) -> dict:
    clausula, params = _filtros(entidad, accion, usuario_id, desde, hasta, q)
    cursor.execute(f"SELECT COUNT(*) FROM logs_auditoria{clausula}", params)
    total = int(cursor.fetchone()[0])
    offset = (pagina - 1) * por_pagina
    cursor.execute(
        f"SELECT {CAMPOS_LISTA} FROM logs_auditoria{clausula} "
        "ORDER BY fecha DESC, id DESC LIMIT %s OFFSET %s",
        params + (por_pagina, offset),
    )
    return {
        "total": total,
        "pagina": pagina,
        "por_pagina": por_pagina,
        "items": [_row_to_dict(row, pesados=False) for row in cursor.fetchall()],
    }


def obtener(cursor, registro_id: int) -> dict | None:
    """Detalle completo de un evento, incluyendo los JSON pesados."""
    cursor.execute(f"SELECT {CAMPOS} FROM logs_auditoria WHERE id = %s", (registro_id,))
    fila = cursor.fetchone()
    return _row_to_dict(fila) if fila is not None else None


def listar_para_exportacion(
    cursor,
    *,
    entidad: str | None = None,
    accion: str | None = None,
    usuario_id: int | None = None,
    desde=None,
    hasta=None,
    q: str | None = None,
):
    """Devuelve un generador que consume el cursor en lotes (no materializa todo)."""
    clausula, params = _filtros(entidad, accion, usuario_id, desde, hasta, q)
    cursor.execute(
        f"SELECT {CAMPOS} FROM logs_auditoria{clausula} ORDER BY fecha DESC, id DESC",
        params,
    )
    while True:
        filas = cursor.fetchmany(500)
        if not filas:
            break
        for fila in filas:
            yield _row_to_dict(fila)
