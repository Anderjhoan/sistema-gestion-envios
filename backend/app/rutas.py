import hashlib
import json
import logging
import math
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal, ROUND_HALF_UP

from app.config import decimal_env, float_env
from app.costos import calcular_costo_envio
from app.database import get_connection

logger = logging.getLogger("sistema_envios.rutas")


class SinServicioError(Exception):
    pass


class DestinoNoUbicadoError(Exception):
    pass


class ConfiguracionRutas:
    def __init__(self):
        self.origen_nombre = os.getenv("RUTAS_ORIGEN_NOMBRE", "Barquisimeto")
        self.origen_lat = float_env("RUTAS_ORIGEN_LAT", 10.0774374)
        self.origen_lon = float_env("RUTAS_ORIGEN_LON", -69.3222293)
        self.region = os.getenv("RUTAS_REGION", "Lara, Venezuela")
        self.pais = os.getenv("RUTAS_PAIS", "ve")
        self.nominatim_url = os.getenv(
            "RUTAS_NOMINATIM_URL", "https://nominatim.openstreetmap.org"
        ).rstrip("/")
        self.osrm_url = os.getenv(
            "RUTAS_OSRM_URL", "https://router.project-osrm.org"
        ).rstrip("/")
        self.user_agent = os.getenv(
            "RUTAS_USER_AGENT", "SistemaEnvios/1.0 (rutas internas)"
        )
        self.timeout = float_env("RUTAS_TIMEOUT", 8.0)
        self.geocode_intervalo = float_env("RUTAS_GEOCODE_INTERVALO", 1.1)
        self.tarifa_por_km = decimal_env("RUTAS_TARIFA_POR_KM", "0.10")
        self.max_paradas = int(os.getenv("RUTAS_MAX_PARADAS", "30"))
        self.proveedor_busqueda = os.getenv("RUTAS_BUSQUEDA_PROVEEDOR", "photon").lower()
        self.busqueda_url = os.getenv(
            "RUTAS_BUSQUEDA_URL", "https://photon.komoot.io"
        ).rstrip("/")
        self.busqueda_min_chars = int(os.getenv("RUTAS_BUSQUEDA_MIN_CHARS", "3"))
        self.busqueda_limite = int(os.getenv("RUTAS_BUSQUEDA_LIMITE", "5"))
        self.busqueda_intervalo = float_env("RUTAS_BUSQUEDA_INTERVALO", 0.5)
        self.busqueda_cache_minutos = float_env("RUTAS_BUSQUEDA_CACHE_MINUTOS", 10.0)


config = ConfiguracionRutas()
_geocode_lock = threading.Lock()
_ultima_geocodificacion = 0.0
_busqueda_lock = threading.Lock()
_ultima_busqueda = 0.0
_busqueda_cache = {}


def origen() -> dict:
    return {
        "nombre": config.origen_nombre,
        "latitud": config.origen_lat,
        "longitud": config.origen_lon,
        "precision": "origen",
    }


def _normalizar(texto: str) -> str:
    import unicodedata

    valor = unicodedata.normalize("NFKD", str(texto or ""))
    valor = "".join(c for c in valor if not unicodedata.combining(c))
    valor = valor.lower()
    valor = valor.replace("á", "a").replace("é", "e").replace("í", "i")
    valor = valor.replace("ó", "o").replace("ú", "u").replace("ñ", "n")
    return " ".join(valor.split())


def _clave_busqueda(direccion: str, ciudad: str) -> str:
    partes = [
        _normalizar(direccion),
        _normalizar(ciudad),
        _normalizar(config.region),
        _normalizar(config.pais),
    ]
    return "|".join(partes)


def _leer_cache(clave: str):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT tipo_precision, latitud, longitud, nombre_mostrado FROM ubicaciones_cache "
            "WHERE clave_hash = %s LIMIT 1",
            (clave,),
        )
        fila = cursor.fetchone()
        if fila is None:
            return None
        return {
            "precision": fila[0],
            "latitud": float(fila[1]),
            "longitud": float(fila[2]),
            "nombre_mostrado": fila[3],
        }
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


