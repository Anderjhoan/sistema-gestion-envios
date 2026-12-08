import re
from decimal import Decimal
from datetime import datetime
from enum import Enum
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

Rol = Literal["admin", "operador"]


def _validar_pares_coordenadas(valores):
    if (valores.origen_lat is None) != (valores.origen_lon is None):
        raise ValueError("Origen requiere latitud y longitud juntas")
    if (valores.destino_lat is None) != (valores.destino_lon is None):
        raise ValueError("Destino requiere latitud y longitud juntas")
    return valores


def _validar_origen(valores):
    if (valores.origen_lat is None) != (valores.origen_lon is None):
        raise ValueError("Origen requiere latitud y longitud juntas")
    return valores


class EstadoPaquete(str, Enum):
    PENDIENTE = "Pendiente"
    EN_TRANSITO = "En tránsito"
    ENTREGADO = "Entregado"
    CANCELADO = "Cancelado"


class TipoPaquete(str, Enum):
    CAJA = "Caja"
    SOBRE = "Sobre"
    PAQUETE = "Paquete"
    DOCUMENTO = "Documento"


def _validar_peso(valor: Decimal) -> Decimal:
    if valor <= 0:
        raise ValueError("El peso debe ser mayor que 0")
    if valor > Decimal("999.99"):
        raise ValueError("El peso no puede superar 999.99")
    return valor


def _validar_costo(valor: Decimal) -> Decimal:
    if valor < 0:
        raise ValueError("El costo no puede ser negativo")
    if valor > Decimal("99999999.99"):
        raise ValueError("El costo no puede superar 99999999.99")
    return valor


# Cédula de identidad del remitente: acepta V-12345678-9, E-1234567,
# V123456789 o 12345678 (6 a 9 dígitos, prefijo V/E y guiones opcionales).
CEDULA_PATRON = re.compile(r"^(?:[VE]-?)?\d{6,9}(?:-\d)?$")


