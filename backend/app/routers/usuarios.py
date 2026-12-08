from fastapi import APIRouter, Depends, HTTPException, Query
from mysql.connector import Error as MySQLError
from mysql.connector import errors as mysql_errors

from app.auth import (
    create_access_token,
    get_current_user,
    get_optional_user,
    hash_password,
    require_role,
    revocar_sesiones,
    verify_password,
)
from app.database import get_connection
from app.rate_limit import (
    CAMBIO_PASSWORD_INTENTOS,
    INTENTOS_LOGIN,
    INTENTOS_LOGIN_IP,
    VENTANA_LOGIN_MIN,
    VENTANA_PASSWORD_MIN,
    limitar_por_ip,
    reiniciar,
    verificar,
)
from app.schemas import (
    CambiarPassword,
    ListaPaginada,
    TokenOut,
    UsuarioCreate,
    UsuarioEstado,
    UsuarioLogin,
    UsuarioOut,
    UsuarioRol,
    UsuarioUpdate,
)

router = APIRouter(prefix="/usuarios", tags=["usuarios"])

CAMPOS = "id, nombre_completo, usuario, email, rol, activo, fecha_creacion"
CAMPOS_EDITABLES = {"nombre_completo", "usuario", "email", "password", "rol"}


def _row_to_dict(row):
    return {
        "id": row[0],
        "nombre_completo": row[1],
        "usuario": row[2],
        "email": row[3],
        "rol": row[4],
        "activo": bool(row[5]),
        "fecha_creacion": row[6],
    }


def _obtener_fila(cursor, usuario_id: int):
    cursor.execute(f"SELECT {CAMPOS} FROM usuarios WHERE id = %s", (usuario_id,))
    row = cursor.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return row


def _email_en_uso(cursor, email: str, excluir_id: int | None = None) -> bool:
    sql = "SELECT id FROM usuarios WHERE email = %s"
    valores = [email]
    if excluir_id is not None:
        sql += " AND id <> %s"
        valores.append(excluir_id)
    cursor.execute(sql, tuple(valores))
    return cursor.fetchone() is not None


def _error_duplicado(exc: mysql_errors.IntegrityError) -> HTTPException:
    mensaje = (exc.msg or "").lower()
    if "uq_usuarios_email" in mensaje or "email" in mensaje:
        return HTTPException(status_code=409, detail="El correo ya está registrado por otro usuario")
    return HTTPException(status_code=409, detail="El usuario ya existe")


@router.get("", response_model=ListaPaginada)
def listar_usuarios(
    pagina: int = Query(1, ge=1, description="Numero de pagina (empieza en 1)"),
    por_pagina: int = Query(20, ge=1, le=100, description="Elementos por pagina (max. 100)"),
    _admin: dict = Depends(require_role("admin")),
):
    offset = (pagina - 1) * por_pagina
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM usuarios")
        total = cursor.fetchone()[0]
        cursor.execute(
            f"SELECT {CAMPOS} FROM usuarios ORDER BY id LIMIT %s OFFSET %s",
            (por_pagina, offset),
        )
        items = [_row_to_dict(row) for row in cursor.fetchall()]
        return {
            "total": total,
            "pagina": pagina,
            "por_pagina": por_pagina,
            "items": items,
        }
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/operadores", response_model=list[dict])
def listar_operadores(_usuario: dict = Depends(get_current_user)):
    """Lista mínima para filtros: sin correos ni datos sensibles."""
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, nombre_completo, usuario, rol FROM usuarios "
            "WHERE activo = 1 ORDER BY nombre_completo, id"
        )
        return [
            {"id": fila[0], "nombre_completo": fila[1], "usuario": fila[2], "rol": fila[3]}
            for fila in cursor.fetchall()
        ]
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{usuario_id}", response_model=UsuarioOut)
def obtener_usuario(usuario_id: int, _usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        return _row_to_dict(_obtener_fila(cursor, usuario_id))
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("/registro", response_model=UsuarioOut, status_code=201)
def registrar_usuario(
    datos: UsuarioCreate,
    solicitante: dict | None = Depends(get_optional_user),
):
    if datos.rol == "admin" and (solicitante is None or solicitante["rol"] != "admin"):
        raise HTTPException(
            status_code=403,
            detail="Solo un administrador puede crear usuarios con rol admin",
        )

    password_hash = hash_password(datos.password)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        if _email_en_uso(cursor, datos.email):
            raise HTTPException(status_code=409, detail="El correo ya está registrado por otro usuario")
        try:
            cursor.execute(
                "INSERT INTO usuarios (nombre_completo, usuario, email, password_hash, rol, activo) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (
                    datos.nombre_completo,
                    datos.usuario,
                    datos.email,
                    password_hash,
                    datos.rol,
                    True,
                ),
            )
            conn.commit()
        except mysql_errors.IntegrityError as exc:
            conn.rollback()
            raise _error_duplicado(exc)

        return _row_to_dict(_obtener_fila(cursor, cursor.lastrowid))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("/login", response_model=TokenOut)
