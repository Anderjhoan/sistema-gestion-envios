# Sistema de Envios — API REST

API REST construida con **FastAPI** y **mysql-connector-python** sobre la base de datos
`sistema_envios` (XAMPP / MySQL local). Incluye autenticación JWT con bcrypt, roles
`admin` / `operador`, CRUD de paquetes y usuarios, paginación y filtros.

## Requisitos

- Python 3.10+ (probado con 3.12)
- XAMPP con MySQL/MariaDB en ejecución y la base de datos `sistema_envios` creada
  con las tablas `paquetes`, `usuarios`, `password_reset_tokens` y `paquete_historial`

## Migración del historial de estados

Si la tabla `paquete_historial` no existe, ejecutar una vez el script
`sql/001_paquete_historial.sql` con `get_connection()` (cada sentencia por
separado; `mysql-connector` 26.x no soporta `execute(..., multi=True)`):

```powershell
$env:PYTHONPATH = "libs"
python -c "from app.database import get_connection as g; c=g(); cur=c.cursor(); sql=open('sql/001_paquete_historial.sql', encoding='utf-8').read(); sql='\n'.join(linea for linea in sql.splitlines() if not linea.lstrip().startswith('--')); [cur.execute(s) for s in sql.split(';') if s.strip()]; c.commit(); cur.close(); c.close()"
```

El backfill es idempotente, así que puede ejecutarse más de una vez sin duplicar filas.

El script crea la tabla con FK a `paquetes` (`ON DELETE CASCADE`) y `usuarios`
(`ON DELETE SET NULL`), índice `(paquete_id, fecha_cambio)` y un backfill
idempotente que genera una entrada "Registro migrado" para los paquetes
existentes. Verificar siempre el resultado con el MCP de MySQL (solo lectura).

## Instalación

Las dependencias están vendorizadas en la carpeta `libs/`. No hace falta instalarlas
globalmente: basta con añadir `libs/` al `PYTHONPATH`.

1. Clonar/copiar el proyecto y situarse en la carpeta `backend`:

   ```powershell
   cd C:\xampp\htdocs\sistema_envios\backend
   ```

2. Si `libs/` no existe o está incompleta, instalar las dependencias ahí:

   ```powershell
   python -m pip install --target libs -r requirements.txt
   ```

   `requirements.txt` incluye: `fastapi`, `uvicorn[standard]`,
   `mysql-connector-python`, `pydantic`, `bcrypt`, `python-dotenv` y `PyJWT`.

3. Copiar `.env.example` a `.env` y ajustar los valores:

   ```powershell
   Copy-Item .env.example .env
   ```

## Variables de entorno (`.env`)

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `DB_HOST` | Host de MySQL | `127.0.0.1` |
| `DB_PORT` | Puerto de MySQL | `3306` |
| `DB_USER` | Usuario de MySQL | `root` |
| `DB_PASSWORD` | Contraseña de MySQL | *(vacía)* |
| `DB_NAME` | Nombre de la base de datos | `sistema_envios` |
| `SECRET_KEY` | Clave secreta para firmar JWT | *(obligatoria)* |
| `JWT_ALGORITHM` | Algoritmo del token | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Minutos de validez del token | `60` |
| `CORS_ORIGINS` | Orígenes permitidos, separados por coma | `http://localhost:5173,...` |

El frontend de Vite corre en `http://localhost:5173`, que ya está permitido en los
valores por defecto y en `.env`. Para permitir otro origen, agrégalo a `CORS_ORIGINS`.

Para generar una `SECRET_KEY` segura:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

> `backend/.env` y `backend/libs/` están excluidos en el `.gitignore` de la raíz
> del proyecto (`C:\xampp\htdocs\sistema_envios\.gitignore`).

## Ejecución

Establecer `PYTHONPATH=libs` y arrancar uvicorn desde la carpeta `backend`:

```powershell
$env:PYTHONPATH = "libs"
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

La documentación interactiva queda disponible en:

- Swagger UI: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- Comprobación: <http://127.0.0.1:8000/>

## Autenticación y roles

1. `POST /usuarios/login` con `{"usuario": "...", "password": "..."}` devuelve
   `access_token`, `expires_in` y los datos del usuario.
2. Enviar el token como `Authorization: Bearer <access_token>` en las rutas protegidas.
3. Registro: `POST /usuarios/registro`. Un registro público solo puede crear
   usuarios `operador`; para crear un `admin` hay que estar autenticado como admin.
   Las contraseñas deben tener al menos 8 caracteres, una mayúscula, una minúscula
   y un número (máx. 72), y se guardan siempre hasheadas con bcrypt.

## Endpoints principales

### Paquetes

| Método | Ruta | Descripción | Acceso |
|---|---|---|---|
| GET | `/paquetes` | Lista paginada y filtrable | público |
| GET | `/paquetes/{id}` | Detalle de un paquete | público |
| POST | `/paquetes` | Crear paquete | autenticado |
| PUT / PATCH | `/paquetes/{id}` | Actualizar paquete (acepta `nota` opcional al cambiar `estado`) | autenticado |
| GET | `/paquetes/{id}/historial` | Historial de cambios de estado | autenticado |
| DELETE | `/paquetes/{id}` | Eliminar paquete | solo admin |

### Historial y rastreo

| Método | Ruta | Descripción | Acceso |
|---|---|---|---|
| GET | `/paquetes/{id}/historial` | Movimientos ordenados por fecha (incluye nota y usuario) | autenticado |
| GET | `/rastreo/{codigo}` | Estado actual, destinatario enmascarado y línea de tiempo | público |

Cada alta de paquete registra un movimiento con `estado_anterior = null`.
En `PATCH`/`PUT` solo se registra un movimiento cuando `estado` cambia; `nota`
(max. 500 caracteres) se acepta únicamente junto con un cambio de estado (de lo
contrario responde `400`). Alta y actualización confirman paquete + historial en
una misma transacción. El rastreo público no expone remitente, dirección, costo
ni nombre de usuario; código inexistente responde `404`.

Filtros de `GET /paquetes`: `pagina` (≥1), `por_pagina` (1–100), `estado`,
`destino_ciudad` y `tipo`. La respuesta incluye `total`, `pagina`, `por_pagina`
e `items`.

### Usuarios

| Método | Ruta | Descripción | Acceso |
|---|---|---|---|
| GET | `/usuarios` | Lista paginada | autenticado |
| GET | `/usuarios/{id}` | Detalle de usuario | autenticado |
| POST | `/usuarios/registro` | Registrar usuario | público (solo `operador`) |
| POST | `/usuarios/login` | Obtener JWT | público |
| PUT | `/usuarios/{id}` | Editar propio usuario (o cualquier usuario si es admin) | autenticado |
| PUT | `/usuarios/{id}/rol` | Cambiar rol | solo admin |
| PUT | `/usuarios/{id}/activo` | Activar / desactivar | solo admin |

## Manejo de errores

Los errores se centralizan en `app/errors.py`:

- `400` validación de reglas de negocio
- `401` no autenticado / token inválido o expirado
- `403` sin permisos por rol o usuario inactivo
- `404` recurso no encontrado
- `409` valor duplicado (código de paquete o usuario)
- `422` datos de entrada inválidos
- `503` error de MySQL
- `500` error interno no controlado

Todas las operaciones cierran explícitamente sus cursores y conexiones.
