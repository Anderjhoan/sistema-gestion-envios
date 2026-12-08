# AGENTS.md — Sistema de Gestión de Envíos

Guía de contexto técnico y reglas para sesiones de desarrollo en este repositorio.

## 1. Descripción general y stack

Aplicación para gestionar envíos de paquetes.

- **Backend**: FastAPI + `mysql-connector-python` sobre MySQL/XAMPP (base de datos `sistema_envios`). Autenticación JWT, hash bcrypt, CORS configurable. Dependencias vendorizadas en `backend/libs/` (se cargan vía `PYTHONPATH`, no requieren instalación global).
- **Frontend**: React 19 + Vite 6 (JavaScript/JSX) + Axios + React Router. Vite 6 se usa porque el entorno tiene Node 20.11.0 (Vite 7 exige Node ≥20.19).
- **Comunicación**: REST JSON. El frontend apunta a `VITE_API_URL=http://127.0.0.1:8000`; el backend corre en `:8000` y el frontend en `:5173`.

## 2. Estructura del proyecto

```
sistema_envios/
├── AGENTS.md                 # esta guía
├── README.md                 # visión general y arranque
├── .gitignore                # ignora backend/.env, backend/libs/, frontend/node_modules/, dist/, .env
├── opencode.json             # configuración del MCP de MySQL (solo lectura)
├── backend/
│   ├── .env / .env.example   # DB, JWT, CORS, FRONTEND_URL, SMTP, BCV
│   ├── main.py               # app FastAPI, CORS, errores, routers, lifespan del scheduler BCV
│   ├── requirements.txt
│   ├── libs/                 # dependencias Python vendorizadas (ignoradas por git)
│   └── app/
│       ├── database.py       # get_connection() con variables de entorno
│       ├── auth.py           # bcrypt, JWT con claim tv, get_current_user, require_role, revocar_sesiones
│       ├── rate_limit.py     # limitador de intentos en memoria (login, recuperación, cambio de clave)
│       ├── auditoria.py      # logs_auditoria: registrar en la misma transacción + consulta/exportación
│       ├── exportacion.py    # CSV con BOM UTF-8 y separador ';' (sin dependencias)
│       ├── filtros.py        # validar_rango / texto_busqueda compartidos por lista y CSV
│       ├── errors.py         # manejadores centralizados (400/401/403/404/409/422/429/503/500)
│       ├── historial.py      # lectura/escritura de paquete_historial (misma transacción)
│       ├── password_reset.py # tokens sha256, expiración, uso único, envío SMTP
│       ├── tasas.py          # tasa BCV vigente, registro y consulta a la API pública
│       ├── bcv_scheduler.py  # refresco periódico de la tasa BCV (asyncio, sin dependencias)
│       ├── config.py         # helpers decimal_env/float_env para leer tarifas desde .env
│       ├── costos.py         # ConfiguracionCostos y calcular_costo_envio (paquetes, envíos y rutas)
│       ├── rutas.py          # geocodificación con caché MySQL, Nominatim/OSRM, orden de paradas y tarifa por distancia
│       ├── facturas.py       # cálculo bimoneda, correlativo y persistencia de facturas
│       ├── dashboard.py      # agregaciones de solo lectura para GET /dashboard/resumen
│       ├── schemas.py        # modelos Pydantic (paquetes, envíos, usuarios, rastreo, tasas, facturas, rutas, dashboard)
│       ├── sql/
│       │   ├── 001_paquete_historial.sql # CREATE TABLE + backfill (ejecutar una vez)
│       │   ├── 002_despachos.sql        # envios + paquetes.envio_id (idempotente)
│       │   ├── 003_facturacion.sql      # tasas_cambio, factura_correlativos, facturas
│       │   ├── 004_metodos_pago.sql     # CHECK inicial de métodos de pago
│       │   ├── 005_metodos_pago_expandidos.sql
│       │   ├── 006_metodos_pago_actualizados.sql
│       │   ├── 007_cedula_remitente.sql  # paquetes/facturas.remitente_cedula (idempotente)
│       │   ├── 008_referencia_pago.sql   # facturas.referencia_pago (idempotente)
│       │   ├── 010_puntos_ruta.sql      # paquetes/envios: puntos exactos de origen y destino (idempotente)
│       │   ├── 009_ubicaciones_cache.sql # ubicaciones_cache: caché de coordenadas (idempotente)
│       │   ├── 011_email_usuarios.sql   # email único en usuarios (uq_usuarios_email, idempotente)
│       │   ├── 012_token_version.sql   # usuarios.token_version (invalidación de JWT, idempotente)
│       │   ├── 013_logs_auditoria.sql  # logs_auditoria (auditoría interna, idempotente)
│       │   ├── 014_paquetes_creado_por.sql # paquetes.creado_por_* + backfill (idempotente)
│       │   ├── 015_indices_escalabilidad.sql # índices compuestos para evitar filesorts/full scans (idempotente)
│       │   └── 016_escalabilidad_largo_plazo.sql # logs_auditoria.id BIGINT, TIMESTAMP→DATETIME, paquetes.eliminado_en (idempotente)
│       └── routers/
│           ├── paquetes.py   # CRUD de paquetes, paginación, filtros, códigos, costo e historial
│           ├── envios.py     # despachos consolidados: alta con paquetes, manifiesto y cambios de estado
│           ├── facturas.py   # emisión/consulta por paquete + GET /facturas y export CSV
│           ├── auditoria.py  # GET /auditoria y /auditoria/export.csv (solo admin)
│           ├── tasas.py      # consulta, edición manual y sincronización de la tasa BCV
│           ├── usuarios.py   # CRUD, roles, activación, login y GET /usuarios/operadores
│           ├── rastreo.py    # consulta pública de envíos por código (sin autenticación)
│           ├── rutas.py      # cotización individual, mapa por paquete y ruta de despacho
│           ├── configuracion.py # GET /configuracion/tarifas (público, tarifas vigentes)
│           ├── dashboard.py  # GET /dashboard/resumen (autenticado, solo lectura)
│           └── recuperacion.py
└── frontend/
    ├── .env / .env.example   # VITE_API_URL, VITE_EMPRESA_*, VITE_MAPA_*
    ├── index.html            # lang="es", título y viewport
    ├── vite.config.js
    └── src/
        ├── main.jsx          # BrowserRouter + ErrorBoundary + ToastProvider
        ├── App.jsx           # rutas, sesión, guard SoloAdmin, barra superior
        ├── api/client.js     # Axios: Bearer, timeout 30s, 401→/login?sesion=expirada + retorno, extraerError (422/403/429/503/offline)
        ├── services/         # authService, paquetesService, enviosService, usuariosService, recuperacionService, rastreoService, tasasService, facturasService, rutasService, tarifasService, dashboardService, auditoriaService (aceptan { signal })
        ├── utils/formato.js  # formateo USD/VES/tasa/fecha y cálculo de montos
        ├── utils/descargar.js # CSV autenticado (blob); convierte errores JSON en mensaje
        ├── components/       # Modal (Escape/foco), ConfirmDialog, Toast, ErrorBoundary, EstadoTabla,
        │                     # Paginacion, FiltrosPaquetes, FiltroOperador, RangoFechas,
        │                     # TablaPaquetes, TablaEnvios, PaqueteForm, EnvioForm, UsuarioForm,
        │                     # EstadoChip, LineaTiempo, HistorialPaquete, IndicadorTasaBCV,
        │                     # TasaCambioForm, FacturaForm, FacturaPreview, EtiquetaPaquete, GuiaDespacho,
        │                     # MapaRuta, ResumenRuta, RutaPaqueteDetalle, RutaDespachoDetalle, SelectorUbicacion,
        │                     # TarjetaKPI, DistribucionEstados, ResumenMetodosPago, UltimosPaquetes,
        │                     # Iconos (SVG inline sin dependencias: botones y acciones de tabla)
        ├── hooks/            # useTarifas, useDebouncedCallback, usePeticionCancelable
        └── pages/            # Login, ForgotPassword, ResetPassword, Dashboard, Paquetes, Despachos, Facturación, Usuarios, Auditoría, Rastreo
```

