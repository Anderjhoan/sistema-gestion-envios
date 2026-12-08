"""Lectura y escritura del historial de estados de los paquetes."""

CAMPOS = (
    "id, paquete_id, estado_anterior, estado_nuevo, nota, "
    "usuario_id, usuario_nombre, fecha_cambio"
)


def _row_to_dict(row):
    return {
        "id": row[0],
        "paquete_id": row[1],
        "estado_anterior": row[2],
        "estado_nuevo": row[3],
        "nota": row[4],
        "usuario_id": row[5],
        "usuario_nombre": row[6],
        "fecha_cambio": row[7],
    }


def registrar_cambio(
    cursor,
    *,
    paquete_id: int,
    estado_anterior: str | None,
    estado_nuevo: str,
    usuario: dict,
    nota: str | None = None,
) -> None:
    """Registra un movimiento. Debe llamarse antes del commit de la transacción."""
    cursor.execute(
        "INSERT INTO paquete_historial "
        "(paquete_id, estado_anterior, estado_nuevo, nota, usuario_id, usuario_nombre) "
        "VALUES (%s, %s, %s, %s, %s, %s)",
        (
            paquete_id,
            estado_anterior,
            estado_nuevo,
            nota,
            usuario["id"],
            usuario["nombre_completo"],
        ),
    )


def obtener_historial(cursor, paquete_id: int) -> list[dict]:
    """Devuelve los movimientos del más reciente al más antiguo."""
    cursor.execute(
        f"SELECT {CAMPOS} FROM paquete_historial "
        "WHERE paquete_id = %s ORDER BY fecha_cambio DESC, id DESC",
        (paquete_id,),
    )
    return [_row_to_dict(row) for row in cursor.fetchall()]
