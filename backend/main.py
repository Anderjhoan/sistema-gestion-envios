import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.bcv_scheduler import iniciar as iniciar_bcv
from app.errors import instalar_manejo_errores
from app.routers import (
    auditoria,
    configuracion,
    dashboard,
    envios,
    facturas,
    paquetes,
    rastreo,
    recuperacion,
    rutas,
    tasas,
    usuarios,
)

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    detener = await iniciar_bcv()
    try:
        yield
    finally:
        if detener is not None:
            await detener()

DEFAULT_ORIGINS = (
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:5174,http://127.0.0.1:5174,"
    "http://localhost:3000,http://127.0.0.1:3000"
)
cors_origins = [
    origen.strip()
    for origen in os.getenv("CORS_ORIGINS", DEFAULT_ORIGINS).split(",")
    if origen.strip()
]

app = FastAPI(title="Sistema de Envios", lifespan=lifespan)

instalar_manejo_errores(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(paquetes.router)
app.include_router(facturas.router)
app.include_router(facturas.router_facturas)
app.include_router(tasas.router)
app.include_router(usuarios.router)
app.include_router(recuperacion.router)
app.include_router(rastreo.router)
app.include_router(envios.router)
app.include_router(rutas.router)
app.include_router(configuracion.router)
app.include_router(dashboard.router)
app.include_router(auditoria.router)
# Alias público según la convención /api del cliente.
app.include_router(envios.router, prefix="/api", include_in_schema=False)


@app.get("/")
def root():
    return {"status": "ok", "message": "API Sistema de Envios funcionando"}