### Base de datos (`sistema_envios`)

- **paquetes**: `id`, `codigo` (UNIQUE), remitente, `remitente_cedula` (varchar(20) NULL, opcional; validada en backend/frontend con patrón `V-12345678-9` / `E-1234567` / `12345678`), destinatario, dirección, `destino_ciudad`, `peso decimal(5,2)`, `tipo`, `estado` (default `Pendiente`), `costo decimal(10,2)`, `fecha_creacion`, `envio_id` (INT NULL, FK a `envios(id)` con `ON DELETE SET NULL`, índice `idx_paquetes_envio`). Índices en `estado` y `destino_ciudad`. Agregada por `007_cedula_remitente.sql` (idempotente). `eliminado_en` (DATETIME NULL, migración `016`, **al final** de la tabla) implementa borrado lógico: `DELETE /paquetes/{id}` hace `UPDATE ... SET eliminado_en = NOW()` y mantiene historial, facturas y referencias; los listados, `/rastreo`, rutas, dashboard y asignación a despachos filtran `eliminado_en IS NULL`. El `codigo` sigue siendo UNIQUE, por lo que un paquete eliminado conserva su código. ⚠️ En `COLUMNAS` de `routers/paquetes.py` la cédula va **al final**: los índices posicionales `fila[9]`=costo y `fila[11]`=`envio_id` los usa también `facturas.py`.
- **envios** (despachos consolidados): `id`, `codigo` UNIQUE `DSP-AAAAMMDDHHMMSS-XXXXXX`, `descripcion` (ruta, opcional), `notas` (opcional), `estado` (`Programado` por defecto; `Programado` → `En ruta` → `Completado`), `distancia_km decimal(10,2) NULL`, `costo_operativo decimal(10,2) NULL`, `usuario_id` (FK a `usuarios`, `ON DELETE SET NULL`), `fecha_creacion`. Creada por `backend/sql/002_despachos.sql` (idempotente, agrega también `paquetes.envio_id`). Agrupa paquetes de distintos remitentes/destinatarios/direcciones **sin alterar el cálculo de costo por paquete**.
- **usuarios**: `id`, `nombre_completo`, `usuario` (UNIQUE), `email`, `password_hash`, `rol enum('admin','operador')`, `activo`, `fecha_creacion`.
- **password_reset_tokens**: `usuario_id` (FK), `token_hash` (UNIQUE, sha256), `expiracion`, `usado`, `fecha_creacion`.
- **usuarios.email**: obligatorio y único (`uq_usuarios_email`, migración `011`). Se normaliza a minúsculas en backend y frontend; se rechazan correos ficticios `@sistemaenvios.local` y formatos inválidos (409 en duplicados, 422 en formato). El login sigue siendo por `usuario`, no por correo; el correo se usa para recuperación.
- **usuarios.token_version** (migración `012`, `INT NOT NULL DEFAULT 0`, al final de la tabla): versión de sesión. Cada JWT incluye el claim `tv`; `get_current_user` lo compara con la columna y devuelve `401` si difiere o si el token no trae `tv`. Se incrementa al cambiar la contraseña (`POST /usuarios/me/password`, `PUT /usuarios/{id}` con password y `POST /recuperacion/restablecer`), invalidando las sesiones anteriores. **No se expone en `UsuarioOut`** ni se agrega a `CAMPOS` en `routers/usuarios.py` (los índices posicionales `row[7]`=hash y `row[8]`=tv del login dependen de esto).
- **paquete_historial**: `id`, `paquete_id` (FK `ON DELETE CASCADE`), `estado_anterior` (NULL en el alta), `estado_nuevo`, `nota` (varchar(500), pública), `usuario_id` (FK `ON DELETE SET NULL`, nullable), `usuario_nombre` (instantánea), `fecha_cambio`. Índice `(paquete_id, fecha_cambio)`. Creada por `backend/sql/001_paquete_historial.sql` (incluye backfill idempotente).
- **tasas_cambio** (facturación): historial append-only de la tasa BCV. `id`, `tasa_bs_por_usd decimal(18,4)`, `fuente` (`manual`/`api`), `usuario_id` (FK `ON DELETE SET NULL`), `usuario_nombre`, `fecha_actualizacion`. La tasa vigente es la última por `fecha_actualizacion DESC, id DESC`. Creada por `003_facturacion.sql`; `CHECK` de valor > 0 y fuente válida.
- **factura_correlativos** (facturación): `anio` (PK), `ultimo`, `actualizado_en`. Control del consecutivo `FAC-YYYY-00001` con `INSERT ... ON DUPLICATE KEY UPDATE ultimo = ultimo + 1` dentro de la transacción de emisión. Los números consumidos no se reutilizan.
- **facturas** (facturación): `id`, `correlativo` (UNIQUE), `paquete_id` (UNIQUE, FK `ON DELETE SET NULL`), `envio_id` (FK informativo), snapshot del paquete (`paquete_codigo`, `remitente`, `remitente_cedula`, `destinatario`, `direccion`, `destino_ciudad`, `peso`, `tipo`), `subtotal_usd`, `porcentaje_iva`, `iva_usd`, `total_usd`, `tasa_bcv` (congelada), `total_ves`, `metodo_pago`, `referencia_pago` (varchar(50) NULL), `usuario_id`, `usuario_nombre`, `fecha_emision`. Índices `idx_facturas_fecha` y `idx_facturas_envio`. `CHECK` de IVA (0/16) y de métodos de pago (actuales + legacy). Creada por `003_facturacion.sql`, ajustada por `004`–`006`, con `remitente_cedula` agregada por `007_cedula_remitente.sql` y `referencia_pago` por `008_referencia_pago.sql` (ambas NULL en facturas anteriores, por lo que siguen imprimiendo igual). Sin `CHECK` de referencia: se exige solo al emitir en `app/facturas.py` (`_referencia_factura`).

## 3. Comandos de desarrollo y compilación

### Backend (desde `backend/`)

