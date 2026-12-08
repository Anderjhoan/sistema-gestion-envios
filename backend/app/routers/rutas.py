from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth import get_current_user
from app.database import get_connection
from app.rutas import (
    DestinoNoUbicadoError,
    SinServicioError,
    buscar_ubicaciones,
    cotizar,
    geocodificar_reversa,
    origen,
    resolver_origen,
    ruta_despacho,
    ruta_paquete,
)
from app.schemas import (
    CotizacionRutaCreate,
    CotizacionRutaOut,
    RutaDespachoOut,
    SugerenciasOut,
)

router = APIRouter(prefix="/rutas", tags=["rutas"])


def _paquete_desde_fila(row) -> dict:
    return {
        "id": row[0],
        "codigo": row[1],
        "destinatario": row[2],
        "direccion": row[3],
        "destino_ciudad": row[4],
        "peso": row[5],
        "tipo": row[6],
        "envio_id": row[7],
        "origen_texto": row[8],
        "origen_lat": row[9],
        "origen_lon": row[10],
        "destino_lat": row[11],
        "destino_lon": row[12],
    }


@router.get("/origen")
def obtener_origen(_usuario: dict = Depends(get_current_user)):
    return origen()


@router.get("/buscar", response_model=SugerenciasOut)
def buscar(
    q: str = Query(..., min_length=1, max_length=200),
    limite: int = Query(5, ge=1, le=10),
    _usuario: dict = Depends(get_current_user),
):
    return buscar_ubicaciones(q, limite)


@router.get("/reversa")
def reversa(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    _usuario: dict = Depends(get_current_user),
):
    try:
        return geocodificar_reversa(lat, lon)
    except SinServicioError as error:
        raise HTTPException(status_code=503, detail=str(error))


@router.post("/cotizar", response_model=CotizacionRutaOut)
def cotizar_ruta(
    datos: CotizacionRutaCreate,
    _usuario: dict = Depends(get_current_user),
):
    try:
        return cotizar(
            datos.direccion,
            datos.destino_ciudad,
            datos.peso,
            datos.tipo,
            datos.origen_texto,
            datos.origen_lat,
            datos.origen_lon,
            datos.destino_lat,
            datos.destino_lon,
        )
    except DestinoNoUbicadoError as error:
        raise HTTPException(status_code=404, detail=str(error))
    except SinServicioError as error:
        raise HTTPException(status_code=503, detail=str(error))


@router.get("/paquete/{paquete_id}", response_model=CotizacionRutaOut)
def ruta_de_paquete(
    paquete_id: int,
    _usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, codigo, destinatario, direccion, destino_ciudad, peso, tipo, envio_id, "
            "origen_texto, origen_lat, origen_lon, destino_lat, destino_lon "
            "FROM paquetes WHERE id = %s AND eliminado_en IS NULL",
            (paquete_id,),
        )
        fila = cursor.fetchone()
        if fila is None:
            raise HTTPException(status_code=404, detail="Paquete no encontrado")
        paquete = _paquete_desde_fila(fila)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
    try:
        return ruta_paquete(paquete)
    except DestinoNoUbicadoError as error:
        raise HTTPException(status_code=404, detail=str(error))
    except SinServicioError as error:
        raise HTTPException(status_code=503, detail=str(error))


@router.get("/despacho/{despacho_id}", response_model=RutaDespachoOut)
def ruta_de_despacho(
    despacho_id: int,
    _usuario: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT codigo, origen_texto, origen_lat, origen_lon FROM envios WHERE id = %s",
            (despacho_id,),
        )
        fila = cursor.fetchone()
        if fila is None:
            raise HTTPException(status_code=404, detail="Despacho no encontrado")
        codigo = fila[0]
        origen_texto, origen_lat, origen_lon = fila[1], fila[2], fila[3]
        cursor.execute(
            "SELECT id, codigo, destinatario, direccion, destino_ciudad, peso, tipo, envio_id, "
            "origen_texto, origen_lat, origen_lon, destino_lat, destino_lon "
            "FROM paquetes WHERE envio_id = %s AND eliminado_en IS NULL ORDER BY id",
            (despacho_id,),
        )
        paquetes = [_paquete_desde_fila(row) for row in cursor.fetchall()]
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
    if not paquetes:
        raise HTTPException(status_code=400, detail="El despacho no tiene paquetes asociados")
    try:
        punto_origen = resolver_origen(origen_texto, origen_lat, origen_lon)
        return ruta_despacho(codigo, paquetes, punto_origen)
    except DestinoNoUbicadoError as error:
        raise HTTPException(status_code=404, detail=str(error))
    except SinServicioError as error:
        raise HTTPException(status_code=503, detail=str(error))
