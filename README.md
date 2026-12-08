# Sistema de Envios

Proyecto de gestión de envíos con una API REST en **FastAPI + MySQL** y un
frontend en **React + Vite**.

## Estructura

```
sistema_envios/
├── backend/   # API REST (FastAPI, mysql-connector-python, JWT con bcrypt)
└── frontend/  # SPA (React + Vite + axios)
```

## Backend

```powershell
cd C:\xampp\htdocs\sistema_envios\backend
$env:PYTHONPATH = "libs"
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Requiere MySQL/XAMPP con la base de datos `sistema_envios`. Copiar
`backend\.env.example` a `backend\.env` y ajustar los valores. Las migraciones
`backend/sql/001` a `016` crean el historial, los despachos, la facturación, la
cédula del remitente y la referencia de pago, la caché de coordenadas (`009`), los
puntos exactos de origen y destino (`010`), el índice único `uq_usuarios_email`
en `usuarios.email` (`011`), `token_version` para invalidar JWT (`012`),
`logs_auditoria` (`013`), `paquetes.creado_por_*` (`014`), los índices de
escalabilidad (`015`) y los cambios de largo plazo (`016`). Cada migración se
ejecuta con `get_connection()` y una sentencia por vez; son idempotentes.
Para la tasa BCV están disponibles `BCV_API_URL`, `BCV_API_TIMEOUT` y
`BCV_SYNC_INTERVAL_MINUTES` (refresco automático; `0` lo desactiva).
Para la recuperación por correo, configurar `FRONTEND_URL` y SMTP
(`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`,
`SMTP_USE_TLS`, `SMTP_USE_SSL`); con `SMTP_HOST` vacío el token se crea pero no
se envía nada. `GET /recuperacion/estado` (solo admin) muestra la configuración
sin secretos.

### Tarifas y rutas (en `backend\.env` y `backend\.env.example`)

| Variable | Valor | Uso |
| --- | --- | --- |
| `COSTO_TARIFA_POR_KG` | `1.0` | USD por kilogramo en la fórmula base |
| `COSTO_RECARGO_SOBRE` | `0.5` | Recargo de Sobre y Documento |
| `COSTO_RECARGO_PAQUETE` | `1.0` | Recargo de Paquete |
| `COSTO_RECARGO_CAJA` | `2.0` | Recargo de Caja |
| `RUTAS_TARIFA_POR_KM` | `0.10` | USD por km de la tarifa sugerida |

Estos valores se leen en `backend/app/config.py` al importar la aplicación y se
publican en `GET /configuracion/tarifas` (endpoint público). El frontend los
consume mediante `tarifasService`/`useTarifas` y `calcularCostoLocal`, con un
fallback que debe permanecer igual a los defaults del backend. **Tras modificar
`.env` es obligatorio reiniciar Uvicorn**, aunque se use `--reload`.
Documentación detallada en [`backend/README.md`](backend/README.md) y en
[`AGENTS.md`](AGENTS.md).

## Frontend

```powershell
cd C:\xampp\htdocs\sistema_envios\frontend
npm install
npm run dev
```

Copiar `frontend\.env.example` a `frontend\.env` (por defecto
`VITE_API_URL=http://127.0.0.1:8000`). Se ejecuta en `http://localhost:5173`.
El comprobante usa `VITE_EMPRESA_NOMBRE`, `VITE_EMPRESA_RIF`,
`VITE_EMPRESA_DIRECCION` y `VITE_EMPRESA_TELEFONO` (valores genéricos por defecto).

## Funcionalidades

- Gestión de paquetes con códigos únicos, costo automático, filtros y paginación.
- Cédula opcional del remitente (validada en backend y frontend), que se congela en
  la factura y se imprime debajo del nombre del remitente.
- Autenticación JWT con roles `admin` / `operador` (el admin gestiona usuarios,
  tarifas y borrados) y recuperación de contraseña por correo con token de un
  solo uso que caduca en 15 minutos.
- Usuarios con correo obligatorio y único (normalizado a minúsculas; se rechazan
  dominios ficticios y formatos inválidos). El login es por usuario, no por correo.