```powershell
cd C:\xampp\htdocs\sistema_envios\backend
$env:PYTHONPATH = "libs"
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- Las dependencias están en `backend/libs/`; **no** instalarlas globalmente. Si faltan: `python -m pip install --target libs -r requirements.txt`.
- `load_dotenv()` residente en `app/database.py` y `main.py` localiza `backend/.env` al subir desde la carpeta del archivo; funciona aunque se lance uvicorn desde `backend/`.
- Docs: `http://127.0.0.1:8000/docs`. Health check: `GET /`.
- Variables de facturación en `backend/.env`: `BCV_API_URL` (default `https://ve.dolarapi.com/v1/dolares/oficial`), `BCV_API_TIMEOUT` (default `5`), `BCV_SYNC_INTERVAL_MINUTES` (default `60`, `0` desactiva el refresco automático).
- Tras cambiar `app/schemas.py`, cualquier módulo importado por `main.py` o cualquier archivo `.env`, **reiniciar Uvicorn** aunque tenga `--reload`: en este entorno el watcher a veces no recarga y el servidor sigue sirviendo valores o schemas antiguos (se detecta porque `/openapi.json` muestra lo viejo y `GET /configuracion/tarifas` no refleja las tarifas nuevas). Verificar siempre el enum de `FacturaCreate` en `/openapi.json` y las tarifas en `/configuracion/tarifas`. Si el puerto 8000 queda ocupado por un proceso huérfano del `--reload`, detener el árbol de procesos Python antes de relanzar.

### Frontend (desde `frontend/`)

```powershell
cd C:\xampp\htdocs\sistema_envios\frontend
npm run dev        # http://localhost:5173
npm run build      # verificación de compilación (Vite)
```

## 4. Reglas de negocio y flujos implementados

### Autenticación y roles
- Login: `POST /usuarios/login` devuelve JWT (`access_token`, `expires_in`, `usuario`). Contraseñas hasheadas con **bcrypt** (`$2b$`).
- Roles: `admin` y `operador`. `admin`: DELETE de paquetes y despachos, `PUT /tasa-cambio`, listado de usuarios (`GET /usuarios`, solo admin) y cambio de rol/estado. `operador`: lectura y escrituras de paquetes/despachos, **sin** borrar ni listar/gestionar usuarios. `GET /usuarios` exige `require_role("admin")` en el backend para coincidir con `SoloAdmin` del frontend; `PUT /usuarios/{id}/rol` y `PUT /usuarios/{id}/activo` devuelven 400 si el admin intenta modificarse a sí mismo (mensaje: "Usa otro administrador para hacerlo"), igual que bloquea el frontend. `POST /usuarios/registro` sigue sin exigir token, pero solo un admin solicitante puede crear usuarios con rol `admin` (si no, 403). No hay DELETE de usuarios: se desactivan con `PUT /usuarios/{id}/activo`.
- Frontend: token en `localStorage`; interceptor añade `Authorization: Bearer <token>`; ante 401 limpia sesión, guarda la ruta actual en `sessionStorage` y redirige a `/login?sesion=expirada` (LoginPage avisa y vuelve a la ruta previa). Ruta `/usuarios` protegida por `SoloAdmin`.
- Cambio de contraseña del propio usuario: `POST /usuarios/me/password` (`CambiarPassword`: `actual`, `nueva`). Verifica la clave actual (400 si no coincide), rechaza reutilizar la misma (400) e incrementa `token_version`; devuelve un **nuevo `access_token`** para no deslogear la sesión actual. `PUT /usuarios/{id}` con `password` sigue siendo solo para que un admin cambie la clave de otro usuario (también incrementa la versión); si el propio usuario lo intenta ahí devuelve 400. Frontend: botón "Cambiar contraseña" en la barra superior → modal `CambiarPasswordForm` (`utils/password.js` espeja `_validar_password` y también lo usa `UsuarioForm`); `authService.cambiarPassword` guarda el token rotado en `localStorage`. `ResetPasswordPage` advierte que se cierran las sesiones activas.
- Rate limiting: `app/rate_limit.py` (en memoria, sin dependencias nuevas; se reinicia con Uvicorn, no apto para multi-worker). Login: 5 intentos/5 min por usuario + 20/5 min por IP; `/recuperacion/solicitar`: 3/15 min por IP y por correo; `/recuperacion/restablecer`: 9/15 min por IP; `/usuarios/me/password`: 5/15 min por IP y por usuario. Exceso → `429` con `Retry-After`. Configurable en `.env` (`RATE_LIMIT_ENABLED=0` desactiva; `LOGIN_INTENTOS`, `LOGIN_INTENTOS_IP`, `LOGIN_VENTANA_MINUTOS`, `RECUPERACION_SOLICITUDES`, `RECUPERACION_VENTANA_MINUTOS`, `CAMBIO_PASSWORD_INTENTOS`, `CAMBIO_PASSWORD_VENTANA_MINUTOS`). Se leen al importar: reiniciar Uvicorn al cambiarlos.

### Paquetes
- Códigos: si no se envía `codigo` (o viene vacío), el backend genera `ENV-AAAAMMDDHHMMSS-XXXXXX` y verifica unicidad en BD antes de insertar (reintentos + `UNIQUE` + 409). El frontend previsualiza el código, permite "Regenerar" y lo muestra de solo lectura al editar.
- Costo automático: `peso * COSTO_TARIFA_POR_KG` + recargo por tipo (`COSTO_RECARGO_SOBRE` para Sobre y Documento, `COSTO_RECARGO_PAQUETE`, `COSTO_RECARGO_CAJA`), redondeado a 2 decimales con `ROUND_HALF_UP`. Defaults: 1.0 por kg, Sobre/Documento +0.5, Paquete +1.0, Caja +2.0. Se calcula en POST si `costo` es `None` y en PATCH/PUT si cambian `peso` o `tipo` sin costo explícito. El frontend obtiene las tarifas de `GET /configuracion/tarifas` vía `tarifasService`/`useTarifas` y `calcularCostoLocal` actualiza el campo en tiempo real; si la consulta falla usa `TARIFAS_FALLBACK`, que debe espejar los defaults del backend. Los importes ya guardados (paquetes y facturas) no se recalculan al cambiar tarifas; solo afecta a cálculos nuevos.
- Cédula del remitente: campo opcional `remitente_cedula` en alta/edición de paquetes y en paquetes nuevos de un despacho. Patrón compartido backend (`CEDULA_PATRON` en `app/schemas.py`) y frontend (`esCedulaValida` en `paquetesService.js`): prefijo `V`/`E` opcional, 6–9 dígitos y dígito verificador opcional tras guion; máx. 20 caracteres. Al emitir, `emitir_factura` copia el valor al snapshot `facturas.remitente_cedula`; `FacturaPreview` lo muestra como `C.I.: ...` debajo del remitente dentro del mismo bloque de `.factura-datos` (no añade celda al grid, así que la impresión sigue en 1 hoja). Las facturas antiguas con `NULL` no muestran nada.
- Enums: estados `Pendiente`, `En tránsito`, `Entregado`, `Cancelado`; tipos `Caja`, `Sobre`, `Paquete`, `Documento` (idénticos en backend y frontend).
- Validación: `0 < peso ≤ 999.99`, `costo ≥ 0`, longitudes de texto y whitelist de columnas en actualizaciones.
- Listados: paginación `pagina`/`por_pagina` (1–100) y filtros `estado`, `destino_ciudad`, `tipo`. Respuesta: `{total, pagina, por_pagina, items}`.

