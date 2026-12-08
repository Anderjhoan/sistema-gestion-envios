-- Migración 001: historial de estados por paquete.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).

CREATE TABLE IF NOT EXISTS paquete_historial (
  id              INT NOT NULL AUTO_INCREMENT,
  paquete_id      INT NOT NULL,
  estado_anterior VARCHAR(50) NULL,
  estado_nuevo    VARCHAR(50) NOT NULL,
  nota            VARCHAR(500) NULL,
  usuario_id      INT NULL,
  usuario_nombre  VARCHAR(100) NULL,
  fecha_cambio    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_historial_paquete_fecha (paquete_id, fecha_cambio),
  KEY idx_historial_fecha (fecha_cambio),
  CONSTRAINT fk_historial_paquete
    FOREIGN KEY (paquete_id) REFERENCES paquetes (id) ON DELETE CASCADE,
  CONSTRAINT fk_historial_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Backfill idempotente para paquetes ya existentes.
INSERT INTO paquete_historial
  (paquete_id, estado_anterior, estado_nuevo, nota, usuario_id, usuario_nombre, fecha_cambio)
SELECT p.id, NULL, p.estado, 'Registro migrado', NULL, NULL, p.fecha_creacion
FROM paquetes p
WHERE NOT EXISTS (
  SELECT 1 FROM paquete_historial h WHERE h.paquete_id = p.id
);
