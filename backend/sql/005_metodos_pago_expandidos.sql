-- Migración 005: ampliación de métodos de pago por moneda.
-- Ejecutar una sola vez con get_connection() desde backend/, enviando cada
-- sentencia por separado. Idempotente.

SET @existe_check = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'facturas'
    AND CONSTRAINT_NAME = 'chk_facturas_metodo'
);
SET @sql_drop = IF(@existe_check = 0, 'DO 1', 'ALTER TABLE facturas DROP CONSTRAINT chk_facturas_metodo');
PREPARE stmt_drop FROM @sql_drop;
EXECUTE stmt_drop;
DEALLOCATE PREPARE stmt_drop;

ALTER TABLE facturas ADD CONSTRAINT chk_facturas_metodo
  CHECK (metodo_pago IN (
    'Efectivo USD', 'Transferencia USD', 'Efectivo', 'Transferencia',
    'Efectivo Bs.', 'Pago Móvil', 'Transferencia bancaria'
  ));