### Despachos consolidados (`/envios`, alias `/api/envios`)
- Router `app/routers/envios.py`, autenticado (JWT). Esquemas en `app/schemas.py`: `EnvioCreate`, `EnvioUpdate`, `EnvioCambioEstado`, `EnvioOut`, `EnvioDetalleOut`, `PaqueteNuevoEnvio`, `EstadoEnvio`.
- `GET /envios`: listado **paginado** (`pagina`/`por_pagina`, 1–100, defaults 1/20) con respuesta `{total, pagina, por_pagina, items}`; cada item incluye `cantidad_paquetes` y `peso_total` calculados con un único `LEFT JOIN` agregado (sin N+1). Filtros opcionales `estado`, `usuario_id`, `desde`/`hasta`. `GET /envios/{id}`: detalle/manifiesto con sus paquetes. El frontend `enviosService`/`DespachosPage` tolera además una respuesta plana (array) por si el backend no se ha reiniciado. `POST /envios`: alta; `PUT /envios/{id}`: edición; `DELETE /envios/{id}`: baja (solo admin); `PATCH /envios/{id}/estado`: avance de estado.
- `GET /paquetes` acepta `sin_despacho=true` para limitar la lista a paquetes con `envio_id IS NULL`. El modal de despachos combina ese filtro con `estado=Pendiente` en el servidor, sin filtrar en el navegador.
- Alta: exige al menos 1 paquete. Acepta `paquetes_nuevos` (cada uno con remitente, destinatario, dirección, destino, peso, tipo; costo opcional — si falta se calcula con `calcular_costo_envio`, la misma fórmula de siempre) y/o `paquetes_existentes` (ids en estado `Pendiente` y sin despacho). Todo en una sola transacción. **Asignar un paquete existente no crea entrada en `paquete_historial`**. Los paquetes nuevos sí registran su alta normal (`estado_anterior = NULL`).
- Transición forzada: `Programado → En ruta → Completado`. Cualquier otro salto → `400`. Al pasar a `En ruta`, los paquetes asociados pasan a `En tránsito`; al pasar a `Completado`, pasan a `Entregado`. Cada cambio real se registra en `paquete_historial` con nota `Despacho DSP-... — <estado>` y el usuario autenticado. Los paquetes que ya estén en el estado destino no generan movimiento duplicado.
- `PUT /envios/{id}` acepta campos parciales: descripción, notas, origen, distancia, costo operativo, estado y `paquetes_existentes`. En edición, `paquetes_existentes` es el conjunto final del lote: quitar un paquete lo desvincula (`En tránsito` → `Pendiente` con historial; `Pendiente` queda igual; `Entregado`/`Cancelado` conservan su estado sin revivirlos) y agregar uno exige `Pendiente` y sin despacho (400/404/409). El lote nunca puede quedar vacío. Los saltos de estado siguen siendo solo hacia adelante y no se pueden combinar con cambios de paquetes al completar. Un despacho `Completado` solo admite metadatos: cambiar estado o paquetes → 400.
- `DELETE /envios/{id}` (solo admin; operador → 403) no borra paquetes: los desvincula, devuelve los `En tránsito` a `Pendiente` con historial y conserva el estado de los ya cerrados. Bloquea con 400 si el despacho está `Completado` o si alguno de sus paquetes tiene factura emitida, indicando los códigos en el mensaje. Las facturas son snapshot y no se reescriben al asignar o liberar paquetes.
- `GET /paquetes` (y `GET /paquetes/{id}`) incluyen `envio_id` y `envio_codigo` para mostrar el badge `DSP-...` en la tabla. El frontend usa `enviosService.js`, la pestaña `/despachos` en la barra superior, `TablaEnvios`, `EnvioForm`, `Modal` y el badge discreto en `TablaPaquetes`. `EnvioForm` sirve para alta y edición: en edición no crea paquetes nuevos, muestra los asignados más los pendientes sin despacho, etiqueta `En este despacho` y deshabilita el lote cuando el estado es `Completado`. `TablaEnvios` expone Editar (también en completados) y Eliminar (admin, deshabilitado en completados) con `ConfirmDialog`. La tabla es responsiva: en escritorio muestra todas las columnas sin scroll horizontal (en pantallas estrechas se permite el desplazamiento).

### Dashboard operativo
- `GET /dashboard/resumen`: autenticado (JWT, admin u operador), **solo lectura**. Lógica en `app/dashboard.py` (recibe un cursor, sin abrir conexiones) y router delgado en `app/routers/dashboard.py`, registrado en `main.py`. Sin alias `/api`, sin migraciones y sin escrituras. Esquemas `Dashboard*Out` en `app/schemas.py`.
- Respuesta: `generado_en`, `paquetes` (`total`, `por_estado`, `sin_despacho`), `despachos` (`total`, `programados`, `en_ruta`, `completados`, `activos = programados + en_ruta`), `facturacion` (`tasa_bs_por_usd`, `tasa_configurada`, `hoy`, `historico`, `por_metodo`) y `ultimos_paquetes` (5, ordenados por `fecha_creacion DESC, id DESC`).
- Estados del resumen: paquetes `Pendiente`/`En tránsito`/`Entregado`/`Cancelado`; despachos `Programado`/`En ruta`/`Completado`. Se rellenan con 0 los estados canónicos ausentes y se conservan estados extra de BD. `sin_despacho` cuenta `envio_id IS NULL`.
- Facturación: "hoy" usa `fecha_emision >= CURDATE()` y `< CURDATE() + INTERVAL 1 DAY` (zona horaria de MySQL). El histórico en Bs es **`SUM(total_ves)`** (monto real cobrado con la tasa congelada de cada factura), no `total_usd × tasa vigente`. La tasa vigente se reutiliza de `obtener_tasa_vigente(cursor)` solo para mostrarla; si no hay tasa, `tasa_configurada=false` y `tasa_bs_por_usd=null`. `por_metodo` incluye los métodos legacy tal como están guardados. Montos con `Decimal` y `ROUND_HALF_UP` a 2 decimales.
- Frontend: `/dashboard` es la vista inicial (`/` y login redirigen ahí; enlace "Dashboard" primero en la barra). `/paquetes` queda intacto y sigue siendo el fallback de rutas desconocidas y del guard `SoloAdmin`. `dashboardService.js` centraliza la llamada; `DashboardPage.jsx` compone `TarjetaKPI`, `DistribucionEstados`, `ResumenMetodosPago` y `UltimosPaquetes`; botón "Actualizar", carga y error con `extraerError`.
- Formato: USD con `formatearUSD`, Bs con `formatearVES`, tasa con `formatearTasa`, fechas con `formatearFecha`. Si la tasa o los Bs son `null`, se muestra `—`/"Sin tasa BCV" (no `Bs. 0,00`).
- Estilos en `index.css` bajo el bloque `/* --- Dashboard operativo --- */`, antes de `@page`; KPIs y bloques con `grid-template-columns: repeat(auto-fit, minmax(...))` y `.dashboard-grid` de dos columnas que se apila a ≤900 px. **No tocar** `@media print` ni los estilos de factura.