def _validar_cedula(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    if not valor:
        return None
    if len(valor) > 20:
        raise ValueError("La cédula no puede superar los 20 caracteres")
    if not CEDULA_PATRON.fullmatch(valor):
        raise ValueError(
            "Cédula no válida (ej. V-12345678-9, E-1234567 o 12345678)"
        )
    return valor


class PaqueteBase(BaseModel):
    codigo: str = Field(min_length=1, max_length=50)
    remitente: str = Field(min_length=1, max_length=100)
    remitente_cedula: str | None = Field(default=None, max_length=20)
    destinatario: str = Field(min_length=1, max_length=100)
    direccion: str = Field(min_length=1)
    destino_ciudad: str = Field(min_length=1, max_length=100)
    peso: Decimal = Field(gt=0, le=999.99)
    tipo: TipoPaquete
    estado: EstadoPaquete = EstadoPaquete.PENDIENTE
    costo: Decimal = Field(ge=0, le=99999999.99)
    origen_texto: str | None = Field(default=None, max_length=255)
    origen_lat: float | None = Field(default=None, ge=-90, le=90)
    origen_lon: float | None = Field(default=None, ge=-180, le=180)
    destino_lat: float | None = Field(default=None, ge=-90, le=90)
    destino_lon: float | None = Field(default=None, ge=-180, le=180)

    _peso_valido = field_validator("peso")(_validar_peso)
    _costo_valido = field_validator("costo")(_validar_costo)
    _cedula_valida = field_validator("remitente_cedula")(_validar_cedula)
    _coordenadas_pareadas = model_validator(mode="after")(_validar_pares_coordenadas)


class PaqueteCreate(PaqueteBase):
    codigo: str | None = Field(default=None, max_length=50)
    costo: Decimal | None = Field(default=None, ge=0, le=99999999.99)

    @field_validator("codigo")
    @classmethod
    def normalizar_codigo(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        return valor or None


class PaqueteUpdate(BaseModel):
    codigo: str | None = Field(default=None, min_length=1, max_length=50)
    remitente: str | None = Field(default=None, min_length=1, max_length=100)
    remitente_cedula: str | None = Field(default=None, max_length=20)
    destinatario: str | None = Field(default=None, min_length=1, max_length=100)
    direccion: str | None = Field(default=None, min_length=1)
    destino_ciudad: str | None = Field(default=None, min_length=1, max_length=100)
    peso: Decimal | None = Field(default=None, gt=0, le=999.99)
    tipo: TipoPaquete | None = None
    estado: EstadoPaquete | None = None
    costo: Decimal | None = Field(default=None, ge=0, le=99999999.99)
    nota: str | None = Field(default=None, max_length=500)
    origen_texto: str | None = Field(default=None, max_length=255)
    origen_lat: float | None = Field(default=None, ge=-90, le=90)
    origen_lon: float | None = Field(default=None, ge=-180, le=180)
    destino_lat: float | None = Field(default=None, ge=-90, le=90)
    destino_lon: float | None = Field(default=None, ge=-180, le=180)

    _peso_valido = field_validator("peso")(lambda cls, v: _validar_peso(v) if v is not None else v)
    _costo_valido = field_validator("costo")(lambda cls, v: _validar_costo(v) if v is not None else v)
    _cedula_valida = field_validator("remitente_cedula")(_validar_cedula)
    _coordenadas_pareadas = model_validator(mode="after")(_validar_pares_coordenadas)

    @field_validator("nota")
    @classmethod
    def normalizar_nota(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        return valor or None


class PaqueteOut(PaqueteBase):
    id: int
    fecha_creacion: datetime
    envio_id: int | None = None
    envio_codigo: str | None = None
    factura_id: int | None = None
    factura_correlativo: str | None = None
    creado_por_id: int | None = None
    creado_por_nombre: str | None = None

    class Config:
        from_attributes = True


class EstadoEnvio(str, Enum):
    PROGRAMADO = "Programado"
    EN_RUTA = "En ruta"
    COMPLETADO = "Completado"


class EnvioBase(BaseModel):
    descripcion: str | None = Field(default=None, max_length=255)
    notas: str | None = Field(default=None, max_length=500)
    distancia_km: Decimal | None = Field(default=None, ge=0, le=9999999.99)
    costo_operativo: Decimal | None = Field(default=None, ge=0, le=99999999.99)
    origen_texto: str | None = Field(default=None, max_length=255)
    origen_lat: float | None = Field(default=None, ge=-90, le=90)
    origen_lon: float | None = Field(default=None, ge=-180, le=180)

    _origen_pareado = model_validator(mode="after")(_validar_origen)

    @field_validator("descripcion", "notas")
    @classmethod
    def normalizar_texto_opcional(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        return valor or None


class PaqueteNuevoEnvio(BaseModel):
    """Paquete creado dentro de la operación de alta de un despacho."""
    codigo: str | None = Field(default=None, max_length=50)
    remitente: str = Field(min_length=1, max_length=100)
    remitente_cedula: str | None = Field(default=None, max_length=20)
    destinatario: str = Field(min_length=1, max_length=100)
    direccion: str = Field(min_length=1)
    destino_ciudad: str = Field(min_length=1, max_length=100)
    peso: Decimal = Field(gt=0, le=999.99)
    tipo: TipoPaquete
    costo: Decimal | None = Field(default=None, ge=0, le=99999999.99)
    origen_texto: str | None = Field(default=None, max_length=255)
    origen_lat: float | None = Field(default=None, ge=-90, le=90)
    origen_lon: float | None = Field(default=None, ge=-180, le=180)
    destino_lat: float | None = Field(default=None, ge=-90, le=90)
    destino_lon: float | None = Field(default=None, ge=-180, le=180)

    _peso_valido = field_validator("peso")(_validar_peso)
    _costo_valido = field_validator("costo")(lambda cls, v: _validar_costo(v) if v is not None else v)
    _cedula_valida = field_validator("remitente_cedula")(_validar_cedula)
    _coordenadas_pareadas = model_validator(mode="after")(_validar_pares_coordenadas)

    @field_validator("codigo")
    @classmethod
    def normalizar_codigo(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        return valor or None


def _sin_duplicados_paquetes(valor: list[int]) -> list[int]:
    if len(valor) != len(set(valor)):
        raise ValueError("Los paquetes existentes no pueden repetirse")
    return valor


class EnvioCreate(EnvioBase):
    paquetes_nuevos: list[PaqueteNuevoEnvio] = Field(default_factory=list)
    paquetes_existentes: list[int] = Field(default_factory=list)

    _paquetes_unicos = field_validator("paquetes_existentes")(_sin_duplicados_paquetes)


class EnvioUpdate(EnvioBase):
    estado: EstadoEnvio | None = None
    paquetes_existentes: list[int] | None = None

    _paquetes_unicos = field_validator("paquetes_existentes")(
        lambda cls, v: _sin_duplicados_paquetes(v) if v is not None else v
    )


class EnvioCambioEstado(BaseModel):
    estado: Literal["En ruta", "Completado"]


class EnvioOut(EnvioBase):
    id: int
    codigo: str
    estado: EstadoEnvio
    usuario_id: int | None = None
    fecha_creacion: datetime
    cantidad_paquetes: int = 0
    peso_total: Decimal = Decimal("0.00")


class EnvioDetalleOut(EnvioOut):
    paquetes: list[PaqueteOut] = Field(default_factory=list)


# Correo institucional: formato simple sin dependencias extra (no usamos EmailStr
# para no agregar email-validator a las librerías vendorizadas).
EMAIL_PATRON = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
DOMINIO_FICTICIO = "@sistemaenvios.local"


def _validar_email(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip().lower()
    if not valor:
        raise ValueError("El correo electrónico es obligatorio")
    if len(valor) > 255:
        raise ValueError("El correo no puede superar los 255 caracteres")
    if DOMINIO_FICTICIO in valor:
        raise ValueError("No se permiten correos ficticios (@sistemaenvios.local)")
    if not EMAIL_PATRON.fullmatch(valor):
        raise ValueError("Correo electrónico no válido")
    return valor


def _validar_password(password: str) -> str:
    if len(password) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres")
    if len(password) > 72:
        raise ValueError("La contraseña no puede superar los 72 caracteres")
    if not any(c.isupper() for c in password):
        raise ValueError("La contraseña debe incluir al menos una mayúscula")
    if not any(c.islower() for c in password):
        raise ValueError("La contraseña debe incluir al menos una minúscula")
    if not any(c.isdigit() for c in password):
        raise ValueError("La contraseña debe incluir al menos un número")
    return password


class UsuarioCreate(BaseModel):
    nombre_completo: str = Field(min_length=1, max_length=100)
    usuario: str = Field(min_length=1, max_length=50)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=72)
    rol: Rol = "operador"

    _password_fuerte = field_validator("password")(_validar_password)
    _email_valido = field_validator("email")(_validar_email)


class UsuarioUpdate(BaseModel):
    nombre_completo: str | None = Field(default=None, min_length=1, max_length=100)
    usuario: str | None = Field(default=None, min_length=1, max_length=50)
    email: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=72)
    rol: Rol | None = None

    _password_fuerte = field_validator("password")(_validar_password)
    _email_valido = field_validator("email")(_validar_email)

    @field_validator("rol")
    @classmethod
    def no_ascender_a_admin(cls, valor: Rol | None) -> Rol | None:
        if valor == "admin":
            raise ValueError("Use el endpoint de cambio de rol de un administrador")
        return valor


class UsuarioEstado(BaseModel):
    activo: bool


class UsuarioRol(BaseModel):
    rol: Literal["admin", "operador"]


class UsuarioLogin(BaseModel):
    usuario: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=72)


class UsuarioOut(BaseModel):
    id: int
    nombre_completo: str
    usuario: str
    email: str | None = None
    rol: Rol | None
    activo: bool
    fecha_creacion: datetime

    class Config:
        from_attributes = True


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    usuario: UsuarioOut


class ListaPaginada(BaseModel):
    total: int
    pagina: int
    por_pagina: int
    items: list


class HistorialOut(BaseModel):
    id: int
    estado_anterior: str | None = None
    estado_nuevo: str
    nota: str | None = None
    usuario_id: int | None = None
    usuario_nombre: str | None = None
    fecha_cambio: datetime


class HistorialPublicoOut(BaseModel):
    estado_anterior: str | None = None
    estado_nuevo: str
    nota: str | None = None
    fecha_cambio: datetime


class RastreoOut(BaseModel):
    codigo: str
    estado: str
    destinatario: str
    tipo: str
    destino_ciudad: str
    fecha_creacion: datetime
    historial: list[HistorialPublicoOut]


class SolicitudRecuperacion(BaseModel):
    email: str = Field(min_length=5, max_length=255)

    _email_valido = field_validator("email")(_validar_email)


class RespuestaNeutra(BaseModel):
    detail: str


class RestablecerPassword(BaseModel):
    token: str = Field(min_length=1)
    password: str = Field(min_length=8, max_length=72)

    _password_fuerte = field_validator("password")(_validar_password)


class CambiarPassword(BaseModel):
    actual: str = Field(min_length=1, max_length=72)
    nueva: str = Field(min_length=8, max_length=72)

    _password_fuerte = field_validator("nueva")(_validar_password)


METODOS_PAGO_USD = ("Efectivo", "Zelle", "Binance")
METODOS_PAGO_VES = ("Efectivo", "Pago Móvil", "Transferencia")
METODOS_PAGO = tuple(dict.fromkeys(METODOS_PAGO_USD + METODOS_PAGO_VES))

METODOS_PAGO_LEGADO = (
    "Efectivo USD",
    "Transferencia USD",
    "Efectivo Bs.",
    "Transferencia Bs.",
    "Transferencia bancaria",
)

TASA_MAXIMA = Decimal("1000000")
METODO_PAGO = Literal[
    "Efectivo",
    "Zelle",
    "Binance",
    "Pago Móvil",
    "Transferencia",
    "Efectivo USD",
    "Transferencia USD",
    "Efectivo Bs.",
    "Transferencia Bs.",
    "Transferencia bancaria",
]


class TasaCambioOut(BaseModel):
    tasa_bs_por_usd: Decimal | None = None
    fuente: str | None = None
    fecha_actualizacion: datetime | None = None
    usuario_nombre: str | None = None
    configurada: bool = False
    sincronizada: bool = True
    advertencia: str | None = None


class TasaCambioUpdate(BaseModel):
    tasa_bs_por_usd: Decimal = Field(gt=0, le=TASA_MAXIMA)


class FacturaCreate(BaseModel):
    metodo_pago: METODO_PAGO
    porcentaje_iva: Literal[0, 16] = 16
    referencia_pago: str | None = Field(default=None, max_length=50)

    @field_validator("referencia_pago")
    @classmethod
    def normalizar_referencia(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        return valor or None


class FacturaPaqueteOut(BaseModel):
    paquete_id: int | None = None
    codigo: str
    remitente: str
    remitente_cedula: str | None = None
    destinatario: str
    direccion: str
    destino_ciudad: str
    peso: Decimal
    tipo: str
    envio_codigo: str | None = None


class FacturaOut(BaseModel):
    id: int
    correlativo: str
    paquete: FacturaPaqueteOut
    subtotal_usd: Decimal
    porcentaje_iva: Decimal
    iva_usd: Decimal
    total_usd: Decimal
    tasa_bcv: Decimal
    total_ves: Decimal
    metodo_pago: str
    referencia_pago: str | None = None
    usuario_nombre: str | None = None
    fecha_emision: datetime


class PuntoRuta(BaseModel):
    nombre: str
    latitud: float
    longitud: float
    precision: str


class CotizacionRutaCreate(BaseModel):
    direccion: str = Field(min_length=1, max_length=255)
    destino_ciudad: str = Field(min_length=1, max_length=100)
    peso: Decimal | None = Field(default=None, gt=0, le=999.99)
    tipo: TipoPaquete | None = None
    origen_texto: str | None = Field(default=None, max_length=255)
    origen_lat: float | None = Field(default=None, ge=-90, le=90)
    origen_lon: float | None = Field(default=None, ge=-180, le=180)
    destino_lat: float | None = Field(default=None, ge=-90, le=90)
    destino_lon: float | None = Field(default=None, ge=-180, le=180)

    _peso_valido = field_validator("peso")(
        lambda cls, v: _validar_peso(v) if v is not None else v
    )
    _coordenadas_pareadas = model_validator(mode="after")(_validar_pares_coordenadas)

    @field_validator("direccion", "destino_ciudad")
    @classmethod
    def normalizar_texto(cls, valor: str) -> str:
        return valor.strip()


class SugerenciaUbicacion(BaseModel):
    nombre: str
    ciudad: str
    latitud: float
    longitud: float
    tipo: str = ""
    pais: str = "Venezuela"


class SugerenciasOut(BaseModel):
    items: list[SugerenciaUbicacion] = Field(default_factory=list)
    advertencia: str | None = None
    proveedor: str = "photon"


class CotizacionRutaOut(BaseModel):
    origen: PuntoRuta
    destino: PuntoRuta
    distancia_km: Decimal
    duracion_min: float
    costo_base: Decimal | None = None
    recargo_distancia: Decimal | None = None
    tarifa_por_km: Decimal
    tarifa_sugerida: Decimal | None = None
    geometria: list[list[float]] = Field(default_factory=list)
    advertencia: str | None = None


class ParadaRuta(BaseModel):
    orden: int
    paquete_id: int
    codigo: str
    destinatario: str
    direccion: str
    destino_ciudad: str
    latitud: float
    longitud: float
    precision: str


class DestinoNoUbicado(BaseModel):
    paquete_id: int
    codigo: str
    destino_ciudad: str
    motivo: str


class RutaDespachoOut(BaseModel):
    despacho_id: int
    codigo: str
    origen: PuntoRuta
    paradas: list[ParadaRuta] = Field(default_factory=list)
    no_ubicados: list[DestinoNoUbicado] = Field(default_factory=list)
    distancia_km: Decimal | None = None
    duracion_min: float | None = None
    geometria: list[list[float]] = Field(default_factory=list)
    advertencia: str | None = None


class TarifasOut(BaseModel):
    moneda: str = "USD"
    tarifa_por_kg: Decimal
    tarifa_por_km: Decimal
    recargos: dict[str, Decimal]


class DashboardEstadoOut(BaseModel):
    estado: str
    cantidad: int


class DashboardPaquetesOut(BaseModel):
    total: int
    por_estado: list[DashboardEstadoOut]
    sin_despacho: int


class DashboardDespachosOut(BaseModel):
    total: int
    programados: int
    en_ruta: int
    completados: int
    activos: int


class DashboardMontoOut(BaseModel):
    cantidad: int
    total_usd: Decimal
    total_ves: Decimal | None = None


class DashboardMetodoPagoOut(DashboardMontoOut):
    metodo_pago: str


class DashboardFacturacionOut(BaseModel):
    tasa_bs_por_usd: Decimal | None = None
    tasa_configurada: bool = False
    hoy: DashboardMontoOut
    historico: DashboardMontoOut
    por_metodo: list[DashboardMetodoPagoOut]


class DashboardPaqueteRecienteOut(BaseModel):
    id: int
    codigo: str
    destinatario: str
    estado: str
    costo: Decimal
    fecha_creacion: datetime


class DashboardResumenOut(BaseModel):
    generado_en: datetime
    paquetes: DashboardPaquetesOut
    despachos: DashboardDespachosOut
    facturacion: DashboardFacturacionOut
    ultimos_paquetes: list[DashboardPaqueteRecienteOut]


class FacturaListaOut(BaseModel):
    total: int
    pagina: int
    por_pagina: int
    items: list[FacturaOut]
    totales: dict


class AuditoriaOut(BaseModel):
    id: int
    fecha: datetime
    usuario_id: int | None = None
    usuario_nombre: str | None = None
    entidad: str
    entidad_id: int | None = None
    entidad_codigo: str | None = None
    accion: str
    detalle: str | None = None
    datos_antes: str | None = None
    datos_despues: str | None = None
    ip: str | None = None

