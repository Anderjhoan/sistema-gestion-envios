-- Migración 016: escalabilidad a largo plazo (Fase 3).
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: cada cambio se protege con information_schema.COLUMNS.
--
-- Inspección previa (information_schema, MariaDB 10.4.27):
--   * logs_auditoria.id = int(11) auto_increment; nadie referencia logs_auditoria.id
--     (solo tiene FK saliente a usuarios), así que ampliarlo es seguro.
--   * 12 columnas TIMESTAMP en 9 tablas, todas con DEFAULT CURRENT_TIMESTAMP;
--     todas son fechas de negocio/registro → se convierten a DATETIME para
--     evitar el límite de 2038 y la conversión de zona horaria de sesión.
--   * password_reset_tokens.expiracion tenía ON UPDATE CURRENT_TIMESTAMP (bug:
--     la fecha de expiración se actualizaba al modificar el token). Al convertir
--     a DATETIME se conserva el DEFAULT pero NO el ON UPDATE.
--   * factura_correlativos.actualizado_en y ubicaciones_cache.fecha_actualizacion
--     sí conservan ON UPDATE CURRENT_TIMESTAMP (son auditorías de actualización).
--
-- NO desplaza índices posicionales: eliminado_en se agrega AL FINAL de paquetes.
-- Los índices de la migración 015 se conservan (MySQL los recrea al MODIFY).

-- ---------------------------------------------------------------------------
-- 1) logs_auditoria.id → BIGINT (autoincrement preservado)
-- ---------------------------------------------------------------------------
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'logs_auditoria'
               AND COLUMN_NAME = 'id');
SET @sql = IF(@tipo LIKE 'bigint%',
    'SELECT 1',
    'ALTER TABLE logs_auditoria MODIFY id BIGINT NOT NULL AUTO_INCREMENT');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 2) TIMESTAMP → DATETIME (fechas de negocio / registro)
--    Se usa el tipo actual para preservar DEFAULT y ON UPDATE.
-- ---------------------------------------------------------------------------

-- paquetes.fecha_creacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
               AND COLUMN_NAME = 'fecha_creacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE paquetes MODIFY fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- envios.fecha_creacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'envios'
               AND COLUMN_NAME = 'fecha_creacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE envios MODIFY fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- facturas.fecha_emision
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'facturas'
               AND COLUMN_NAME = 'fecha_emision');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE facturas MODIFY fecha_emision DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- factura_correlativos.actualizado_en (conserva ON UPDATE)
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'factura_correlativos'
               AND COLUMN_NAME = 'actualizado_en');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE factura_correlativos MODIFY actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- logs_auditoria.fecha
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'logs_auditoria'
               AND COLUMN_NAME = 'fecha');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE logs_auditoria MODIFY fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- paquete_historial.fecha_cambio
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquete_historial'
               AND COLUMN_NAME = 'fecha_cambio');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE paquete_historial MODIFY fecha_cambio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- password_reset_tokens.expiracion: DATETIME y SIN ON UPDATE (corrige el bug)
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'password_reset_tokens'
               AND COLUMN_NAME = 'expiracion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE password_reset_tokens MODIFY expiracion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- password_reset_tokens.fecha_creacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'password_reset_tokens'
               AND COLUMN_NAME = 'fecha_creacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE password_reset_tokens MODIFY fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- tasas_cambio.fecha_actualizacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasas_cambio'
               AND COLUMN_NAME = 'fecha_actualizacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE tasas_cambio MODIFY fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ubicaciones_cache.fecha_creacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ubicaciones_cache'
               AND COLUMN_NAME = 'fecha_creacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE ubicaciones_cache MODIFY fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ubicaciones_cache.fecha_actualizacion (conserva ON UPDATE)
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ubicaciones_cache'
               AND COLUMN_NAME = 'fecha_actualizacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE ubicaciones_cache MODIFY fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- usuarios.fecha_creacion
SET @tipo = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'
               AND COLUMN_NAME = 'fecha_creacion');
SET @sql = IF(@tipo = 'timestamp',
    'ALTER TABLE usuarios MODIFY fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- 3) Borrado lógico en paquetes (columna AL FINAL + índice)
-- ---------------------------------------------------------------------------
SET @existe = (SELECT COUNT(*) FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
                 AND COLUMN_NAME = 'eliminado_en');
SET @sql = IF(@existe = 0,
    'ALTER TABLE paquetes ADD COLUMN eliminado_en DATETIME NULL AFTER creado_por_nombre',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
                 AND INDEX_NAME = 'idx_paquetes_eliminado');
SET @sql = IF(@indice = 0,
    'ALTER TABLE paquetes ADD INDEX idx_paquetes_eliminado (eliminado_en)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