### Historial de estados
- `crear_paquete` inserta el paquete y una fila en `paquete_historial` con `estado_anterior = NULL` y el usuario autenticado, en **una sola transacción** (`conn.commit()` al final).
- `actualizar_paquete` lee la fila con `SELECT ... FOR UPDATE`, extrae `nota` del payload (no es columna de `paquetes`) y solo registra movimiento si `estado` cambia realmente. Si se envía `nota` sin cambio de estado → `400`. `nota` es pública y se muestra en `/rastreo` (sin flag de visibilidad).
- `PATCH`/`PUT` sin cambio de `estado` (o con el mismo valor) **no** generan historial: el formulario envía siempre `estado`, por lo que la comparación en backend es obligatoria.
- `GET /paquetes/{id}/historial`: autenticado, devuelve la lista ordenada por `fecha_cambio DESC, id DESC` (más reciente primero, también en `/rastreo`) con usuario responsable y nota. La vista interna usa `Modal` + `HistorialPaquete` + `LineaTiempo` (botón "Historial" en `TablaPaquetes`).
- `usuario_nombre` guarda una instantánea del nombre; `usuario_id` se pone a `NULL` si se elimina el usuario. El borrado de un paquete elimina su historial (`ON DELETE CASCADE`).

### Rastreo público
- `GET /rastreo/{codigo}` es **público** (sin JWT). Devuelve código, estado, destinatario enmascarado (`Juan Perez` → `J*** P***`), tipo, `destino_ciudad`, `fecha_creacion` e historial con nota. **No** devuelve remitente, dirección, costo ni nombre de usuario.
- Código inexistente → `404` genérico; >50 caracteres → `422`. La colacción `utf8mb4_general_ci` hace la búsqueda case-insensitive.
- React: `/rastreo` (página `RastreoPage`) disponible con y sin sesión, enlazada desde el Login y desde la barra superior; admite deep link `/rastreo?codigo=ENV-...`. El enlace inferior lleva a `/paquetes` si hay sesión y a `/login` si no. El envío del formulario hace **una sola petición**: si el código coincide con `?codigo=` se consulta directo, si no se actualiza la URL y el efecto consulta; las peticiones se cancelan con `AbortController`. Fuera de la app conserva `100vh`/fondo gris; dentro de `.contenido` no ocupa un viewport completo.

### Facturación bimoneda (USD/VES)
- `costo` de paquetes está en **USD**. La factura calcula `subtotal_usd = costo`, `iva_usd = subtotal * porcentaje/100`, `total_usd = subtotal + iva` y `total_ves = total_usd * tasa_bcv`, con `Decimal` y `ROUND_HALF_UP` a 2 decimales. La tasa se congela en `tasa_bcv` al emitir; el frontend usa la misma fórmula en `calcularMontos` (`utils/formato.js`).
- Factura por paquete (`paquete_id` UNIQUE), con snapshot completo para que no se rompa si el paquete se edita o elimina (`ON DELETE SET NULL`). Emitir de nuevo un paquete facturado → `409`. Paquetes `Cancelado` → `400`.
- Correlativo anual `FAC-YYYY-00001` desde `factura_correlativos` con bloqueo transaccional; no se reutilizan correlativos de facturas borradas.
- Métodos de pago del modal: **USD** = `Efectivo`, `Zelle`, `Binance`; **VES** = `Efectivo`, `Pago Móvil`, `Transferencia`. Al cambiar de moneda se selecciona la primera opción válida. El `Literal` de `METODO_PAGO` y el `CHECK` de MySQL también aceptan los valores legacy (`Efectivo USD`, `Transferencia USD`, `Efectivo Bs.`, `Transferencia Bs.`, `Transferencia bancaria`) para conservar facturas anteriores.
- Referencia de pago: en `FacturaCreate` es opcional (se normaliza con `strip()`). `_referencia_factura` en `app/facturas.py` exige **mínimo 3 caracteres** para todo método que no sea efectivo (`Efectivo`, `Efectivo USD`, `Efectivo Bs.`); si falta lanza `HTTPException(400)` con mensaje explícito (no 422 genérico, porque `errors.py` homogeneiza los `RequestValidationError`). Si es efectivo, se guarda `NULL` aunque venga valor. Se congela en `facturas.referencia_pago`; no hay `CHECK` en MySQL para no invalidar las facturas históricas. El frontend muestra el campo solo para métodos no-efectivo y valida lo mismo antes de enviar.
- Endpoints: `GET /tasa-cambio` (JWT, cualquier rol), `PUT /tasa-cambio` (solo admin), `POST /tasa-cambio/sincronizar` (JWT), `POST /paquetes/{id}/factura` (JWT, 201) y `GET /paquetes/{id}/factura` (JWT, 404 si no existe). Tasa sin configurar al emitir → `409`.
- Sincronización BCV: `BCV_API_URL` (por defecto `https://ve.dolarapi.com/v1/dolares/oficial`, campo `promedio`), `BCV_API_TIMEOUT` (5 s). Si falla, se conserva la última tasa y se devuelve advertencia; sin tasa previa → `503`. Además, `app/bcv_scheduler.py` refresca periódicamente cada `BCV_SYNC_INTERVAL_MINUTES` (default 60; `0` desactiva) vía `lifespan`, usando `urllib` de la librería estándar (`asyncio.to_thread`), sin dependencias nuevas.
- `GET /paquetes` y `GET /paquetes/{id}` incluyen `factura_id` y `factura_correlativo` (LEFT JOIN a `facturas`) para el badge y la acción por fila en `TablaPaquetes`.
- Frontend: `IndicadorTasaBCV` en la cabecera de Paquetes (Editar solo admin, Sincronizar para todos), `TasaCambioForm`, `FacturaForm` (moneda → método, referencia condicional, IVA 0%/16%, vista previa de montos) y `FacturaPreview` (portal a `document.body`, datos del emisor desde `VITE_EMPRESA_*` con valores genéricos). La referencia se imprime en línea aparte dentro de `.factura-identificacion`, solo si existe: las facturas antiguas con `NULL` no añaden líneas.
- Barra de acciones de `FacturaPreview` (`.factura-barra.no-print`, `role="toolbar"`): botón **Volver** (alias de `onCerrar`), **Imprimir** (`window.print()`), conmutador **A4 / ticket 80 mm** y **Cerrar**. Es `position: sticky` en pantalla, se oculta en `@media print` (`.no-print` de `index.css` + refuerzo en `impresion.css`) y se cierra también con **Escape** (listener en `window`, sin re-registrar el efecto).
- Impresión sin librerías: `@page { size: A4; margin: 12mm }`; en `@media print` se oculta `#root` con `display: none`, se resetean `html/body` y `.factura-overlay`/`.factura-preview` (sin `max-height`/`overflow`), `.factura-print` usa `break-before: avoid` y los bloques llevan `break-inside: avoid` para imprimir en 1 hoja desde la página 1.

