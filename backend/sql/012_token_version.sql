-- Migración 012: control de versiones de token JWT en usuarios.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar la columna.
--
-- La columna se agrega AL FINAL para no desplazar los índices posicionales
-- usados por routers/usuarios.py y app/facturas.py. No se incluye en UsuarioOut.

SET @existe_token_version = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'token_version'
);
SET @sql_token_version = IF(
  @existe_token_version = 0,
  'ALTER TABLE usuarios ADD COLUMN token_version INT NOT NULL DEFAULT 0',
  'DO 1'
);
PREPARE stmt_token_version FROM @sql_token_version;
EXECUTE stmt_token_version;
DEALLOCATE PREPARE stmt_token_version;
