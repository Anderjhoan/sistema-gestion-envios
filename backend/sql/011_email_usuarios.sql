-- Migración 011: correo electrónico obligatorio y único en usuarios.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar la restricción.

-- 1. Normalizar mayúsculas/espacios y limpiar correos ficticios heredados.
--    Los usuarios con correo ficticio quedan en NULL para que el administrador
--    les asigne un correo real desde la pantalla de usuarios.
UPDATE usuarios
SET email = LOWER(TRIM(email))
WHERE email IS NOT NULL AND email <> '';

UPDATE usuarios
SET email = NULL
WHERE email LIKE '%@sistemaenvios.local';

-- 2. Restricción única (case-insensitive por la colación utf8mb4_general_ci).
--    MySQL permite varios NULL, así que usuarios sin correo siguen siendo válidos
--    a nivel de BD; el backend y el frontend exigen correo al crear/editar.
SET @existe_email_unico = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND INDEX_NAME = 'uq_usuarios_email'
);
SET @sql_email_unico = IF(
  @existe_email_unico = 0,
  'ALTER TABLE usuarios ADD UNIQUE KEY uq_usuarios_email (email)',
  'DO 1'
);
PREPARE stmt_email_unico FROM @sql_email_unico;
EXECUTE stmt_email_unico;
DEALLOCATE PREPARE stmt_email_unico;
