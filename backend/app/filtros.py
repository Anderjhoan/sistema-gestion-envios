"""Helpers compartidos para filtros de fecha y exportación."""

from datetime import date

from fastapi import HTTPException


def validar_rango(desde: date | None, hasta: date | None) -> tuple[str | None, str | None]:
    """Convierte fechas a límites inclusivos y valida el orden."""
    if desde is not None and hasta is not None and desde > hasta:
        raise HTTPException(
            status_code=400, detail="La fecha 'desde' no puede ser mayor que 'hasta'"
        )
    inicio = f"{desde.isoformat()} 00:00:00" if desde else None
    fin = f"{hasta.isoformat()} 23:59:59" if hasta else None
    return inicio, fin


def texto_busqueda(q: str | None, maximo: int = 100) -> str | None:
    if q is None:
        return None
    valor = q.strip()
    if len(valor) > maximo:
        raise HTTPException(status_code=422, detail=f"La búsqueda excede {maximo} caracteres")
    return valor or None


def rango_sql(columna: str, desde, hasta) -> tuple[list[str], list]:
    """Cláusulas `>=` / `<=` para una columna TIMESTAMP/DATETIME."""
    where, params = [], []
    if desde is not None:
        where.append(f"{columna} >= %s")
        params.append(desde)
    if hasta is not None:
        where.append(f"{columna} <= %s")
        params.append(hasta)
    return where, params
