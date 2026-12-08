from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException

from app.schemas import FacturaOut, FacturaPaqueteOut
from app.tasas import obtener_tasa_vigente


# Métodos que se pagan en efectivo: no requieren referencia de pago.
METODOS_EFECTIVO = {"Efectivo", "Efectivo USD", "Efectivo Bs."}


def _referencia_factura(datos) -> str | None:
    """Referencia obligatoria para todo método que no sea efectivo."""
    if datos.metodo_pago in METODOS_EFECTIVO:
        return None
    referencia = datos.referencia_pago or ""
    if len(referencia) < 3:
        raise HTTPException(
            status_code=400,
            detail=f"Indique la referencia de pago para el método {datos.metodo_pago}",
        )
    return referencia


def _dos_decimales(valor: Decimal) -> Decimal:
    return valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calcular_montos(subtotal: Decimal, porcentaje_iva: int, tasa: Decimal):
    subtotal = _dos_decimales(subtotal)
    iva = _dos_decimales(subtotal * Decimal(porcentaje_iva) / Decimal("100"))
    total_usd = _dos_decimales(subtotal + iva)
    total_ves = _dos_decimales(total_usd * tasa)
    return subtotal, iva, total_usd, total_ves


def _siguiente_correlativo(cursor, anio: int) -> str:
    cursor.execute(
        "INSERT INTO factura_correlativos (anio, ultimo) VALUES (%s, 1) "
        "ON DUPLICATE KEY UPDATE ultimo = ultimo + 1",
        (anio,),
    )
    cursor.execute("SELECT ultimo FROM factura_correlativos WHERE anio = %s", (anio,))
    ultimo = int(cursor.fetchone()[0])
    return f"FAC-{anio}-{ultimo:05d}"


FACTURA_SELECT = (
    "SELECT f.id, f.correlativo, f.paquete_id, f.paquete_codigo, f.remitente, "
    "f.destinatario, f.direccion, f.destino_ciudad, f.peso, f.tipo, "
    "f.subtotal_usd, f.porcentaje_iva, f.iva_usd, f.total_usd, f.tasa_bcv, "
    "f.total_ves, f.metodo_pago, f.usuario_nombre, f.fecha_emision, e.codigo, "
    "f.remitente_cedula, f.referencia_pago "
    "FROM facturas f LEFT JOIN envios e ON e.id = f.envio_id "
)


def row_a_factura(fila) -> FacturaOut:
    """Convierte una fila de FACTURA_SELECT en FacturaOut (sin consultas extra)."""
    return FacturaOut(
        id=fila[0],
        correlativo=fila[1],
        paquete=FacturaPaqueteOut(
            paquete_id=fila[2],
            codigo=fila[3],
            remitente=fila[4],
            remitente_cedula=fila[20],
            destinatario=fila[5],
            direccion=fila[6],
            destino_ciudad=fila[7],
            peso=fila[8],
            tipo=fila[9],
            envio_codigo=fila[19],
        ),
        subtotal_usd=fila[10],
        porcentaje_iva=fila[11],
        iva_usd=fila[12],
        total_usd=fila[13],
        tasa_bcv=fila[14],
        total_ves=fila[15],
        metodo_pago=fila[16],
        referencia_pago=fila[21],
        usuario_nombre=fila[17],
        fecha_emision=fila[18],
    )


def factura_out(cursor, factura_id: int) -> FacturaOut:
    """Consulta puntual por id; los listados usan row_a_factura en lote."""
    cursor.execute(FACTURA_SELECT + "WHERE f.id = %s", (factura_id,))
    return row_a_factura(cursor.fetchone())


def emitir_factura(cursor, paquete: tuple, datos, usuario: dict, tasa: Decimal) -> FacturaOut:
    cursor.execute(
        "SELECT 1 FROM facturas WHERE paquete_id = %s LIMIT 1",
        (paquete[0],),
    )
    if cursor.fetchone() is not None:
        raise HTTPException(status_code=409, detail="El paquete ya tiene una factura emitida")

    subtotal, iva, total_usd, total_ves = calcular_montos(
        paquete[9], datos.porcentaje_iva, tasa
    )
    referencia = _referencia_factura(datos)
    anio = datetime.now(timezone.utc).year
    correlativo = _siguiente_correlativo(cursor, anio)

    cursor.execute(
        "INSERT INTO facturas "
        "(correlativo, paquete_id, envio_id, paquete_codigo, remitente, remitente_cedula, "
        "destinatario, direccion, destino_ciudad, peso, tipo, subtotal_usd, porcentaje_iva, "
        "iva_usd, total_usd, tasa_bcv, total_ves, metodo_pago, referencia_pago, "
        "usuario_id, usuario_nombre) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
        (
            correlativo,
            paquete[0],
            paquete[11],
            paquete[1],
            paquete[2],
            paquete[15],
            paquete[3],
            paquete[4],
            paquete[5],
            paquete[6],
            paquete[7],
            subtotal,
            datos.porcentaje_iva,
            iva,
            total_usd,
            tasa,
            total_ves,
            datos.metodo_pago,
            referencia,
            usuario["id"],
            usuario["nombre_completo"],
        ),
    )

    return factura_out(cursor, cursor.lastrowid)


def tasa_para_facturar(cursor) -> Decimal:
    actual = obtener_tasa_vigente(cursor)
    if not actual.configurada or actual.tasa_bs_por_usd is None:
        raise HTTPException(
            status_code=409,
            detail="Configure la tasa BCV antes de emitir facturas",
        )
    return actual.tasa_bs_por_usd
