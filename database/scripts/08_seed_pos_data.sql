-- ============================================
-- FluxPOS
-- 08 - Datos iniciales para el flujo comercial (POS)
-- ============================================

-- ============================================
-- 1. CLIENTE PREDETERMINADO: Cliente general
-- ============================================

INSERT INTO customers (
    name,
    document_number,
    phone,
    email
)
SELECT
    'Cliente general',
    '222222222222',
    NULL,
    NULL
WHERE NOT EXISTS (
    SELECT 1
    FROM customers
    WHERE LOWER(TRIM(name)) = 'cliente general'
)
ON CONFLICT (document_number) DO NOTHING;

-- ============================================
-- 2. METODOS DE PAGO BASE
-- ============================================

CREATE TABLE IF NOT EXISTS payment_methods (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_payment_methods_name
        CHECK (LENGTH(TRIM(name)) > 0)
);

INSERT INTO payment_methods (name, is_active)
VALUES
    ('Efectivo', TRUE),
    ('Tarjeta', TRUE),
    ('Transferencia', TRUE)
ON CONFLICT (name) DO NOTHING;