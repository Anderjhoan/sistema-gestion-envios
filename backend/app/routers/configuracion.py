from fastapi import APIRouter

from app.costos import config as costos_config
from app.rutas import config as rutas_config
from app.schemas import TarifasOut

router = APIRouter(prefix="/configuracion", tags=["configuracion"])


@router.get("/tarifas", response_model=TarifasOut)
def tarifas():
    return {
        "moneda": "USD",
        "tarifa_por_kg": costos_config.tarifa_por_kg,
        "tarifa_por_km": rutas_config.tarifa_por_km,
        "recargos": costos_config.recargos,
    }
