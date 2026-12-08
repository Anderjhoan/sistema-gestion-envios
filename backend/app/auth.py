import os
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database import get_connection

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY no esta definida. Configurala en el archivo .env")
if SECRET_KEY.strip() == "cambia_esta_clave_por_una_segura":
    raise RuntimeError(
        "SECRET_KEY usa la clave placeholder. Genera una propia, por ejemplo: "
        "python -c \"import secrets; print(secrets.token_urlsafe(48))\""
    )

ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(usuario: dict, token_version: int = 0) -> tuple[str, int]:
    expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(usuario["id"]),
        "usuario": usuario["usuario"],
        "rol": usuario["rol"],
        "tv": int(token_version),
        "iat": now,
        "exp": now + expires,
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token, int(expires.total_seconds())


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Token expirado",
            headers=_UNAUTHORIZED_HEADERS,
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Token invalido",
            headers=_UNAUTHORIZED_HEADERS,
        )


def revocar_sesiones(cursor, user_id: int) -> None:
    """Invalida todos los JWT emitidos anteriormente para el usuario."""
    cursor.execute(
        "UPDATE usuarios SET token_version = token_version + 1 WHERE id = %s",
        (user_id,),
    )


def _load_active_user(user_id: int, tv_token: int) -> dict:
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, nombre_completo, usuario, rol, activo, token_version "
            "FROM usuarios WHERE id = %s",
            (user_id,),
        )
        row = cursor.fetchone()
        if row is None or not row[4]:
            raise HTTPException(
                status_code=401,
                detail="Usuario no valido o inactivo",
                headers=_UNAUTHORIZED_HEADERS,
            )
        if tv_token != int(row[5]):
            raise HTTPException(
                status_code=401,
                detail="Sesion expirada. Vuelve a iniciar sesion",
                headers=_UNAUTHORIZED_HEADERS,
            )
        return {
            "id": row[0],
            "nombre_completo": row[1],
            "usuario": row[2],
            "rol": row[3],
        }
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="No autenticado",
            headers=_UNAUTHORIZED_HEADERS,
        )
    payload = decode_access_token(credentials.credentials)
    try:
        user_id = int(payload["sub"])
        # Los tokens sin claim `tv` son anteriores a la migración 012: se
        # rechazan para forzar un nuevo inicio de sesión.
        tv_token = int(payload["tv"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Token invalido",
            headers=_UNAUTHORIZED_HEADERS,
        )
    return _load_active_user(user_id, tv_token)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict | None:
    if credentials is None:
        return None
    return get_current_user(credentials)


def require_role(*roles: str):
    def dependency(usuario: dict = Depends(get_current_user)) -> dict:
        if usuario["rol"] not in roles:
            raise HTTPException(
                status_code=403,
                detail="No tienes permisos para realizar esta accion",
            )
        return usuario

    return dependency