- Dashboard operativo en `/dashboard` (vista inicial): KPIs de paquetes,
  despachos y facturación del día, distribución de estados, métodos de pago y
  últimos paquetes; `GET /dashboard/resumen` es de solo lectura.
- Historial de cambios de estado por paquete, con nota opcional visible en el rastreo.
- Rastreo público en `/rastreo` (también enlazado desde el Login) consultando por
  código `ENV-...`, con destinatario enmascarado y línea de tiempo de movimientos.
- Despachos consolidados que agrupan paquetes de distintos remitentes en una ruta:
  - El alta solo admite paquetes **Pendientes y sin lote asignado** (filtro aplicado
    en el servidor), además de paquetes nuevos creados dentro del mismo despacho.
  - La edición permite modificar paquetes en lotes activos y solo metadatos en los
    completados; la transición de estados es `Programado → En ruta → Completado`.
  - La eliminación está restringida a `admin` y bloqueada en lotes completados o con
    facturas emitidas; los paquetes se liberan a `Pendiente` sin borrarse.
  - La tabla de despachos es responsiva, no requiere scroll horizontal en escritorio y usa paginación en servidor con los mismos controles que Paquetes.
- Geolocalización, mapas y rutas sin API key (Leaflet + OpenStreetMap):
  - Selección visual de origen y destino en el formulario de paquetes mediante mapa
    interactivo y autocompletado, con puntos arrastrables y geocodificación inversa.
  - Cálculo automático de distancia en km y tiempo estimado con OSRM; la tarifa
    sugerida es `costo base + km × RUTAS_TARIFA_POR_KM` y se aplica solo si el usuario
    la acepta en el campo editable de costo.
  - Visualización de la ruta de un paquete y del recorrido ordenado de un despacho
    (acciones "Mapa" y "Ver ruta en mapa"), con avisos de destinos no ubicados.
- Tarifas parametrizables: `COSTO_*` y `RUTAS_TARIFA_POR_KM` en `.env`, centralizados
  en `backend/app/config.py` y expuestos en `GET /configuracion/tarifas`; el frontend
  elimina las constantes duplicadas y unifica el formateo de montos con `formatearUSD`.
- Facturación bimoneda por paquete: tasa BCV con sincronización automática y manual,
  correlativo `FAC-YYYY-00001`, montos en USD y Bolívares con la tasa congelada al
  emitir, selección de moneda y método de pago, e IVA 0% / 16%. La referencia de pago
  es obligatoria salvo en métodos de efectivo y se imprime en el comprobante.
- Comprobante imprimible en una sola hoja A4 con `@media print` (sin librerías PDF).

## Gestión de paquetes estabilizada

`GET /paquetes` es la fuente única del listado: acepta `pagina`/`por_pagina`,
filtros de estado, tipo, ciudad, operador, rango de fechas y `sin_despacho=true`
(usado por el modal de despachos para traer solo paquetes `Pendiente` sin lote,
filtrando en el servidor). La respuesta `{total, pagina, por_pagina, items}`
alimenta la tabla, la paginación y la exportación CSV con los mismos filtros.
Los códigos se generan en el backend (`ENV-AAAAMMDDHHMMSS-XXXXXX`) y el frontend
los previsualiza con opción de regenerar.

## UX y resiliencia del frontend

- **Red centralizada** (`src/api/client.js`): token Bearer, timeout de 30 s y
  errores homogéneos: un 422 muestra la ruta del campo,
  un 403 avisa de permisos, un 429 incluye el `Retry-After`, un 503/timeout/offline
  da un mensaje accionable. Ante un 401 se limpia la sesión, se guarda la ruta
  actual y se envía a `/login?sesion=expirada`; al iniciar sesión se vuelve a esa
  ruta. Las descargas CSV van por Axios (`blob`) y convierten errores JSON en texto.
- **Carga y errores**: el error de lista (con botón "Reintentar") está separado
  del error de una acción (toast), de modo que una exportación o un cambio de rol
  fallidos no ocultan la tabla. La carga es no destructiva: al Actualizar el
  Dashboard se conservan los KPIs anteriores. Los estados vacíos son accionables
  ("Limpiar filtros" o "Nuevo paquete/despacho/usuario").
