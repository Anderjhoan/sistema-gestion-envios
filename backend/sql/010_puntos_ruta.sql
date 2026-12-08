-- Migración 010: puntos exactos de origen y destino elegidos en el mapa.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar columnas.
-- Las columnas se agregan AL FINAL para no desplazar los índices posicionales
-- que usan app/facturas.py y routers/facturas.py.
-- Los registros antiguos quedan en NULL y siguen usando la sede por defecto
-- y la geocodificación por dirección.

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'origen_texto'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE paquetes ADD COLUMN origen_texto VARCHAR(255) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'origen_lat'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE paquetes ADD COLUMN origen_lat DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'origen_lon'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE paquetes ADD COLUMN origen_lon DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'destino_lat'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE paquetes ADD COLUMN destino_lat DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'destino_lon'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE paquetes ADD COLUMN destino_lon DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'envios'
    AND COLUMN_NAME = 'origen_texto'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE envios ADD COLUMN origen_texto VARCHAR(255) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'envios'
    AND COLUMN_NAME = 'origen_lat'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE envios ADD COLUMN origen_lat DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'envios'
    AND COLUMN_NAME = 'origen_lon'
);
SET @sql = IF(
  @existe = 0,
  'ALTER TABLE envios ADD COLUMN origen_lon DECIMAL(10,7) NULL',
  'DO 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
