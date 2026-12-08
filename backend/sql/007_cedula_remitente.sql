-- Migración 007: cédula del remitente en paquetes y su snapshot en facturas.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar columnas ni datos.

-- La cédula pertenece al paquete (origen). El envío agrupa remitentes distintos,
-- por eso NO se agrega nada a la tabla envios.
SET @existe_paquete_cedula = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'remitente_cedula'
);
SET @sql_add_paquete_cedula = IF(
  @existe_paquete_cedula = 0,
  'ALTER TABLE paquetes ADD COLUMN remitente_cedula VARCHAR(20) NULL AFTER remitente',
  'DO 1'
);
PREPARE stmt_add_paquete_cedula FROM @sql_add_paquete_cedula;
EXECUTE stmt_add_paquete_cedula;
DEALLOCATE PREPARE stmt_add_paquete_cedula;

-- Instantánea en la factura: no cambia si el paquete se edita o se elimina
-- (paquete_id tiene ON DELETE SET NULL). NULL para no invalidar facturas ya emitidas.
SET @existe_factura_cedula = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'facturas'
    AND COLUMN_NAME = 'remitente_cedula'
);
SET @sql_add_factura_cedula = IF(
  @existe_factura_cedula = 0,
  'ALTER TABLE facturas ADD COLUMN remitente_cedula VARCHAR(20) NULL AFTER remitente',
  'DO 1'
);
PREPARE stmt_add_factura_cedula FROM @sql_add_factura_cedula;
EXECUTE stmt_add_factura_cedula;
DEALLOCATE PREPARE stmt_add_factura_cedula;
