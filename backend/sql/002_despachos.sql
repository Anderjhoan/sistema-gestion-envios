-- Migración 002: despachos consolidados (envios) y relación con paquetes.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar datos ni estructuras.

CREATE TABLE IF NOT EXISTS envios (
  id              INT NOT NULL AUTO_INCREMENT,
  codigo          VARCHAR(50) NOT NULL,
  descripcion     VARCHAR(255) NULL,
  notas           VARCHAR(500) NULL,
  estado          VARCHAR(50) NOT NULL DEFAULT 'Programado',
  distancia_km    DECIMAL(10,2) NULL,
  costo_operativo DECIMAL(10,2) NULL,
  usuario_id      INT NULL,
  fecha_creacion  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_envios_codigo (codigo),
  KEY idx_envios_estado (estado),
  CONSTRAINT fk_envios_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Columna opcional en paquetes. Se agrega solo si no existe (MariaDB 10.4).
SET @existe_envio_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND COLUMN_NAME = 'envio_id'
);
SET @sql_add_envio_id = IF(
  @existe_envio_id = 0,
  'ALTER TABLE paquetes ADD COLUMN envio_id INT NULL AFTER fecha_creacion',
  'DO 1'
);
PREPARE stmt_add_envio_id FROM @sql_add_envio_id;
EXECUTE stmt_add_envio_id;
DEALLOCATE PREPARE stmt_add_envio_id;

-- Llave foránea, agregada solo si no existe.
SET @existe_fk = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND CONSTRAINT_NAME = 'fk_paquetes_envio'
);
SET @sql_add_fk = IF(
  @existe_fk = 0,
  'ALTER TABLE paquetes ADD CONSTRAINT fk_paquetes_envio FOREIGN KEY (envio_id) REFERENCES envios (id) ON DELETE SET NULL',
  'DO 1'
);
PREPARE stmt_add_fk FROM @sql_add_fk;
EXECUTE stmt_add_fk;
DEALLOCATE PREPARE stmt_add_fk;

-- Índice para listar rápidamente los paquetes de un despacho.
SET @existe_idx = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'paquetes'
    AND INDEX_NAME = 'idx_paquetes_envio'
);
SET @sql_add_idx = IF(
  @existe_idx = 0,
  'ALTER TABLE paquetes ADD KEY idx_paquetes_envio (envio_id)',
  'DO 1'
);
PREPARE stmt_add_idx FROM @sql_add_idx;
EXECUTE stmt_add_idx;
DEALLOCATE PREPARE stmt_add_idx;
