-- Migración 004: métodos de pago por moneda (USD y VES).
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

UPDATE facturas SET metodo_pago = 'Transferencia USD' WHERE metodo_pago NOT IN ('Efectivo USD', 'Transferencia USD', 'Efectivo Bs.', 'Pago Móvil', 'Transferencia Bs.');

ALTER TABLE facturas ADD CONSTRAINT chk_facturas_metodo
  CHECK (metodo_pago IN ('Efectivo USD', 'Transferencia USD', 'Efectivo Bs.', 'Pago Móvil', 'Transferencia Bs.'));
