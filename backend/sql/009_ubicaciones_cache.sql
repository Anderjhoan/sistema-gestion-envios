-- Migración 009: caché de ubicaciones geocodificadas para rutas y cotizador.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar la tabla ni los índices.

CREATE TABLE IF NOT EXISTS ubicaciones_cache (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  clave_hash CHAR(64) NOT NULL,
  consulta VARCHAR(255) NOT NULL,
  tipo_precision VARCHAR(20) NOT NULL DEFAULT 'direccion',
  latitud DECIMAL(10,7) NOT NULL,
  longitud DECIMAL(10,7) NOT NULL,
  nombre_mostrado VARCHAR(255) NULL,
  fuente VARCHAR(20) NOT NULL DEFAULT 'nominatim',
  pais VARCHAR(2) NOT NULL DEFAULT 've',
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ubicaciones_clave (clave_hash),
  KEY idx_ubicaciones_ciudad (consulta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
