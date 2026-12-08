from fastapi import APIRouter, Depends

from app.auth import hash_password, require_role
from app.rate_limit import (
    SOLICITUDES_RECUPERACION,
    VENTANA_RECUPERACION_MIN,
    limitar_por_ip,
    verificar,
)
from app.password_reset import (
    FRONTEND_URL,
    RESET_EXPIRE_MINUTES,
    SMTP_FROM,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USE_SSL,
    SMTP_USE_TLS,
    restablecer_password,
    solicitar_recuperacion,
)
from app.schemas import (
    RespuestaNeutra,
    RestablecerPassword,
    SolicitudRecuperacion,
)

router = APIRouter(prefix="/recuperacion", tags=["recuperacion"])


@router.post("/solicitar", response_model=RespuestaNeutra)
def solicitar(
    datos: SolicitudRecuperacion,
    _limite_ip: None = Depends(
        limitar_por_ip(
            "recuperacion_ip", SOLICITUDES_RECUPERACION, VENTANA_RECUPERACION_MIN
        )
    ),
):
    email = datos.email.strip().lower()
    verificar(
        "recuperacion_email", email, SOLICITUDES_RECUPERACION, VENTANA_RECUPERACION_MIN * 60
    )
    return solicitar_recuperacion(email)


@router.post("/restablecer", response_model=RespuestaNeutra)
def restablecer(
    datos: RestablecerPassword,
    _limite: None = Depends(
        limitar_por_ip(
            "restablecer_ip", SOLICITUDES_RECUPERACION * 3, VENTANA_RECUPERACION_MIN
        )
    ),
):
    return restablecer_password(datos.token, hash_password(datos.password))


@router.get("/estado")
def estado_recuperacion(_admin: dict = Depends(require_role("admin"))):
    """Diagnóstico de SMTP sin exponer credenciales (solo administradores)."""
    return {
        "smtp_configurado": bool(SMTP_HOST),
        "smtp_host": SMTP_HOST or None,
        "smtp_puerto": SMTP_PORT,
        "smtp_tls": SMTP_USE_TLS,
        "smtp_ssl": SMTP_USE_SSL,
        "correo_remitente": SMTP_FROM,
        "frontend_url": FRONTEND_URL,
        "expira_minutos": RESET_EXPIRE_MINUTES,
    }
