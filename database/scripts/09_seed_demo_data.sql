
-- ============================================
-- FluxPOS
-- 09 - Datos de prueba para la demo
-- ============================================

BEGIN;

-- ============================================
-- 1. CATEGORIAS
-- ============================================

INSERT INTO categories (name, description)
VALUES
('Bebidas', 'Bebidas y refrescos'),
('Alimentos', 'Productos alimenticios'),
('Aseo', 'Productos de limpieza y aseo')
ON CONFLICT DO NOTHING;


-- ============================================
-- 2. PRODUCTOS
-- ============================================

INSERT INTO products (
    category_id, name, description, cost_price, sale_price
)
SELECT
    c.id, p.name, p.description, p.cost_price, p.sale_price
FROM (
    VALUES
    ('Bebidas', 'Agua Cristal 600ml', 'Agua embotellada', 1500.00, 2500.00),
    ('Bebidas', 'Coca Cola 400ml', 'Gaseosa personal', 2200.00, 3500.00),
    ('Alimentos', 'Arroz Diana 500g', 'Arroz blanco', 2200.00, 3200.00),
    ('Alimentos', 'Aceite Premier 900ml', 'Aceite vegetal', 6500.00, 8500.00),
    ('Aseo', 'Jabon Rey', 'Jabon para lavar ropa', 1800.00, 2500.00),
    ('Aseo', 'Detergente Fab 500g', 'Detergente en polvo', 4500.00, 6000.00)
) AS p(category_name, name, description, cost_price, sale_price)
JOIN categories c ON c.name = p.category_name
WHERE NOT EXISTS (
    SELECT 1
    FROM products existing
    WHERE existing.name = p.name
)
ON CONFLICT DO NOTHING;


-- ============================================
-- 3. ACTUALIZAR STOCK
-- El trigger crea automáticamente el inventario
-- con cantidad 0 al registrar cada producto.
-- ============================================

UPDATE inventory i
SET quantity = datos.stock
FROM (
    VALUES
    ('Agua Cristal 600ml', 30),
    ('Coca Cola 400ml', 25),
    ('Arroz Diana 500g', 40),
    ('Aceite Premier 900ml', 20),
    ('Jabon Rey', 15),
    ('Detergente Fab 500g', 18)
) AS datos(nombre, stock)
JOIN products p ON p.name = datos.nombre
WHERE i.product_id = p.id;


-- ============================================
-- 4. PROVEEDORES
-- ============================================

INSERT INTO suppliers (name, phone, email, address)
SELECT datos.name, datos.phone, datos.email, datos.address
FROM (
    VALUES
    ('Distribuidora Central', '3001234567', 'central@ejemplo.com', 'Pamplona, Norte de Santander'),
    ('Comercializadora del Norte', '3102345678', 'norte@ejemplo.com', 'Cúcuta, Norte de Santander'),
    ('Productos y Aseo SAS', '3203456789', 'aseo@ejemplo.com', 'Bucaramanga, Santander')
) AS datos(name, phone, email, address)
WHERE NOT EXISTS (
    SELECT 1 FROM suppliers s WHERE s.name = datos.name
);


-- ============================================
-- 5. CLIENTES
-- ============================================

INSERT INTO customers (name, document_number, phone, email)
VALUES
('Carlos Ramirez', '100000001', '3004567890', 'carlos@ejemplo.com'),
('Maria Gonzalez', '100000002', '3105678901', 'maria@ejemplo.com'),
('Andres Martinez', '100000003', '3206789012', 'andres@ejemplo.com')
ON CONFLICT DO NOTHING;

COMMIT;
