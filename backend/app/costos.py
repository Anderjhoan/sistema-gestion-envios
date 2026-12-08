from decimal import Decimal, ROUND_HALF_UP

from app.config import decimal_env


class ConfiguracionCostos:
    def __init__(self):
        recargo_sobre = decimal_env("COSTO_RECARGO_SOBRE", "0.5")
        self.tarifa_por_kg = decimal_env("COSTO_TARIFA_POR_KG", "1.0")
        self.recargos = {
            "Sobre": recargo_sobre,
            "Documento": recargo_sobre,
            "Paquete": decimal_env("COSTO_RECARGO_PAQUETE", "1.0"),
            "Caja": decimal_env("COSTO_RECARGO_CAJA", "2.0"),
        }


config = ConfiguracionCostos()


def calcular_costo_envio(peso, tipo) -> Decimal:
    tipo_valor = tipo.value if hasattr(tipo, "value") else str(tipo)
    recargo = config.recargos.get(tipo_valor, Decimal("0.0"))
    costo = Decimal(str(peso)) * config.tarifa_por_kg + recargo
    return costo.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
