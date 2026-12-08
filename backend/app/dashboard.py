from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from app.schemas import (
    DashboardDespachosOut,
    DashboardEstadoOut,
    DashboardFacturacionOut,
    DashboardMetodoPagoOut,
    DashboardMontoOut,
    DashboardPaqueteRecienteOut,
    DashboardPaquetesOut,
    DashboardResumenOut,
)
from app.tasas import obtener_tasa_vigente

ESTADOS_PAQUETE = ("Pendiente", "En tránsito", "Entregado", "Cancelado")
ESTADOS_ENVIO = ("Programado", "En ruta", "Completado")


def _dos_decimales(valor: Decimal) -> Decimal:
    return Decimal(str(valor or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _conteo_paquetes(cursor) -> DashboardPaquetesOut:
    cursor.execute("SELECT estado, COUNT(*) FROM paquetes WHERE eliminado_en IS NULL GROUP BY estado")
    conteos = {fila[0]: int(fila[1]) for fila in cursor.fetchall()}
    estados = {estado: conteos.pop(estado, 0) for estado in ESTADOS_PAQUETE}
    estados.update(conteos)
    cursor.execute("SELECT COUNT(*) FROM paquetes WHERE envio_id IS NULL AND eliminado_en IS NULL")
    sin_despacho = int(cursor.fetchone()[0])
    return DashboardPaquetesOut(
        total=sum(estados.values()),
        por_estado=[
            DashboardEstadoOut(estado=estado, cantidad=cantidad)
            for estado, cantidad in estados.items()
        ],
        sin_despacho=sin_despacho,
    )


def _conteo_despachos(cursor) -> DashboardDespachosOut:
    cursor.execute("SELECT estado, COUNT(*) FROM envios GROUP BY estado")
    conteos = {fila[0]: int(fila[1]) for fila in cursor.fetchall()}
    estados = {estado: conteos.pop(estado, 0) for estado in ESTADOS_ENVIO}
    estados.update(conteos)
    programados = estados.get("Programado", 0)
    en_ruta = estados.get("En ruta", 0)
    return DashboardDespachosOut(
        total=sum(estados.values()),
        programados=programados,
        en_ruta=en_ruta,
        completados=estados.get("Completado", 0),
        activos=programados + en_ruta,
    )


def _monto(cursor, where: str = "", parametros: tuple = ()) -> DashboardMontoOut:
    cursor.execute(
        "SELECT COUNT(*), COALESCE(SUM(total_usd), 0), COALESCE(SUM(total_ves), 0) "
        f"FROM facturas {where}",
        parametros,
    )
    fila = cursor.fetchone()
    return DashboardMontoOut(
        cantidad=int(fila[0]),
        total_usd=_dos_decimales(fila[1]),
        total_ves=_dos_decimales(fila[2]),
    )


def _resumen_facturacion(cursor) -> DashboardFacturacionOut:
    tasa = obtener_tasa_vigente(cursor)
    hoy = _monto(
        cursor,
        "WHERE fecha_emision >= CURDATE() AND fecha_emision < CURDATE() + INTERVAL 1 DAY",
    )
    historico = _monto(cursor)
    cursor.execute(
        "SELECT metodo_pago, COUNT(*), COALESCE(SUM(total_usd), 0), "
        "COALESCE(SUM(total_ves), 0) FROM facturas "
        "GROUP BY metodo_pago ORDER BY SUM(total_usd) DESC, metodo_pago"
    )
    por_metodo = [
        DashboardMetodoPagoOut(
            metodo_pago=fila[0],
            cantidad=int(fila[1]),
            total_usd=_dos_decimales(fila[2]),
            total_ves=_dos_decimales(fila[3]),
        )
        for fila in cursor.fetchall()
    ]
    return DashboardFacturacionOut(
        tasa_bs_por_usd=tasa.tasa_bs_por_usd if tasa.configurada else None,
        tasa_configurada=tasa.configurada,
        hoy=hoy,
        historico=historico,
        por_metodo=por_metodo,
    )


def _ultimos_paquetes(cursor) -> list[DashboardPaqueteRecienteOut]:
    cursor.execute(
        "SELECT id, codigo, destinatario, estado, costo, fecha_creacion "
        "FROM paquetes WHERE eliminado_en IS NULL ORDER BY fecha_creacion DESC, id DESC LIMIT 5"
    )
    return [
        DashboardPaqueteRecienteOut(
            id=fila[0],
            codigo=fila[1],
            destinatario=fila[2],
            estado=fila[3],
            costo=_dos_decimales(fila[4]),
            fecha_creacion=fila[5],
        )
        for fila in cursor.fetchall()
    ]


def resumen_dashboard(cursor) -> DashboardResumenOut:
    return DashboardResumenOut(
        generado_en=datetime.now(timezone.utc).replace(tzinfo=None),
        paquetes=_conteo_paquetes(cursor),
        despachos=_conteo_despachos(cursor),
        facturacion=_resumen_facturacion(cursor),
        ultimos_paquetes=_ultimos_paquetes(cursor),
    )