### Rutas, mapas y cotización por distancia (Leaflet + OpenStreetMap, sin API key)
- `app/config.py` centraliza `decimal_env`/`float_env`. `app/costos.py` contiene `ConfiguracionCostos` (lee `COSTO_*` al importar) y `calcular_costo_envio`; lo importan `routers/paquetes.py`, `routers/envios.py` y `app/rutas.py`. La fórmula es `peso * tarifa_por_kg + recargo`, configurable desde `.env`. `GET /configuracion/tarifas` (público, `TarifasOut`) devuelve `moneda`, `tarifa_por_kg`, `tarifa_por_km` y `recargos` para que el frontend no duplique constantes.
- Motor compartido `app/rutas.py`: geocodificación con Nominatim (`format=jsonv2`, `countrycodes`, `User-Agent`, intervalo mínimo entre consultas) y rutas con OSRM `/route` (1 destino) y `/trip` (lote, `roundtrip=false`, `source=first`; el recorrido termina en la última parada). Usa `urllib` estándar, sin dependencias nuevas en backend.
- Caché `ubicaciones_cache` (migración `009`): SHA-256 de `direccion|ciudad|region|pais` normalizados; columna `tipo_precision` (no `precision`, palabra reservada en MariaDB). Solo se cachean resultados encontrados. Si Nominatim no ubica la dirección completa, se reintenta con ciudad/región y se marca `precision: "ciudad"` con aviso.
- Errores limpios: destino no encontrado → `404` (`DestinoNoUbicadoError`); caída/timeout/429 de Nominatim u OSRM → `503` (`SinServicioError`). En despachos, los destinos no ubicados se devuelven en `no_ubicados` con `200`, sin romper el recorrido de los demás.
- Endpoints autenticados: `POST /rutas/cotizar` (devuelve origen/destino, `distancia_km`, `duracion_min`, `geometria`, `costo_base`, `recargo_distancia`, `tarifa_por_km`, `tarifa_sugerida`), `GET /rutas/paquete/{id}` y `GET /rutas/despacho/{id}` (paradas ordenadas, totales, geometría, avisos y `no_ubicados`). Registrados en `main.py`.
- Tarifa sugerida = `costo_base` (fórmula actual) + `distancia_km * RUTAS_TARIFA_POR_KM` (default 0.10 USD/km), con `Decimal` y `ROUND_HALF_UP` a 2 decimales. Es informativa: solo se aplica si el usuario la acepta en el campo editable de costo del paquete. No modifica facturación ni despachos automáticamente.
- Variables en `backend/.env`: `RUTAS_ORIGEN_NOMBRE` (Barquisimeto), `RUTAS_ORIGEN_LAT`, `RUTAS_ORIGEN_LON`, `RUTAS_REGION`, `RUTAS_PAIS`, `RUTAS_NOMINATIM_URL`, `RUTAS_OSRM_URL`, `RUTAS_USER_AGENT`, `RUTAS_TIMEOUT`, `RUTAS_GEOCODE_INTERVALO`, `RUTAS_TARIFA_POR_KM` (0.10), `RUTAS_MAX_PARADAS` (30). Tarifas de paquetes: `COSTO_TARIFA_POR_KG` (1.0), `COSTO_RECARGO_SOBRE` (0.5, también Documento), `COSTO_RECARGO_PAQUETE` (1.0), `COSTO_RECARGO_CAJA` (2.0). Todas se leen al importar: cambiar `.env` exige reiniciar Uvicorn.
- Frontend: dependencias `leaflet@1.9.x` + `react-leaflet@5.x` (compatible con React 19). `MapaRuta.jsx` es reutilizable para 1 destino o N paradas numeradas, usa `TileLayer` de OSM, `Polyline` con la geometría `[lat, lon]`, marcadores `L.divIcon` (sin imágenes externas) y `fitBounds` con `invalidateSize`. `ResumenRuta.jsx` muestra métricas y avisos; los montos los formatea con `formatearUSD` (distancia y duración con `toFixed`). `tarifasService.js` cachea `GET /configuracion/tarifas` con un solo vuelo y `useTarifas.js` expone el valor al formulario; `rutasService.js` centraliza las 3 llamadas de rutas (timeout ampliado para despachos).
- `PaqueteForm`: el costo es editable; peso/tipo solo lo recalculan mientras no sea manual. Botón "Calcular distancia y tarifa" rellena el costo sugerido y muestra vista previa del mapa; si cambian dirección/ciudad/peso/tipo se pide recalcular. En edición se respeta el costo guardado. `TablaPaquetes` tiene acción "Mapa" que abre `RutaPaqueteDetalle` en un modal.
- `TablaEnvios` tiene "Ver ruta en mapa" por despacho; `DespachosPage` abre `RutaDespachoDetalle` con distancia total, tiempo, paradas ordenadas y avisos. Opcional `VITE_MAPA_TILE_URL` y `VITE_MAPA_ATRIBUCION` en `frontend/.env`.
- Estilos `.modal-mapa`, `.mapa-ruta`, `.resumen-ruta`, `.ruta-aviso`, `.ruta-no-ubicados`, `.marcador-numero` en `index.css`. No tocar el bloque `@media print` ni los estilos de factura.
### Precisión de mapa y puntos exactos (010)
- `010_puntos_ruta.sql` agrega `origen_texto`, `origen_lat`, `origen_lon` a `paquetes` y a `envios`, y `destino_lat`, `destino_lon` a `paquetes`. Se agregan AL FINAL para no desplazar índices posicionales de facturación. Registros antiguos en NULL usan la sede por defecto y geocodificación por dirección.
- `app/rutas.py` incluye `resolver_origen`/`resolver_destino` (coordenadas exactas primero, texto después, sede por defecto al final), `buscar_ubicaciones` (Photon por defecto, `RUTAS_BUSQUEDA_*`), `geocodificar_reversa` (Nominatim `/reverse` con caché) y `cotizar` usa siempre OSRM con las coordenadas resueltas.
- Nominatim no permite autocompletado: las sugerencias en vivo usan Photon; Nominatim se reserva para geocodificación exacta e inversa. Ambos con rate limit y caché.
- Endpoints nuevos: `GET /rutas/origen`, `GET /rutas/buscar?q=...&limite=5`, `GET /rutas/reversa?lat=...&lon=...`. `POST /rutas/cotizar` y `GET /rutas/paquete/{id}` aceptan `origen_texto`, `origen_lat`, `origen_lon`, `destino_lat`, `destino_lon`. `GET /rutas/despacho/{id}` usa el origen guardado en `envios`.
- Variables nuevas: `RUTAS_BUSQUEDA_PROVEEDOR` (photon), `RUTAS_BUSQUEDA_URL`, `RUTAS_BUSQUEDA_MIN_CHARS` (3), `RUTAS_BUSQUEDA_LIMITE` (5), `RUTAS_BUSQUEDA_INTERVALO` (0.5), `RUTAS_BUSQUEDA_CACHE_MINUTOS` (10).
- Frontend: `SelectorUbicacion.jsx` con debounce de 500 ms, mínimo 3 caracteres, navegación por teclado y cancelación de peticiones. `MapaRuta.jsx` soporta marcadores arrastrables, clic para marcar origen/destino y `autoAjustar` desactivado en edición para evitar reencuadres. `PaqueteForm` precarga la sede, recalcula ruta/tarifa tras mover marcadores y solo sobrescribe el costo si no fue manual.
### Recuperación de contraseña
- `POST /recuperacion/solicitar`: respuesta neutra siempre ("Si el correo está registrado..."). Crea token `secrets.token_urlsafe(32)`, guarda solo `sha256`, marca los anteriores como usados, expira en `RESET_TOKEN_EXPIRE_MINUTES` (15 por defecto).
- `POST /recuperacion/restablecer`: valida hash, expiración y uso único; guarda nuevo hash bcrypt.
- Solo se envían correos a usuarios `activo = 1`; la búsqueda por email es case-insensitive. Correo SMTP con enlace `${FRONTEND_URL}/reset-password?token=...`. SMTP es opcional: si `SMTP_HOST` está vacío, no se envía pero el token se crea (útil en desarrollo). `GET /recuperacion/estado` (solo admin) informa si SMTP está configurado, sin exponer secretos.
- Variables en `.env`: `FRONTEND_URL`, `RESET_TOKEN_EXPIRE_MINUTES`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_USE_TLS`, `SMTP_USE_SSL` (1 para puerto 465, con `SMTP_USE_TLS=0`).

### Auditoría, comprobantes y reportes
- **Auditoría**: `logs_auditoria` (migración `013`) guarda `usuario_id`/`usuario_nombre` (instantánea), `entidad` (paquete/envio/factura/usuario/tasa), `entidad_id`, `entidad_codigo`, `accion` (crear/editar/anular/cambio_estado/pago/eliminar/asignar/liberar), `detalle`, `datos_antes`/`datos_despues` (JSON) y `ip`. `app/auditoria.registrar` se llama **antes del commit** en los routers de paquetes, despachos y facturas; la emisión de factura se registra como `accion='pago'` (monto USD/Bs, método y referencia). **No reemplaza** a `paquete_historial` (que sigue siendo público y alimenta `/rastreo`). `GET /auditoria` y `GET /auditoria/export.csv` exigen `require_role("admin")`; filtros `entidad`, `accion`, `usuario_id`, `desde`, `hasta`, `q` y paginación. Vista `AuditoriaPage` en `/auditoria` (enlace solo admin). `id` es `BIGINT` desde la migración `016`; nadie lo referencia como FK, así que ampliarlo no requirió tocar otras tablas. El listado paginado **excluye** `datos_antes`/`datos_despues` (`LONGTEXT`); se cargan solo en `GET /auditoria/{id}` y en la exportación CSV.
- **Operador creador**: `paquetes.creado_por_id`/`creado_por_nombre` (migración `014`, al final; backfill desde `paquete_historial`). Se rellena al crear paquetes (incluso dentro de un despacho) y habilita `usuario_id` en `GET /paquetes` y `GET /envios`. `GET /usuarios/operadores` devuelve solo `id, nombre_completo, usuario, rol` (sin correos) para los selects de filtro.
- **Filtros y rangos**: `GET /paquetes`, `/envios`, `/facturas` y `/auditoria` aceptan `desde`/`hasta` (fechas `YYYY-MM-DD`, convertidas a `00:00:00`/`23:59:59` por `app/filtros.validar_rango`; orden invertido → 400). `GET /facturas` es nuevo (JWT, admin u operador) con `metodo_pago`, `usuario_id`, `q` y totales del filtro. Los filtros se construyen en helpers compartidos por lista y CSV (`_filtros_paquetes`, `_filtros_envios`, `_filtros_facturas`) para que la exportación respete exactamente lo que se está viendo.
- **Exportación CSV**: `app/exportacion.csv_response` agrega BOM UTF-8, separador `;` y prefija `'` a celdas que empiezan con `= + - @` (anti-fórmulas). Endpoints autenticados: `/paquetes/export.csv`, `/envios/export.csv`, `/facturas/export.csv` y `/auditoria/export.csv` (este último solo admin), declarados **antes** de las rutas con `{id}` para que no las shadoween. Frontend: `utils/descargar.js` usa Axios `responseType:'blob'` (va con `Authorization`, a diferencia de `window.open`). Botón "Exportar CSV" en Paquetes, Despachos, Facturación y Auditoría. Las cuatro exportaciones se construyen con `app/exportacion.csv_stream_response` + `fetchmany(500)` (`lotes(cursor)` en paquetes/despachos; `row_a_factura` en facturas; generador en auditoría), de modo que no se materializan todas las filas de golpe. `GET /facturas` y su CSV usan `FACTURA_SELECT`/`row_a_factura` en una sola consulta (antes había una consulta por factura).
- **Comprobantes**: `EtiquetaPaquete` (código `ENV-...` en Code39 SVG generado por `utils/codigoBarras.js`, sin dependencias) y `GuiaDespacho` (A4 con tabla de paquetes, totales y firmas). `FacturaPreview` muestra la factura bimoneda existente con selector A4/ticket 80 mm en la barra `.no-print`. Estilos en `frontend/src/impresion.css` (importado **después** de `index.css`): `@page ticket { size: 80mm auto }`, `@page etiqueta { size: 100mm 150mm }` y `page: ticket|etiqueta` solo en las clases correspondientes; **no tocar** el `@page`/`@media print` de `index.css`.
- **Ticket 80 mm**: tabla con `table-layout: fixed` y `<colgroup>` de 50 % descripción / 16 % peso / 15 % tipo / 19 % monto (evita que se apilen; la descripción baja a varias líneas). El valor de la tasa (`Bs. 918,7662 / USD`, con `&nbsp;`) va en `.factura-tasa-valor` con `white-space: nowrap` para no partir el prefijo. Impresión en 1 hoja (`@page ticket`), sin barra ni navbar.
- Un solo comprobante abierto a la vez (evita doble overlay). En impresión `#root` sigue oculto por `index.css` y los portales usan `.factura-overlay`.

