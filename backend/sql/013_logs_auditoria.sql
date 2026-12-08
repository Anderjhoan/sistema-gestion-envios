-- Migración 013: tabla genérica de auditoría (logs_auditoria).
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: CREATE TABLE IF NOT EXISTS + verificación de índices.
--
-- Complementa a paquete_historial: esa tabla sigue siendo el historial público
-- de estados (usado por /rastreo); esta tabla es el registro interno de TODAS
-- las operaciones y solo la consultan los administradores.

CREATE TABLE IF NOT EXISTS logs_auditoria (
  id              INT NOT NULL AUTO_INCREMENT,
  fecha           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usuario_id      INT NULL,
  usuario_nombre  VARCHAR(100) NULL,
  entidad         VARCHAR(20) NOT NULL,
  entidad_id      INT NULL,
  entidad_codigo  VARCHAR(50) NULL,
  accion          VARCHAR(30) NOT NULL,
  detalle         VARCHAR(500) NULL,
  datos_antes     LONGTEXT NULL,
  datos_despues   LONGTEXT NULL,
  ip              VARCHAR(45) NULL,
  PRIMARY KEY (id),
  KEY idx_auditoria_entidad (entidad, entidad_id),
  KEY idx_auditoria_fecha (fecha),
  KEY idx_auditoria_usuario (usuario_id),
  KEY idx_auditoria_accion (accion),
  CONSTRAINT fk_auditoria_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