def login(
    datos: UsuarioLogin,
    _limite_ip: None = Depends(
        limitar_por_ip("login_ip", INTENTOS_LOGIN_IP, VENTANA_LOGIN_MIN)
    ),
):
    clave_usuario = datos.usuario.strip().lower()
    verificar("login_usuario", clave_usuario, INTENTOS_LOGIN, VENTANA_LOGIN_MIN * 60)
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT {CAMPOS}, password_hash, token_version FROM usuarios WHERE usuario = %s",
            (datos.usuario,),
        )
        row = cursor.fetchone()
        if row is None or not verify_password(datos.password, row[7]):
            raise HTTPException(status_code=401, detail="Credenciales invalidas")
        if not row[5]:
            raise HTTPException(status_code=403, detail="Usuario inactivo")

        reiniciar("login_usuario", clave_usuario)
        usuario = _row_to_dict(row[:7])
        token, expires_in = create_access_token(usuario, row[8])
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": expires_in,
            "usuario": usuario,
        }
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("/me/password", response_model=TokenOut)
def cambiar_mi_password(
    datos: CambiarPassword,
    usuario: dict = Depends(get_current_user),
    _limite: None = Depends(
        limitar_por_ip("cambio_password_ip", CAMBIO_PASSWORD_INTENTOS, VENTANA_PASSWORD_MIN)
    ),
):
    """Cambia la contraseña del usuario autenticado y rota su JWT.

    Las demás sesiones quedan invalidadas al incrementar `token_version`.
    """
    verificar(
        "cambio_password_usuario",
        str(usuario["id"]),
        CAMBIO_PASSWORD_INTENTOS,
        VENTANA_PASSWORD_MIN * 60,
    )
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT password_hash, token_version FROM usuarios WHERE id = %s",
            (usuario["id"],),
        )
        fila = cursor.fetchone()
        if fila is None:
            raise HTTPException(status_code=401, detail="Usuario no valido o inactivo")
        if not verify_password(datos.actual, fila[0]):
            raise HTTPException(status_code=400, detail="La contraseña actual no es correcta")
        if verify_password(datos.nueva, fila[0]):
            raise HTTPException(
                status_code=400, detail="La nueva contraseña debe ser diferente de la actual"
            )

        nueva_version = int(fila[1]) + 1
        cursor.execute(
            "UPDATE usuarios SET password_hash = %s, token_version = %s WHERE id = %s",
            (hash_password(datos.nueva), nueva_version, usuario["id"]),
        )
        conn.commit()
        reiniciar("cambio_password_usuario", str(usuario["id"]))
        usuario_actualizado = _row_to_dict(_obtener_fila(cursor, usuario["id"]))
        token, expires_in = create_access_token(usuario_actualizado, nueva_version)
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": expires_in,
            "usuario": usuario_actualizado,
        }
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{usuario_id}", response_model=UsuarioOut)
def actualizar_usuario(
    usuario_id: int,
    datos: UsuarioUpdate,
    solicitante: dict = Depends(get_current_user),
):
    cambios = datos.model_dump(exclude_unset=True, exclude_none=True)
    if "rol" in cambios:
        raise HTTPException(
            status_code=403,
            detail="El rol solo se cambia con PUT /usuarios/{id}/rol de un administrador",
        )
    if solicitante["rol"] != "admin" and solicitante["id"] != usuario_id:
        raise HTTPException(status_code=403, detail="Solo puedes editar tu propio usuario")
    if "password" in cambios and solicitante["id"] == usuario_id:
        raise HTTPException(
            status_code=400,
            detail="Para cambiar tu contraseña usa POST /usuarios/me/password",
        )

    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        _obtener_fila(cursor, usuario_id)

        revocar = "password" in cambios
        if revocar:
            cambios["password_hash"] = hash_password(cambios.pop("password"))
        desconocidos = set(cambios) - CAMPOS_EDITABLES - {"password_hash"}
        if desconocidos:
            raise HTTPException(status_code=400, detail="Campos no permitidos")

        if "email" in cambios and _email_en_uso(cursor, cambios["email"], usuario_id):
            raise HTTPException(status_code=409, detail="El correo ya está registrado por otro usuario")

        if cambios:
            columnas = ", ".join(f"{campo} = %s" for campo in cambios)
            valores = list(cambios.values()) + [usuario_id]
            try:
                cursor.execute(
                    f"UPDATE usuarios SET {columnas} WHERE id = %s",
                    tuple(valores),
                )
                if revocar:
                    revocar_sesiones(cursor, usuario_id)
                conn.commit()
            except mysql_errors.IntegrityError as exc:
                conn.rollback()
                raise _error_duplicado(exc)

        return _row_to_dict(_obtener_fila(cursor, usuario_id))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{usuario_id}/rol", response_model=UsuarioOut)
def cambiar_rol(
    usuario_id: int,
    datos: UsuarioRol,
    admin: dict = Depends(require_role("admin")),
):
    if usuario_id == admin["id"]:
        raise HTTPException(
            status_code=400,
            detail="No puedes cambiar tu propio rol. Usa otro administrador para hacerlo.",
        )
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        _obtener_fila(cursor, usuario_id)
        cursor.execute(
            "UPDATE usuarios SET rol = %s WHERE id = %s",
            (datos.rol, usuario_id),
        )
        conn.commit()
        return _row_to_dict(_obtener_fila(cursor, usuario_id))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{usuario_id}/activo", response_model=UsuarioOut)
def activar_desactivar(
    usuario_id: int,
    datos: UsuarioEstado,
    admin: dict = Depends(require_role("admin")),
):
    if usuario_id == admin["id"]:
        raise HTTPException(
            status_code=400,
            detail="No puedes desactivar tu propio usuario. Usa otro administrador para hacerlo.",
        )
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        _obtener_fila(cursor, usuario_id)
        cursor.execute(
            "UPDATE usuarios SET activo = %s WHERE id = %s",
            (int(datos.activo), usuario_id),
        )
        conn.commit()
        return _row_to_dict(_obtener_fila(cursor, usuario_id))
    except MySQLError:
        conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