### UX y resiliencia (frontend)
- Red: `api/client.js` con timeout 30 s (override 90 s en rutas OSRM), `extraerError` prioriza `errores[]` con ruta de campo (422) y mapea 403/429 (`Retry-After`)/502-503-504/timeout/offline. `descargar.js` detecta errores JSON en blob. Los servicios de lista aceptan `{ signal }`; `usePeticionCancelable` aborta al cambiar filtros y `useDebouncedCallback` (350 ms) se usa en búsquedas de Facturación/Auditoría y ciudad de Paquetes.
- Primitivas: `ToastProvider`/`useToast` (portal a `body`, éxito/error/info), `ErrorBoundary` en `main.jsx`, `EstadoTabla` para vacíos dentro de tablas, `Modal` con Escape/foco/restauración/bloqueo de scroll y `ConfirmDialog` con `role="alertdialog"` y foco en Cancelar.
- Vistas: separar `error` de lista (bloquea tabla, con Reintentar) de errores de acción (toast). Carga no destructiva en Dashboard (conserva KPIs previos al Actualizar). Vacíos accionables ("Limpiar filtros" / "Nuevo…"). Botones de exportación con estado. Toasts de éxito en altas/ediciones/bajas.
- Formularios: `EnvioForm` usa claves de error por paquete (`p{índice}.campo`); `PaqueteForm`/`UsuarioForm` tienen `maxLength` y `aria-invalid`. Las confirmaciones de cambio de estado de despacho usan `ConfirmDialog`.
- Responsive: navbar y cabeceras envuelven; `.tabla-scroll` con `overflow-x:auto` en todos los anchos; `.fila-form` apila a ≤600 px; paginación fuera del scroll; `.contenido .rastreo-page` sin `100vh` cuando está autenticado; `index.html` en `lang="es"`. Reglas nuevas en `index.css` antes de `@page`.

