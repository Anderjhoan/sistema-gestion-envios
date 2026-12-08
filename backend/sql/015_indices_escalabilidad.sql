-- Migración 015: índices de escalabilidad (listados y ordenación).
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
--
-- Idempotente: antes de crear cada índice se verifica information_schema.STATISTICS
-- para no duplicar los que ya existen (verificado con SHOW INDEX: no hay duplicados
-- al momento de escribir esta migración).
--
-- Objetivo: evitar full scans y filesorts en:
--   * GET /paquetes (filtro estado + ORDER BY id; rango de fecha;Dashboard "últimos")
--   * GET /envios (rango de fecha y orden)
--   * GET /facturas (filtro metodo_pago + ORDER BY fecha_emision, id)
--   * GET /auditoria (ORDER BY fecha, id; filtros entidad/accion + fecha)
--   * GET /paquetes/{id}/historial y /rastreo (desempate id DESC)
--
-- NO modifica tipos de datos, ni agrega columnas, ni desplaza índices posicionales
-- usados por facturación (todos los índices van al final de la definición).

-- ---------------------------------------------------------------------------
-- paquetes
-- ---------------------------------------------------------------------------
SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
                 AND INDEX_NAME = 'idx_paquetes_estado_id');
SET @sql = IF(@indice = 0,
    'ALTER TABLE paquetes ADD INDEX idx_paquetes_estado_id (estado, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
                 AND INDEX_NAME = 'idx_paquetes_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE paquetes ADD INDEX idx_paquetes_fecha (fecha_creacion, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
                 AND INDEX_NAME = 'idx_paquetes_operador_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE paquetes ADD INDEX idx_paquetes_operador_fecha (creado_por_id, fecha_creacion)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- envios
-- ---------------------------------------------------------------------------
SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'envios'
                 AND INDEX_NAME = 'idx_envios_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE envios ADD INDEX idx_envios_fecha (fecha_creacion, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- facturas
-- ---------------------------------------------------------------------------
SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'facturas'
                 AND INDEX_NAME = 'idx_facturas_metodo_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE facturas ADD INDEX idx_facturas_metodo_fecha (metodo_pago, fecha_emision, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'facturas'
                 AND INDEX_NAME = 'idx_facturas_fecha_id');
SET @sql = IF(@indice = 0,
    'ALTER TABLE facturas ADD INDEX idx_facturas_fecha_id (fecha_emision, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- logs_auditoria
-- ---------------------------------------------------------------------------
SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'logs_auditoria'
                 AND INDEX_NAME = 'idx_auditoria_fecha_id');
SET @sql = IF(@indice = 0,
    'ALTER TABLE logs_auditoria ADD INDEX idx_auditoria_fecha_id (fecha, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'logs_auditoria'
                 AND INDEX_NAME = 'idx_auditoria_entidad_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE logs_auditoria ADD INDEX idx_auditoria_entidad_fecha (entidad, fecha, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'logs_auditoria'
                 AND INDEX_NAME = 'idx_auditoria_accion_fecha');
SET @sql = IF(@indice = 0,
    'ALTER TABLE logs_auditoria ADD INDEX idx_auditoria_accion_fecha (accion, fecha, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- paquete_historial (desempate del ORDER BY fecha_cambio DESC, id DESC)
-- ---------------------------------------------------------------------------
SET @indice = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquete_historial'
                 AND INDEX_NAME = 'idx_historial_paquete_fecha_id');
SET @sql = IF(@indice = 0,
    'ALTER TABLE paquete_historial ADD INDEX idx_historial_paquete_fecha_id (paquete_id, fecha_cambio, id)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