def _guardar_cache(clave: str, consulta: str, punto: dict) -> None:
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO ubicaciones_cache "
            "(clave_hash, consulta, tipo_precision, latitud, longitud, nombre_mostrado, fuente, pais) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON DUPLICATE KEY UPDATE "
            "consulta = VALUES(consulta), tipo_precision = VALUES(tipo_precision), "
            "latitud = VALUES(latitud), longitud = VALUES(longitud), "
            "nombre_mostrado = VALUES(nombre_mostrado)",
            (
                clave,
                consulta[:255],
                punto["precision"],
                punto["latitud"],
                punto["longitud"],
                punto.get("nombre_mostrado"),
                "nominatim",
                config.pais,
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        logger.warning("No se pudo guardar la ubicación en caché: %s", clave[:12])
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


def _http_json(url: str):
    solicitud = urllib.request.Request(
        url,
        headers={
            "User-Agent": config.user_agent,
            "Accept": "application/json",
            "Accept-Language": "es",
        },
    )
    try:
        with urllib.request.urlopen(solicitud, timeout=config.timeout) as respuesta:
            return json.loads(respuesta.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in (429, 500, 502, 503, 504):
            raise SinServicioError(f"Servicio externo devolvió {error.code}")
        raise SinServicioError(f"Servicio externo devolvió {error.code}")
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        raise SinServicioError(f"No se pudo contactar al servicio externo: {error}")


def _limitado():
    global _ultima_geocodificacion
    with _geocode_lock:
        espera = config.geocode_intervalo - (time.monotonic() - _ultima_geocodificacion)
        if espera > 0:
            time.sleep(espera)
        _ultima_geocodificacion = time.monotonic()


def _nominatim(consulta: str):
    parametros = urllib.parse.urlencode(
        {
            "q": consulta,
            "format": "jsonv2",
            "limit": 1,
            "countrycodes": config.pais,
            "accept-language": "es",
        }
    )
    url = f"{config.nominatim_url}/search?{parametros}"
    datos = _http_json(url)
    if not isinstance(datos, list) or not datos:
        return None
    fila = datos[0]
    try:
        return {
            "latitud": float(fila["lat"]),
            "longitud": float(fila["lon"]),
            "nombre_mostrado": fila.get("display_name", "")[:255],
        }
    except (KeyError, TypeError, ValueError):
        return None


def geocodificar(direccion: str, ciudad: str, clave: str = None) -> dict:
    if clave is None:
        clave = hashlib.sha256(_clave_busqueda(direccion, ciudad).encode("utf-8")).hexdigest()
    cached = _leer_cache(clave)
    if cached is not None:
        return cached

    consulta = f"{direccion.strip()}, {ciudad.strip()}, {config.region}"
    intentos = [
        (consulta, "direccion"),
        (f"{ciudad.strip()}, {config.region}", "ciudad"),
    ]
    for texto, precision in intentos:
        _limitado()
        punto = _nominatim(texto)
        if punto is not None:
            resultado = {**punto, "precision": precision}
            _guardar_cache(clave, texto, resultado)
            return resultado
    raise DestinoNoUbicadoError(
        f"No se pudo ubicar el destino: {direccion.strip()}, {ciudad.strip()}"
    )


def _punto(latitud, longitud, nombre: str, precision: str) -> dict:
    return {
        "nombre": nombre,
        "latitud": float(latitud),
        "longitud": float(longitud),
        "precision": precision,
        "nombre_mostrado": nombre,
    }


def resolver_origen(texto=None, latitud=None, longitud=None) -> dict:
    if latitud is not None and longitud is not None:
        return _punto(latitud, longitud, texto or "Origen marcado", "marcado")
    if texto and texto.strip():
        punto = geocodificar(texto.strip(), config.region)
        return {
            "nombre": punto.get("nombre_mostrado") or texto.strip(),
            "latitud": punto["latitud"],
            "longitud": punto["longitud"],
            "precision": punto["precision"],
            "nombre_mostrado": punto.get("nombre_mostrado"),
        }
    return origen()


def resolver_destino(direccion, ciudad, latitud=None, longitud=None) -> dict:
    if latitud is not None and longitud is not None:
        nombre = f"{direccion}, {ciudad}" if direccion else ciudad
        return _punto(latitud, longitud, nombre, "marcado")
    destino = geocodificar(direccion, ciudad)
    return {
        "nombre": destino.get("nombre_mostrado") or ciudad,
        "latitud": destino["latitud"],
        "longitud": destino["longitud"],
        "precision": destino["precision"],
        "nombre_mostrado": destino.get("nombre_mostrado"),
    }


def _limitar_busqueda():
    global _ultima_busqueda
    with _busqueda_lock:
        espera = config.busqueda_intervalo - (time.monotonic() - _ultima_busqueda)
        if espera > 0:
            time.sleep(espera)
        _ultima_busqueda = time.monotonic()


def _buscar_photon(q: str, limite: int) -> list[dict]:
    parametros = urllib.parse.urlencode({"q": q, "limit": limite})
    datos = _http_json(f"{config.busqueda_url}/api/?{parametros}")
    resultados = []
    for fila in datos.get("features", []):
        propiedades = fila.get("properties", {})
        if str(propiedades.get("countrycode", "")).upper() != "VE":
            continue
        coordenadas = fila.get("geometry", {}).get("coordinates", [])
        if len(coordenadas) < 2:
            continue
        nombre = propiedades.get("name") or propiedades.get("street") or ""
        ciudad = propiedades.get("city") or propiedades.get("county") or propiedades.get("state") or ""
        if not nombre:
            continue
        resultados.append({
            "nombre": nombre,
            "ciudad": ciudad,
            "latitud": float(coordenadas[1]),
            "longitud": float(coordenadas[0]),
            "tipo": propiedades.get("osm_key") or propiedades.get("osm_value") or "",
            "pais": "Venezuela",
        })
    return resultados


def buscar_ubicaciones(q: str, limite: int = None) -> dict:
    texto = (q or "").strip()
    if len(texto) < config.busqueda_min_chars:
        return {"items": [], "advertencia": None, "proveedor": config.proveedor_busqueda}
    limite = limite or config.busqueda_limite
    clave = hashlib.sha256(f"{config.proveedor_busqueda}|{_normalizar(texto)}|{limite}".encode()).hexdigest()
    ahora = time.monotonic()
    cached = _busqueda_cache.get(clave)
    if cached and ahora - cached[0] < config.busqueda_cache_minutos * 60:
        return cached[1]
    try:
        if config.proveedor_busqueda == "nominatim":
            parametros = urllib.parse.urlencode(
                {"q": texto, "format": "jsonv2", "limit": limite,
                 "countrycodes": config.pais, "accept-language": "es"}
            )
            _limitado()
            datos = _http_json(f"{config.nominatim_url}/search?{parametros}")
            items = [
                {
                    "nombre": fila.get("name") or fila.get("display_name", "").split(",")[0],
                    "ciudad": fila.get("display_name", ""),
                    "latitud": float(fila["lat"]),
                    "longitud": float(fila["lon"]),
                    "tipo": fila.get("category", ""),
                    "pais": "Venezuela",
                }
                for fila in datos if isinstance(datos, list)
            ]
        else:
            _limitar_busqueda()
            items = _buscar_photon(texto, limite)
        resultado = {"items": items, "advertencia": None, "proveedor": config.proveedor_busqueda}
    except SinServicioError:
        resultado = {
            "items": [],
            "advertencia": "El servicio de búsqueda no está disponible. Puede escribir la dirección manualmente.",
            "proveedor": config.proveedor_busqueda,
        }
    if len(_busqueda_cache) > 200:
        _busqueda_cache.clear()
    _busqueda_cache[clave] = (ahora, resultado)
    return resultado


def geocodificar_reversa(latitud: float, longitud: float) -> dict:
    redondeado = f"{latitud:.5f},{longitud:.5f}"
    clave = hashlib.sha256(f"rev|{redondeado}".encode()).hexdigest()
    cached = _leer_cache(clave)
    if cached is not None:
        return {
            "nombre": cached.get("nombre_mostrado") or "Punto marcado",
            "latitud": float(latitud),
            "longitud": float(longitud),
            "precision": "marcado",
        }
    parametros = urllib.parse.urlencode(
        {"lat": latitud, "lon": longitud, "format": "jsonv2", "accept-language": "es"}
    )
    _limitado()
    datos = _http_json(f"{config.nominatim_url}/reverse?{parametros}")
    nombre = datos.get("display_name", "Punto marcado")[:255]
    _guardar_cache(clave, redondeado, {
        "precision": "marcado",
        "latitud": float(latitud),
        "longitud": float(longitud),
        "nombre_mostrado": nombre,
    })
    return {
        "nombre": nombre,
        "latitud": float(latitud),
        "longitud": float(longitud),
        "precision": "marcado",
    }


def _punto_a_coordenada(punto: dict) -> str:
    return f"{punto['longitud']},{punto['latitud']}"


def _ruta_osrm(coordenadas: list[str], trip: bool = False):
    puntos = ";".join(coordenadas)
    if trip:
        parametros = urllib.parse.urlencode(
            {"roundtrip": "false", "source": "first", "overview": "full", "geometries": "geojson"}
        )
        url = f"{config.osrm_url}/trip/v1/driving/{puntos}?{parametros}"
    else:
        parametros = urllib.parse.urlencode({"overview": "full", "geometries": "geojson"})
        url = f"{config.osrm_url}/route/v1/driving/{puntos}?{parametros}"
    datos = _http_json(url)
    if datos.get("code") != "Ok":
        raise SinServicioError("El servicio de rutas no pudo calcular el trayecto")
    return datos


def _distancia_haversine(punto_a: dict, punto_b: dict) -> float:
    lat1, lon1 = math.radians(punto_a["latitud"]), math.radians(punto_a["longitud"])
    lat2, lon2 = math.radians(punto_b["latitud"]), math.radians(punto_b["longitud"])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2 * math.atan2(math.sqrt(h), math.sqrt(1 - h))


def _ordenar_vecino_mas_cercano(puntos: list[dict]) -> list[int]:
    indices = list(range(1, len(puntos)))
    ordenados = []
    actual = 0
    while indices:
        siguiente = min(indices, key=lambda i: _distancia_haversine(puntos[actual], puntos[i]))
        ordenados.append(siguiente)
        indices.remove(siguiente)
        actual = siguiente
    return ordenados


def calcular_tarifa(peso, tipo, distancia_km: Decimal) -> dict:
    base = calcular_costo_envio(peso, tipo)
    recargo = (distancia_km * config.tarifa_por_km).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    sugerida = (base + recargo).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return {
        "costo_base": base,
        "recargo_distancia": recargo,
        "tarifa_por_km": config.tarifa_por_km,
        "tarifa_sugerida": sugerida,
    }


def cotizar(
    direccion: str,
    ciudad: str,
    peso=None,
    tipo=None,
    origen_texto=None,
    origen_lat=None,
    origen_lon=None,
    destino_lat=None,
    destino_lon=None,
) -> dict:
    origen_punto = resolver_origen(origen_texto, origen_lat, origen_lon)
    destino = resolver_destino(direccion, ciudad, destino_lat, destino_lon)
    datos = _ruta_osrm([_punto_a_coordenada(origen_punto), _punto_a_coordenada(destino)])
    ruta = datos["routes"][0]
    distancia = Decimal(str(ruta["distance"])) / Decimal("1000")
    distancia = distancia.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    tarifa = calcular_tarifa(peso, tipo, distancia) if peso is not None and tipo is not None else {
        "costo_base": None,
        "recargo_distancia": None,
        "tarifa_por_km": config.tarifa_por_km,
        "tarifa_sugerida": None,
    }
    advertencia = None
    if destino["precision"] == "ciudad":
        advertencia = "La dirección no se ubicó con precisión; se usó el centro de la ciudad."
    return {
        "origen": origen_punto,
        "destino": {
            "nombre": destino.get("nombre_mostrado") or destino.get("nombre") or ciudad,
            "latitud": destino["latitud"],
            "longitud": destino["longitud"],
            "precision": destino["precision"],
        },
        "distancia_km": distancia,
        "duracion_min": round(float(ruta["duration"]) / 60.0, 1),
        "geometria": ruta.get("geometry", {}).get("coordinates", []),
        "advertencia": advertencia,
        **tarifa,
    }


def ruta_paquete(paquete: dict) -> dict:
    return cotizar(
        paquete["direccion"],
        paquete["destino_ciudad"],
        paquete.get("peso"),
        paquete.get("tipo"),
        paquete.get("origen_texto"),
        paquete.get("origen_lat"),
        paquete.get("origen_lon"),
        paquete.get("destino_lat"),
        paquete.get("destino_lon"),
    )


def ruta_despacho(codigo: str, paquetes: list[dict], punto_origen: dict = None) -> dict:
    if not paquetes:
        raise DestinoNoUbicadoError("El despacho no tiene paquetes asociados")

    if len(paquetes) > config.max_paradas:
        paquetes = paquetes[: config.max_paradas]

    puntos = [punto_origen or origen()]
    paradas = []
    no_ubicados = []
    avisos = []

    for indice, paquete in enumerate(paquetes):
        try:
            destino = resolver_destino(
                paquete["direccion"],
                paquete["destino_ciudad"],
                paquete.get("destino_lat"),
                paquete.get("destino_lon"),
            )
        except DestinoNoUbicadoError:
            no_ubicados.append(
                {
                    "paquete_id": paquete["id"],
                    "codigo": paquete["codigo"],
                    "destino_ciudad": paquete["destino_ciudad"],
                    "motivo": "No se pudo ubicar la dirección",
                }
            )
            continue
        puntos.append(destino)
        paradas.append(
            {
                "paquete_id": paquete["id"],
                "codigo": paquete["codigo"],
                "destinatario": paquete["destinatario"],
                "direccion": paquete["direccion"],
                "destino_ciudad": paquete["destino_ciudad"],
                "latitud": destino["latitud"],
                "longitud": destino["longitud"],
                "precision": destino["precision"],
            }
        )
        if destino["precision"] == "ciudad":
            avisos.append(
                f"{paquete['codigo']}: solo se ubicó la ciudad {paquete['destino_ciudad']}."
            )

    if not paradas:
        return {
            "despacho_id": paquetes[0]["envio_id"],
            "codigo": codigo,
            "origen": puntos[0],
            "paradas": [],
            "no_ubicados": no_ubicados,
            "distancia_km": None,
            "duracion_min": None,
            "geometria": [],
            "advertencia": " ".join(avisos) or "Ningún destino pudo ser ubicado.",
        }

    try:
        datos = _ruta_osrm([_punto_a_coordenada(p) for p in puntos], trip=True)
        viaje = datos["trips"][0]
        orden = [waypoint["waypoint_index"] - 1 for waypoint in datos["waypoints"]]
        paradas_ordenadas = [paradas[i] for i in orden if 0 <= i < len(paradas)]
        distancia = Decimal(str(viaje["distance"])) / Decimal("1000")
        duracion = float(viaje["duration"]) / 60.0
        geometria = viaje.get("geometry", {}).get("coordinates", [])
    except SinServicioError:
        indices = _ordenar_vecino_mas_cercano(puntos)
        paradas_ordenadas = [paradas[i - 1] for i in indices]
        coords = [_punto_a_coordenada(puntos[0])]
        coords += [_punto_a_coordenada(puntos[i]) for i in indices]
        datos = _ruta_osrm(coords)
        viaje = datos["routes"][0]
        distancia = Decimal(str(viaje["distance"])) / Decimal("1000")
        duracion = float(viaje["duration"]) / 60.0
        geometria = viaje.get("geometry", {}).get("coordinates", [])
        avisos.append("El orden se estimó por cercanía porque el optimizador no respondió.")

    distancia = distancia.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if no_ubicados:
        avisos.append(f"{len(no_ubicados)} destino(s) no pudieron ubicarse.")

    return {
        "despacho_id": paquetes[0]["envio_id"],
        "codigo": codigo,
        "origen": puntos[0],
        "paradas": [
            {**parada, "orden": indice + 1}
            for indice, parada in enumerate(paradas_ordenadas)
        ],
        "no_ubicados": no_ubicados,
        "distancia_km": distancia,
        "duracion_min": round(duracion, 1),
        "geometria": geometria,
        "advertencia": " ".join(avisos) or None,
    }