### Sistema visual y micro-interacciones (frontend)
- Tokens CSS en `:root` de `frontend/src/index.css`: `--primary`/`--primary-hover`, paleta semántica (`--exito`, `--indigo`, `--ambar`, `--peligro` y sus variantes `*-soft`), radios (`--radio-sm/md/lg/pill`), sombras en capas (`--sombra-1/2/3`) y curvas (`--transicion`, `--transicion-suave`).
- Base `button, .btn`: transición, elevación `translateY(-1px)` en `:hover:not(:disabled)`, `scale(0.98)` en `:active`, sombra sutil y anillo `:focus-visible`. Los selectores de variantes usan `button.boton-secundario`, `button.boton-peligro`, etc. para ganar especificidad al `:hover` genérico.
- `btn-primario` para altas (con `IconoMas`); `boton-nav` para "Cerrar sesión"; navbar con degradado `--nav-desde` → `--nav-hasta` y `NavLink` con clase `activo` (pill + línea inferior).
- Indicador Tasa BCV: acento lateral verde→azul, `.tasa-badge` con `.tasa-punto` pulsante; `prefers-reduced-motion` desactiva animaciones.
- Acciones de tabla: clase base `.boton-accion` + variantes semánticas `btn-mapa` (azul), `btn-factura` (esmeralda), `btn-historial` (índigo), `btn-editar` (ámbar), `btn-eliminar` (rojo), `btn-neutro`, `btn-ruta`, `btn-completar`, `btn-rol`. Icono + etiqueta corta desde `components/Iconos.jsx` (SVG inline, sin dependencias). Los grupos usan `flex-wrap` para no generar scroll horizontal en escritorio; en `@media (min-width: 901px)` se compactan `min-width` de `.acciones-tabla` y el padding de `.boton-accion` (y de `.tabla-envios`) para que 10 columnas / 9 columnas con 6 acciones no desborden hasta ~918 px de viewport útil.
- `.estado-chip` lleva un `.estado-punto` que hereda `currentColor`; las filas de tabla tienen hover limpio.
- **Todas las reglas nuevas en `index.css` van antes de `@page`.** No tocar su `@page`/`@media print` ni sus estilos `.factura-*` (incluido el bloque `@media screen` de la factura). Los ajustes de ticket y de la barra de acciones viven en `impresion.css` (importado después), sin alterar `@page ticket`/`@page etiqueta`. Las animaciones de modal se aplican solo a `.modal-contenido`, nunca a `.factura-preview`.

## 4.5 Escalabilidad aplicada (fases 1–3)

- **Migración `015` (índices)**: 10 índices compuestos nuevos — `paquetes(estado,id)`, `(fecha_creacion,id)`, `(creado_por_id,fecha_creacion)`; `envios(fecha_creacion,id)`; `facturas(metodo_pago,fecha_emision,id)` y `(fecha_emision,id)`; `logs_auditoria(fecha,id)`, `(entidad,fecha,id)`, `(accion,fecha,id)`; `paquete_historial(paquete_id,fecha_cambio,id)`. Verificados con `SHOW INDEX` antes de crearlos y con una segunda ejecución idempotente. No se borraron índices anteriores.
- **Listados sin N+1**: `GET /envios` calcula `cantidad_paquetes`/`peso_total` con un `LEFT JOIN` agregado (`LISTADO_SELECT`); `GET /facturas` usa `FACTURA_SELECT` + `row_a_factura` en una sola consulta; `GET /envios`, `/facturas`, `/paquetes` y `/auditoria` paginan en servidor.
- **Auditoría ligera**: el listado paginado omite `datos_antes`/`datos_despues`; `GET /auditoria/{id}` los carga bajo demanda; la exportación los conserva.
- **Migración `016` (largo plazo)**: `logs_auditoria.id` → `BIGINT`; las 12 columnas `TIMESTAMP` → `DATETIME` (con `DEFAULT`/`ON UPDATE` preservados, salvo `password_reset_tokens.expiracion`, que perdió el `ON UPDATE` incorrecto); `paquetes.eliminado_en` + `idx_paquetes_eliminado`.
- **Borrado lógico**: `DELETE /paquetes/{id}` no borra la fila; oculta el paquete de listados, rastreo, rutas, dashboard, manifiestos y asignaciones. El código sigue siendo UNIQUE y el historial/facturas se conservan. Para liberar un código o purgar físicamente se requiere una operación explícita de BD.
- ⚠️ Tras cualquier cambio de esquema, `response_model` o `.env`, **reiniciar Uvicorn** (incluso con `--reload`): en este entorno el watcher a veces sirve código viejo (se detecta porque `/envios` devuelve un array en lugar de `{total, pagina, por_pagina, items}`).

## 5. Convenciones para futuros cambios

1. **Sincronía backend/frontend**: cualquier cambio de reglas (enums, fórmula de costo, generación de código, validaciones) debe aplicarse en ambos lados. Las tarifas no se duplican: `calcularCostoLocal` consume `GET /configuracion/tarifas`; **`TARIFAS_FALLBACK` en `frontend/src/services/tarifasService.js` debe permanecer idéntico a los valores por defecto declarados en `backend/app/config.py` y `backend/app/costos.py`** (1.0/kg, 0.5 Sobre/Documento, 1.0 Paquete, 2.0 Caja, 0.10/km). Si se cambia un default, actualizar ambos archivos. `ResumenRuta` formatea montos con `formatearUSD` (no con `toFixed` ni `$` literal).
2. **Verificar compilación**: tras cambios en React ejecutar `npm run build` en `frontend/`. Tras cambios en Python, `python -m py_compile` o importar `main` con `PYTHONPATH=libs`.
3. **Consultas parametrizadas**: usar siempre `%s`; nunca concatenar valores del usuario en SQL. Las columnas dinámicas se controlan con whitelist.
4. **Cierre de recursos**: toda operación cierra explícitamente cursor y conexión (`try/finally`).
5. **Errores**: usar `extraerError` en frontend; en backend lanzar `HTTPException` con códigos coherentes y dejar que `app/errors.py` centralice la respuesta.
6. **Datos de prueba**: tras probar contra MySQL (incluidas las pruebas de tarifas, cotización de rutas, despachos y mapas), limpiar registros temporales (paquetes, usuarios y `password_reset_tokens`) y su historial asociado. Estado esperado: solo el usuario `admin`, sin tokens y sin paquetes nuevos de prueba. **No borrar el paquete `ENV-20261119193402-BD4CBC` (id 24) ni su entrada de historial migrada**: es dato de prueba conservado deliberadamente. Las facturas emitidas durante la verificación (`FAC-2026-00001`, `FAC-2026-00006` y `FAC-2026-00007` con Pago Móvil) se conservan; el correlativo de `factura_correlativos` (2026 → 7) no se reinicia para no reutilizar números emitidos. Tampoco reiniciar ni modificar las tablas de configuración/tarifas para "limpiar": los valores vigentes son los del `.env`.
7. **MCP de MySQL**: es de **solo lectura**; para `ALTER TABLE`/`INSERT`/`DELETE` usar `get_connection()` desde Python y verificar el resultado con el MCP.
8. **Dependencias**: no instalar paquetes globalmente; agregarlos a `backend/requirements.txt` e instalar con `--target libs`, o con `npm install` en `frontend/`.
