-- Migración 008: referencia de pago obligatoria para métodos no-efectivo.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar columnas ni datos.

-- NULL por defecto para no invalidar las facturas ya emitidas (algunas usan
-- métodos no-efectivo; la obligatoriedad se exige solo al emitir, en facturas.py).
-- Sin CHECK en MySQL por el mismo motivo.
SET @existe_referencia = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'facturas'
    AND COLUMN_NAME = 'referencia_pago'
);
SET @sql_add_referencia = IF(
  @existe_referencia = 0,
  'ALTER TABLE facturas ADD COLUMN referencia_pago VARCHAR(50) NULL AFTER metodo_pago',
  'DO 1'
);
PREPARE stmt_add_referencia FROM @sql_add_referencia;
EXECUTE stmt_add_referencia;
DEALLOCATE PREPARE stmt_add_referencia;
