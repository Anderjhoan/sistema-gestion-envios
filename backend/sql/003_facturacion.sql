-- Migración 003: facturación bimoneda (USD/VES) y tasa de cambio BCV.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado (mysql-connector 26.x no soporta execute(..., multi=True)).
-- Idempotente: se puede volver a ejecutar sin duplicar datos ni estructuras.

CREATE TABLE IF NOT EXISTS tasas_cambio (
  id                  INT NOT NULL AUTO_INCREMENT,
  tasa_bs_por_usd     DECIMAL(18,4) NOT NULL,
  fuente              VARCHAR(20) NOT NULL,
  usuario_id          INT NULL,
  usuario_nombre      VARCHAR(100) NULL,
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tasas_fecha (fecha_actualizacion),
  CONSTRAINT chk_tasas_valor CHECK (tasa_bs_por_usd > 0),
  CONSTRAINT chk_tasas_fuente CHECK (fuente IN ('manual', 'api')),
  CONSTRAINT fk_tasas_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS factura_correlativos (
  anio          SMALLINT NOT NULL,
  ultimo        INT NOT NULL DEFAULT 0,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (anio)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS facturas (
  id                INT NOT NULL AUTO_INCREMENT,
  correlativo       VARCHAR(20) NOT NULL,
  paquete_id        INT NULL,
  envio_id          INT NULL,
  paquete_codigo    VARCHAR(50) NOT NULL,
  remitente         VARCHAR(100) NOT NULL,
  destinatario      VARCHAR(100) NOT NULL,
  direccion         TEXT NOT NULL,
  destino_ciudad    VARCHAR(100) NOT NULL,
  peso              DECIMAL(5,2) NOT NULL,
  tipo              VARCHAR(50) NOT NULL,
  subtotal_usd      DECIMAL(12,2) NOT NULL,
  porcentaje_iva    DECIMAL(5,2) NOT NULL,
  iva_usd           DECIMAL(12,2) NOT NULL,
  total_usd         DECIMAL(12,2) NOT NULL,
  tasa_bcv          DECIMAL(18,4) NOT NULL,
  total_ves         DECIMAL(18,2) NOT NULL,
  metodo_pago       VARCHAR(30) NOT NULL,
  usuario_id        INT NULL,
  usuario_nombre    VARCHAR(100) NULL,
  fecha_emision     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_facturas_correlativo (correlativo),
  UNIQUE KEY uk_facturas_paquete (paquete_id),
  KEY idx_facturas_fecha (fecha_emision),
  KEY idx_facturas_envio (envio_id),
  CONSTRAINT chk_facturas_iva CHECK (porcentaje_iva IN (0, 16)),
  CONSTRAINT chk_facturas_metodo CHECK (metodo_pago IN ('Efectivo USD', 'Pago Móvil', 'Transferencia Bs.', 'Zelle', 'Cashea')),
  CONSTRAINT fk_facturas_paquete
    FOREIGN KEY (paquete_id) REFERENCES paquetes (id) ON DELETE SET NULL,
  CONSTRAINT fk_facturas_envio
    FOREIGN KEY (envio_id) REFERENCES envios (id) ON DELETE SET NULL,
  CONSTRAINT fk_facturas_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