- **Primitivas compartidas**: `Toast`/`useToast`, `ErrorBoundary`,
  `EstadoTabla` y `Modal`/`ConfirmDialog` con cierre por Escape, foco inicial y
  `role="alertdialog"` en confirmaciones.
- **Formularios**: `EnvioForm` muestra cada error junto a su paquete (claves por
  índice) y valida distancia/costo; `PaqueteForm` y `UsuarioForm` tienen límites
  de longitud y marcan campos inválidos. Los cambios de estado de un despacho
  piden confirmación porque afectan a sus paquetes.
- **Responsive**: navbar y cabeceras envuelven, las tablas tienen scroll
  horizontal propio, los formularios apilan sus filas en móvil, la paginación
  queda fuera del scroll y `/rastreo` hace una sola petición por búsqueda con
  cancelación y layout adaptado dentro o fuera de la app.

## Escalabilidad y mantenimiento

- **Índices (migración `015`)**: 10 índices compuestos en `paquetes`, `envios`,
  `facturas`, `logs_auditoria` y `paquete_historial` para evitar escaneos completos
  y `filesort` en filtros por estado/fecha/método de pago y en las ordenaciones
  de los listados. Idempotente; verificado con `SHOW INDEX`.
- **Consultas**: `GET /envios` calcula `cantidad_paquetes` y `peso_total` con un
  solo `LEFT JOIN` agregado y devuelve `{total, pagina, por_pagina, items}`;
  `GET /facturas` carga sus campos en una sola consulta (sin una consulta por
  fila). `/paquetes`, `/envios`, `/facturas` y `/auditoria` paginan en servidor.
- **CSV por lotes**: las cuatro exportaciones consumen el cursor con
  `fetchmany(500)` en lugar de materializar todas las filas en memoria.
- **Auditoría ligera**: el listado no descarga los JSON `datos_antes` /
  `datos_despues`; están disponibles en `GET /auditoria/{id}` y en el CSV.
- **Largo plazo (migración `016`)**: `logs_auditoria.id` es `BIGINT`, todas las
  fechas de negocio son `DATETIME` (sin el límite de 2038 ni conversiones por
  zona horaria) y `paquetes` usa borrado lógico (`eliminado_en`).
- **Precaución al eliminar paquetes**: el borrado es lógico, por lo que la fila,
  su historial y sus facturas se conservan; el código `ENV-...` sigue ocupado
  porque la columna es UNIQUE. Los registros eliminados no aparecen en listados,
  rastreo, mapas ni dashboard. Purar físicamente o reutilizar un código requiere
  una operación explícita en MySQL.

Tras cambiar esquemas, `.env` o `response_model`, **reiniciar Uvicorn** aunque se
use `--reload`: en este entorno el watcher a veces continúa sirviendo la versión
anterior (por ejemplo, `/envios` devolviendo un array en vez del objeto paginado).

## Comprobantes e impresión

- **Factura A4 / ticket 80 mm**: `FacturaPreview` ofrece una barra de acciones
  en pantalla —**Volver**, **Imprimir**, **Ver A4 / Ver ticket 80 mm** y
  **Cerrar**— que se oculta al imprimir (`.no-print`); también se cierra con
  **Escape**. El ticket usa columnas fijas (descripción 50 %, peso 16 %, tipo
  15 % y monto 19 %) y mantiene `Bs. 918,7662 / USD` en una sola línea. Ambos
  caben en una hoja (`@page A4` y `@page ticket { size: 80mm auto }`), sin barra
  ni navbar en la vista previa.
- **Etiquetas y guías**: `EtiquetaPaquete` genera un código Code39 en SVG sin
  dependencias (`utils/codigoBarras.js`) e imprime en `100mm × 150mm`;
  `GuiaDespacho` presenta la tabla de paquetes, totales y firmas en A4.
  Los estilos viven en `src/impresion.css` (importado después de `index.css`).

Para verificar: `cd frontend && npm run build`. Detalles de convenciones y
reglas en [`AGENTS.md`](AGENTS.md) y [`backend/README.md`](backend/README.md).
