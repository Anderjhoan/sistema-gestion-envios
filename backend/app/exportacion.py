"""Serialización a CSV con BOM UTF-8 para Excel (sin dependencias).

Se usa `;` como separador (configuración regional es-VE) y se neutralizan las
fórmulas anteponiendo `'` a los valores que empiezan con = + - @.
"""

from fastapi import Response

SEPARADOR = ";"
PELIGROSOS = ("=", "+", "-", "@")


def _celda(valor) -> str:
    if valor is None:
        return ""
    texto = str(valor)
    if texto[:1] in PELIGROSOS:
        texto = "'" + texto
    if any(c in texto for c in (SEPARADOR, '"', "\n", "\r")):
        return '"' + texto.replace('"', '""') + '"'
    return texto


def _csv_headers(nombre: str) -> dict:
    return {
        "Content-Disposition": f'attachment; filename="{nombre}.csv"',
        "Cache-Control": "no-store",
    }


def csv_response(nombre: str, columnas: list[str], filas: list[dict]) -> Response:
    lineas = [SEPARADOR.join(_celda(c) for c in columnas)]
    for fila in filas:
        lineas.append(SEPARADOR.join(_celda(fila.get(c)) for c in columnas))
    contenido = "\ufeff" + "\r\n".join(lineas) + "\r\n"
    return Response(
        content=contenido.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers=_csv_headers(nombre),
    )


def csv_stream_response(nombre: str, columnas: list[str], iterador) -> Response:
    """Construye el CSV a partir de un iterable de filas (ej. lotes de fetchmany).

    El contenido sigue siendo un Response completo (no StreamingResponse) para
    mantener el mismo contrato y cabeceras que csv_response, pero las filas se
    consumen en lotes en lugar de materializarse de golpe en una lista.
    """
    lineas = [SEPARADOR.join(_celda(c) for c in columnas)]
    for fila in iterador:
        lineas.append(SEPARADOR.join(_celda(fila.get(c)) for c in columnas))
    contenido = "\ufeff" + "\r\n".join(lineas) + "\r\n"
    return Response(
        content=contenido.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers=_csv_headers(nombre),
    )


def lotes(cursor, tamano: int = 500):
    """Itera un cursor con fetchmany() hasta agotarlo, en lotes de `tamano`."""
    while True:
        filas = cursor.fetchmany(tamano)
        if not filas:
            break
        yield from filas
