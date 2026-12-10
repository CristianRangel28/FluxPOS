// backend/controllers/sales.controller.js
// Si tu proyecto usa backend/utils/db.js en lugar de backend/db/index.js,
// cambia la línea de abajo por: const db = require('../utils/db');
const db = require('../db');

// ============================================================
// GET /api/sales/payment-methods  (admin y seller)
// Devuelve los métodos de pago activos
// ============================================================
const metodosPago = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, is_active
       FROM payment_methods
       WHERE is_active = TRUE
       ORDER BY id`
    );

    if (!result.success) {
      return res.status(500).json({ success: false, error: 'Error al consultar los métodos de pago' });
    }

    return res.status(200).json({ success: true, metodos: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

// ============================================================
// GET /api/sales  (admin y seller)
// Lista todas las ventas
// ============================================================
const listar = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT s.id, s.sale_number, s.sale_date, s.subtotal, s.total, s.status,
              c.name AS customer_name,
              u.username AS usuario
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       ORDER BY s.id DESC`
    );

    if (!result.success) {
      return res.status(500).json({ success: false, error: 'Error al listar las ventas' });
    }

    return res.status(200).json({ success: true, ventas: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

// ============================================================
// GET /api/sales/:id  (admin y seller)
// Detalle de una venta con sus productos y el pago
// ============================================================
const obtenerPorId = async (req, res) => {
  try {
    const { id } = req.params;

    const head = await db.query(
      `SELECT s.*, c.name AS customer_name, u.username AS usuario
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.id = $1`,
      [id]
    );

    if (!head.success || head.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Venta no encontrada' });
    }

    const detalles = await db.query(
      `SELECT d.id, d.product_id, p.name AS product_name,
              d.quantity, d.unit_price, d.subtotal
       FROM sale_details d
       JOIN products p ON p.id = d.product_id
       WHERE d.sale_id = $1`,
      [id]
    );

    const pago = await db.query(
      `SELECT id, name_method, amount, payment_date, reference
       FROM payments
       WHERE sale_id = $1`,
      [id]
    );

    return res.status(200).json({
      success: true,
      venta: head.rows[0],
      detalles: detalles.rows,
      pago: pago.rows[0] || null
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

// ============================================================
// POST /api/sales  (admin y seller)
// Registra venta + detalles + pago + descuento de inventario
// TODO dentro de una única transacción SQL (BEGIN/COMMIT/ROLLBACK)
// ============================================================
const crear = async (req, res) => {
  let txc = null;
  let transaccionAbierta = false;

  try {
    const { customer_id, payment_method_id, reference, items } = req.body;

    // --- Validaciones básicas del cuerpo ---
    if (!payment_method_id) {
      return res.status(400).json({ success: false, error: 'payment_method_id es obligatorio' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'items debe ser un arreglo con al menos un producto' });
    }

    // --- Abrir transacción ---
    txc = await db.getTransactionClient();
    await txc.begin();
    transaccionAbierta = true;

    // --- Validar método de pago activo ---
    const metodo = await txc.query(
      `SELECT id, name FROM payment_methods WHERE id = $1 AND is_active = TRUE`,
      [payment_method_id]
    );

    if (metodo.rows.length === 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({ success: false, error: 'El método de pago no existe o está inactivo' });
    }
    const nombreMetodo = metodo.rows[0].name;

    // --- Resolver cliente: si no se envía, usar "Cliente general" ---
    let clienteId = null;

    if (customer_id) {
      const cli = await txc.query(`SELECT id FROM customers WHERE id = $1`, [customer_id]);
      if (cli.rows.length === 0) {
        await txc.rollback();
        transaccionAbierta = false;
        return res.status(400).json({ success: false, error: 'El cliente indicado no existe' });
      }
      clienteId = cli.rows[0].id;
    } else {
      const cliGen = await txc.query(
        `SELECT id FROM customers WHERE name = 'Cliente general' LIMIT 1`
      );
      if (cliGen.rows.length === 0) {
        const insertado = await txc.query(
          `INSERT INTO customers (name) VALUES ('Cliente general') RETURNING id`
        );
        clienteId = insertado.rows[0].id;
      } else {
        clienteId = cliGen.rows[0].id;
      }
    }

    // --- Validar cada producto: existencia y stock suficiente (FOR UPDATE) ---
    const productos = [];
    const errores = [];

    for (const it of items) {
      const quantity = Number(it.quantity);

      if (!it.product_id || !(quantity > 0)) {
        errores.push(`Item inválido (product_id: ${it.product_id ?? 'desconocido'}): la cantidad debe ser mayor a 0`);
        continue;
      }

      // 1) Bloquear el producto para evitar ventas simultáneas
      const prod = await txc.query(
        `SELECT id, name, sale_price FROM products WHERE id = $1 FOR UPDATE`,
        [it.product_id]
      );

      if (prod.rows.length === 0) {
        errores.push(`El producto con id ${it.product_id} no existe`);
        continue;
      }

      const fila = prod.rows[0];

      // 2) Leer el stock por separado (evita el error de FOR UPDATE con LEFT JOIN)
      const inv = await txc.query(
        `SELECT quantity FROM inventory WHERE product_id = $1`,
        [it.product_id]
      );
      const stock = inv.rows.length > 0 ? Number(inv.rows[0].quantity) : 0;

      // 3) Validar stock
      if (stock < quantity) {
        errores.push(`${fila.name}: stock insuficiente (hay ${stock}, se piden ${quantity})`);
        continue;
      }

      const unit_price = (it.unit_price !== undefined && it.unit_price !== null)
        ? Number(it.unit_price)
        : Number(fila.sale_price);

      productos.push({
        product_id: fila.id,
        name: fila.name,
        quantity,
        unit_price,
        subtotal: Number((quantity * unit_price).toFixed(2)),
        stockAnterior: stock
      });
    }

    // Si hay errores de stock -> ROLLBACK y responder 400
    if (errores.length > 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({
        success: false,
        error: 'No se pudo registrar la venta por problemas de stock o datos',
        detalles: errores
      });
    }

    // --- Calcular totales ---
    const subtotal = Number(productos.reduce((s, p) => s + p.subtotal, 0).toFixed(2));
    const total = subtotal;
    const sale_number = `VENTA-${Date.now()}`;
    const userId = req.user.sub;

    // --- 1) Crear cabecera de la venta ---
    const venta = await txc.query(
      `INSERT INTO sales (customer_id, user_id, sale_number, subtotal, total, status)
       VALUES ($1, $2, $3, $4, $5, 'completed')
       RETURNING *`,
      [clienteId, userId, sale_number, subtotal, total]
    );
    const saleId = venta.rows[0].id;

    // --- 2) Crear los detalles de la venta ---
    for (const p of productos) {
      await txc.query(
        `INSERT INTO sale_details (sale_id, product_id, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [saleId, p.product_id, p.quantity, p.unit_price, p.subtotal]
      );
    }

    // --- 3) Registrar el pago ---
    await txc.query(
      `INSERT INTO payments (sale_id, name_method, amount, reference)
       VALUES ($1, $2, $3, $4)`,
      [saleId, nombreMetodo, total, reference || null]
    );

    // --- 4) Descontar inventario y registrar movimiento tipo 'sale' ---
    for (const p of productos) {
      await txc.query(
        `INSERT INTO inventory (product_id, quantity, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (product_id) DO UPDATE
         SET quantity = inventory.quantity - EXCLUDED.quantity,
             updated_at = NOW()`,
        [p.product_id, p.quantity]
      );

      await txc.query(
        `INSERT INTO inventory_movements
           (product_id, user_id, movement_type, quantity, previous_quantity, new_quantity)
         VALUES ($1, $2, 'sale', $3, $4, $5)`,
        [p.product_id, userId, p.quantity, p.stockAnterior, p.stockAnterior - p.quantity]
      );
    }

    // --- Todo bien: CONFIRMAR transacción ---
    await txc.commit();
    transaccionAbierta = false;

    return res.status(201).json({
      success: true,
      mensaje: 'Venta registrada correctamente',
      venta: venta.rows[0],
      items: productos,
      total
    });
  } catch (error) {
    // --- Cualquier error: ROLLBACK para mantener la integridad ---
    try {
      if (transaccionAbierta && txc) {
        await txc.rollback();
      }
    } catch (rollbackError) {
      console.error('Error al hacer rollback:', rollbackError.message);
    }
    return res.status(500).json({
      success: false,
      error: error.message || 'Error interno al registrar la venta'
    });
  }
};

// ============================================================
// POST /api/sales/:id/cancel  (solo admin)
// Anula una venta devolviendo el stock al inventario de forma atómica
// Transacción SQL: BEGIN -> validaciones -> devolver stock ->
// movimiento 'sale_reversal' -> marcar 'cancelled' -> COMMIT/ROLLBACK
// ============================================================
const anular = async (req, res) => {
  let txc = null;
  let transaccionAbierta = false;

  try {
    const { id } = req.params;
    const usuarioId = req.user.sub;

    // --- Abrir transacción ---
    txc = await db.getTransactionClient();
    await txc.begin();
    transaccionAbierta = true;

    // --- 1) Bloquear la venta y validar que exista ---
    const ventaRes = await txc.query(
      `SELECT * FROM sales WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (ventaRes.rows.length === 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(404).json({ success: false, error: 'Venta no encontrada' });
    }

    const venta = ventaRes.rows[0];

    // --- 2) Validar estado: solo se puede anular una venta 'completed' ---
    if (venta.status === 'cancelled') {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({
        success: false,
        error: 'La venta ya está anulada'
      });
    }

    if (venta.status !== 'completed') {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({
        success: false,
        error: `No se puede anular una venta en estado '${venta.status}'`
      });
    }

    // --- 3) Leer los detalles de la venta (bloqueados para la transacción) ---
    const detallesRes = await txc.query(
      `SELECT d.product_id, p.name AS product_name, d.quantity
       FROM sale_details d
       JOIN products p ON p.id = d.product_id
       WHERE d.sale_id = $1
       FOR UPDATE`,
      [id]
    );

    if (detallesRes.rows.length === 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({
        success: false,
        error: 'La venta no tiene productos asociados; no se puede anular'
      });
    }

    // --- 4) Devolver el stock y registrar movimiento 'sale_reversal' ---
    const movimientos = [];

    for (const det of detallesRes.rows) {
      const cantidad = Number(det.quantity);

      // Bloquear la fila de inventario del producto
      const inv = await txc.query(
        `SELECT quantity FROM inventory WHERE product_id = $1 FOR UPDATE`,
        [det.product_id]
      );
      const stockAnterior = inv.rows.length > 0 ? Number(inv.rows[0].quantity) : 0;
      const stockNuevo = stockAnterior + cantidad;

      // Sumar de nuevo al inventario (crea la fila si no existía)
      await txc.query(
        `INSERT INTO inventory (product_id, quantity, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (product_id) DO UPDATE
         SET quantity = inventory.quantity + EXCLUDED.quantity,
             updated_at = NOW()`,
        [det.product_id, cantidad]
      );

      // Registrar auditoría de devolución (reversión de venta)
      await txc.query(
        `INSERT INTO inventory_movements
           (product_id, user_id, movement_type, quantity, previous_quantity, new_quantity)
         VALUES ($1, $2, 'sale_reversal', $3, $4, $5)`,
        [det.product_id, usuarioId, cantidad, stockAnterior, stockNuevo]
      );

      movimientos.push({
        product_id: det.product_id,
        product_name: det.product_name,
        quantity: cantidad,
        stock_anterior: stockAnterior,
        stock_nuevo: stockNuevo
      });
    }

    // --- 5) Marcar la venta como cancelada (el CHECK exige cancelled_at y cancelled_by) ---
    const actualizada = await txc.query(
      `UPDATE sales
       SET status = 'cancelled',
           cancelled_at = NOW(),
           cancelled_by = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [usuarioId, id]
    );

    // --- Todo bien: CONFIRMAR transacción ---
    await txc.commit();
    transaccionAbierta = false;

    return res.status(200).json({
      success: true,
      mensaje: 'Venta anulada correctamente; el stock fue devuelto al inventario',
      venta: actualizada.rows[0],
      movimientos
    });
  } catch (error) {
    // --- Cualquier error: ROLLBACK para mantener la integridad ---
    try {
      if (transaccionAbierta && txc) {
        await txc.rollback();
      }
    } catch (rollbackError) {
      console.error('Error al hacer rollback:', rollbackError.message);
    }
    return res.status(500).json({
      success: false,
      error: error.message || 'Error interno al anular la venta'
    });
  }
};

module.exports = {
  metodosPago,
  listar,
  obtenerPorId,
  crear,
  anular
};
