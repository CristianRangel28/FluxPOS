-- Campos requeridos por los flujos de primer ingreso, edición de productos y anulación.
-- Seguro de ejecutar sobre bases existentes.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;
