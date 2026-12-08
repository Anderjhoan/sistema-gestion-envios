-- Migración 014: auditoría de creación de paquetes para filtros por operador.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: verifica COLUMNS antes de ALTER TABLE.
--
-- IMPORTANTE: las columnas se agregan AL FINAL de paquetes para no desplazar
-- los índices posicionales usados por app/facturas.py (paquete[9] = costo,
-- paquete[11] = envio_id) y routers/facturas.py (fila[8] = estado).

SET @existe_creado_por_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'creado_por_id'
);
SET @sql_creado_por_id = IF(
  @existe_creado_por_id = 0,
  'ALTER TABLE paquetes ADD COLUMN creado_por_id INT NULL',
  'DO 1'
);
PREPARE stmt_creado_por_id FROM @sql_creado_por_id;
EXECUTE stmt_creado_por_id;
DEALLOCATE PREPARE stmt_creado_por_id;

SET @existe_creado_por_nombre = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'creado_por_nombre'
);
SET @sql_creado_por_nombre = IF(
  @existe_creado_por_nombre = 0,
  'ALTER TABLE paquetes ADD COLUMN creado_por_nombre VARCHAR(100) NULL',
  'DO 1'
);
PREPARE stmt_creado_por_nombre FROM @sql_creado_por_nombre;
EXECUTE stmt_creado_por_nombre;
DEALLOCATE PREPARE stmt_creado_por_nombre;

-- Backfill idempotente desde la primera entrada del historial de cada paquete.
UPDATE paquetes p
INNER JOIN (
  SELECT paquete_id, MIN(id) AS primera_id FROM paquete_historial GROUP BY paquete_id
) h ON h.paquete_id = p.id
INNER JOIN paquete_historial ph ON ph.id = h.primera_id
SET p.creado_por_id = ph.usuario_id,
    p.creado_por_nombre = ph.usuario_nombre
WHERE p.creado_por_id IS NULL AND ph.usuario_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_paquetes_creado_por ON paquetes (creado_por_id);
