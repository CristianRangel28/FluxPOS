// backend/controllers/sales.controller.js
const db = require('../db');

// ============================================================
// GET /api/sales/payment-methods  (admin y seller)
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
// ============================================================
const listar = async (req, res) => {
  try {
    const params = req.user.role === 'seller' ? [req.user.sub] : [];
    const sellerFilter = req.user.role === 'seller' ? 'WHERE s.user_id = $1' : '';
    const result = await db.query(
      `SELECT s.id, s.sale_number, s.sale_date, s.subtotal, s.total, s.status,
              c.name AS customer_name,
              u.username AS usuario
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       ${sellerFilter}
       ORDER BY s.id DESC`,
      params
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
// ============================================================
const obtenerPorId = async (req, res) => {
  try {
    const { id } = req.params;

    const sellerFilter = req.user.role === 'seller' ? 'AND s.user_id = $2' : '';
    const params = req.user.role === 'seller' ? [id, req.user.sub] : [id];
    const head = await db.query(
      `SELECT s.*, c.name AS customer_name, u.username AS usuario
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 ${sellerFilter}`,
      params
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
// Registra venta, detalles, pago, descuento de inventario y movimiento 'sale'
// ============================================================
const crear = async (req, res) => {
  let txc = null;
  let transaccionAbierta = false;

  try {
    const { customer_id, payment_method_id, reference, items } = req.body;

    if (!payment_method_id) {
      return res.status(400).json({ success: false, error: 'payment_method_id es obligatorio' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'items debe ser un arreglo con al menos un producto' });
    }

    txc = await db.getTransactionClient();
    await txc.begin();
    transaccionAbierta = true;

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

    const productos = [];
    const errores = [];

    for (const it of items) {
      const quantity = Number(it.quantity);

      if (!it.product_id || !(quantity > 0)) {
        errores.push(`Item inválido (product_id: ${it.product_id ?? 'desconocido'}): la cantidad debe ser mayor a 0`);
        continue;
      }

      const prod = await txc.query(
        `SELECT id, name, sale_price FROM products WHERE id = $1 FOR UPDATE`,
        [it.product_id]
      );

      if (prod.rows.length === 0) {
        errores.push(`El producto con id ${it.product_id} no existe`);
        continue;
      }

      const fila = prod.rows[0];

      const inv = await txc.query(
        `SELECT quantity FROM inventory WHERE product_id = $1`,
        [it.product_id]
      );
      const stock = inv.rows.length > 0 ? Number(inv.rows[0].quantity) : 0;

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

    if (errores.length > 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({
        success: false,
        error: 'No se pudo registrar la venta por problemas de stock o datos',
        detalles: errores
      });
    }

    const subtotal = Number(productos.reduce((s, p) => s + p.subtotal, 0).toFixed(2));
    const total = subtotal;
    const sale_number = `VENTA-${Date.now()}`;
    const userId = req.user.sub;

    const venta = await txc.query(
      `INSERT INTO sales (customer_id, user_id, sale_number, subtotal, total, status)
       VALUES ($1, $2, $3, $4, $5, 'completed')
       RETURNING *`,
      [clienteId, userId, sale_number, subtotal, total]
    );
    const saleId = venta.rows[0].id;

    for (const p of productos) {
      await txc.query(
        `INSERT INTO sale_details (sale_id, product_id, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [saleId, p.product_id, p.quantity, p.unit_price, p.subtotal]
      );
    }

    await txc.query(
      `INSERT INTO payments (sale_id, name_method, amount, reference)
       VALUES ($1, $2, $3, $4)`,
      [saleId, nombreMetodo, total, reference || null]
    );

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
// POST /api/sales/:id/cancel  (SOLO admin)
// Anula venta: valida completed, devuelve stock, registra
// 'sale_reversal' y marca cancelled_at / cancelled_by
// Todo dentro de una única transacción SQL
// ============================================================
const anularVenta = async (req, res) => {
  let txc = null;
  let transaccionAbierta = false;

  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ success: false, error: 'El motivo de anulación es obligatorio' });
    }
    const usuarioId = req.user.sub;

    txc = await db.getTransactionClient();
    await txc.begin();
    transaccionAbierta = true;

    // 1) Validar que la venta exista (bloqueada para la transacción)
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

    // 2) Rechazar si ya estaba anulada
    if (venta.status === 'cancelled') {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({ success: false, error: 'La venta ya está anulada' });
    }

    // 3) Solo se anulan ventas completadas
    if (venta.status !== 'completed') {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({ success: false, error: `No se puede anular una venta en estado '${venta.status}'` });
    }

    // 4) Detalles de la venta
    const detallesRes = await txc.query(
      `SELECT d.product_id, p.name AS product_name, d.quantity
       FROM sale_details d
       JOIN products p ON p.id = d.product_id
       WHERE d.sale_id = $1`,
      [id]
    );

    if (detallesRes.rows.length === 0) {
      await txc.rollback();
      transaccionAbierta = false;
      return res.status(400).json({ success: false, error: 'La venta no tiene productos asociados; no se puede anular' });
    }

    // 5) Devolver stock y registrar movimiento 'sale_reversal'
    const movimientos = [];

    for (const item of detallesRes.rows) {
      const cantidad = Number(item.quantity);

      const inv = await txc.query(
        `SELECT quantity FROM inventory WHERE product_id = $1 FOR UPDATE`,
        [item.product_id]
      );
      const stockAnterior = inv.rows.length > 0 ? Number(inv.rows[0].quantity) : 0;
      const stockNuevo = stockAnterior + cantidad;

      // Sumar unidades de vuelta (crea la fila si no existía)
      await txc.query(
        `INSERT INTO inventory (product_id, quantity, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (product_id) DO UPDATE
         SET quantity = inventory.quantity + EXCLUDED.quantity,
             updated_at = NOW()`,
        [item.product_id, cantidad]
      );

      // Auditoría de reversión de venta
      await txc.query(
        `INSERT INTO inventory_movements
           (product_id, user_id, movement_type, quantity, previous_quantity, new_quantity)
         VALUES ($1, $2, 'sale_reversal', $3, $4, $5)`,
        [item.product_id, usuarioId, cantidad, stockAnterior, stockNuevo]
      );

      movimientos.push({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: cantidad,
        stock_anterior: stockAnterior,
        stock_nuevo: stockNuevo
      });
    }

    // 6) Marcar la venta como cancelada
    const actualizada = await txc.query(
      `UPDATE sales
       SET status = 'cancelled',
           cancelled_at = NOW(),
           cancelled_by = $1,
           cancellation_reason = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [usuarioId, reason, id]
    );

    await txc.commit();
    transaccionAbierta = false;

    return res.status(200).json({
      success: true,
      mensaje: 'Venta anulada correctamente; el stock fue devuelto al inventario',
      venta: actualizada.rows[0],
      movimientos
    });
  } catch (error) {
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
  anularVenta
};
