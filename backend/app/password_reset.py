import hashlib
import logging
import os
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from secrets import token_urlsafe

from fastapi import HTTPException

from app.database import get_connection

logger = logging.getLogger("sistema_envios")

RESET_EXPIRE_MINUTES = int(os.getenv("RESET_TOKEN_EXPIRE_MINUTES", "15"))
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", SMTP_USER or "noreply@sistemaenvios.local")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "1") not in ("0", "false", "False")
SMTP_USE_SSL = os.getenv("SMTP_USE_SSL", "0") not in ("0", "false", "False")

MENSAJE_NEUTRO = (
    "Si el correo está registrado, se ha enviado un enlace para restablecer la contraseña."
)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _enviar_correo(destinatario: str, token: str) -> None:
    enlace = f"{FRONTEND_URL}/reset-password?token={token}"
    mensaje = EmailMessage()
    mensaje["Subject"] = "Restablece tu contraseña - Sistema de Envios"
    mensaje["From"] = SMTP_FROM
    mensaje["To"] = destinatario
    mensaje.set_content(
        "Hemos recibido una solicitud para restablecer tu contraseña.\n\n"
        f"Abre este enlace dentro de {RESET_EXPIRE_MINUTES} minutos: {enlace}\n\n"
        "Si no fuiste tú, ignora este correo."
    )
    mensaje.add_alternative(
        f"<p>Hemos recibido una solicitud para restablecer tu contraseña.</p>"
        f"<p>Abre este enlace dentro de {RESET_EXPIRE_MINUTES} minutos: "
        f'<a href="{enlace}">{enlace}</a></p>'
        "<p>Si no fuiste tú, ignora este correo.</p>",
        subtype="html",
    )

    if not SMTP_HOST:
        logger.warning("SMTP_HOST no configurado; correo NO enviado a %s", destinatario)
        return

    # smtplib codifica usuario/contraseña en ASCII durante AUTH LOGIN; un
    # placeholder con caracteres no ASCII (p. ej. "contraseña") rompe el envío.
    try:
        SMTP_USER.encode("ascii")
        SMTP_PASSWORD.encode("ascii")
    except UnicodeEncodeError:
        raise ValueError(
            "SMTP_USER y SMTP_PASSWORD deben ser ASCII (usa la contraseña de "
            "aplicación de 16 caracteres, sin espacios ni tildes)"
        )

    if SMTP_USE_SSL:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=10) as servidor:
            if SMTP_USER:
                servidor.login(SMTP_USER, SMTP_PASSWORD)
            servidor.send_message(mensaje)
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as servidor:
            if SMTP_USE_TLS:
                servidor.starttls()
            if SMTP_USER:
                servidor.login(SMTP_USER, SMTP_PASSWORD)
            servidor.send_message(mensaje)
    logger.info("Correo de recuperación enviado a %s", destinatario)


def solicitar_recuperacion(email: str) -> dict:
    conn = get_connection()
    cursor = None
    destinatario = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, email FROM usuarios WHERE LOWER(email) = LOWER(%s) AND activo = 1",
            (email,),
        )
        fila = cursor.fetchone()
        if fila is not None and fila[1]:
            destinatario = fila[1]

            cursor.execute(
                "UPDATE password_reset_tokens SET usado = 1 WHERE usuario_id = %s AND usado = 0",
                (fila[0],),
            )
            token = token_urlsafe(32)
            expiracion = datetime.now(timezone.utc) + timedelta(minutes=RESET_EXPIRE_MINUTES)
            cursor.execute(
                "INSERT INTO password_reset_tokens (usuario_id, token_hash, expiracion, usado) "
                "VALUES (%s, %s, %s, 0)",
                (fila[0], _hash_token(token), expiracion.strftime("%Y-%m-%d %H:%M:%S")),
            )
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()

    if destinatario:
        try:
            _enviar_correo(destinatario, token)
        except Exception:
            logger.exception("No se pudo enviar el correo de recuperacion")

    return {"detail": MENSAJE_NEUTRO}


def restablecer_password(token: str, password_hash: str) -> dict:
    token_hash = _hash_token(token)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, usuario_id, expiracion, usado FROM password_reset_tokens "
            "WHERE token_hash = %s",
            (token_hash,),
        )
        fila = cursor.fetchone()
        ahora = datetime.now(timezone.utc)
        if (
            fila is None
            or fila[3]
            or not fila[2]
            or fila[2].replace(tzinfo=timezone.utc) < ahora
        ):
            raise HTTPException(
                status_code=400,
                detail="El enlace es invalido o ha expirado",
            )

        cursor.execute(
            "UPDATE usuarios SET password_hash = %s, token_version = token_version + 1 "
            "WHERE id = %s",
            (password_hash, fila[1]),
        )
        cursor.execute(
            "UPDATE password_reset_tokens SET usado = 1 WHERE id = %s",
            (fila[0],),
        )
        conn.commit()
        return {"detail": "Contraseña actualizada correctamente"}
    except HTTPException:
        conn.rollback()
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
