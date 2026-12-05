const { query, pool } = require('../db');

// ============================================================
// GET /api/purchases — Listar compras (solo admin)
// ============================================================
const listar = async (req, res) => {
  try {
    const sql = `
      SELECT
        p.id,
        p.purchase_number,
        s.name AS supplier_name,
        u.username AS user_name,
        p.purchase_date,
        p.total,
        COUNT(pd.id) AS items_count
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      JOIN users u ON p.user_id = u.id
      LEFT JOIN purchase_details pd ON p.id = pd.purchase_id
      GROUP BY p.id, p.purchase_number, p.purchase_date, s.name, u.username
      ORDER BY p.purchase_date DESC
    `;

    const result = await query(sql);

    if (!result.success) {
      return res.status(500).json({ mensaje: 'Error al obtener compras', detalle: result.error });
    }

    res.json({ success: true, total: result.rows.length, compras: result.rows });
  } catch (error) {
    console.error(' Error listar compras:', error.message);
    res.status(500).json({ mensaje: 'Error del servidor' });
  }
};

// ============================================================
// GET /api/purchases/:id — Detalle de una compra
// ============================================================
const obtenerPorId = async (req, res) => {
  try {
    const { id } = req.params;

    const compra = await query(
      `SELECT p.*, s.name AS supplier_name, u.username AS user_name
       FROM purchases p
       JOIN suppliers s ON p.supplier_id = s.id
       JOIN users u ON p.user_id = u.id
       WHERE p.id = $1`,
      [id]
    );

    if (!compra.success || compra.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Compra no encontrada' });
    }

    const detalles = await query(
      `SELECT pd.*, pr.name AS product_name
       FROM purchase_details pd
       JOIN products pr ON pd.product_id = pr.id
       WHERE pd.purchase_id = $1
       ORDER BY pd.id`,
      [id]
    );

    res.json({ success: true, compra: compra.rows[0], detalles: detalles.rows || [] });
  } catch (error) {
    console.error(' Error obtener compra:', error.message);
    res.status(500).json({ mensaje: 'Error del servidor' });
  }
};

// ============================================================
// POST /api/purchases — Transacción: compra + detalles +
// inventario + movimientos (BEGIN / COMMIT / ROLLBACK)
// ============================================================
const crear = async (req, res) => {
  const client = await pool.connect();

  try {
    const { supplier_id, items, notes } = req.body;
    const user_id = req.user.id || req.user.sub;

    // ---------- Validaciones ----------
    if (!supplier_id) {
      return res.status(400).json({ mensaje: 'El proveedor es obligatorio' });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ mensaje: 'Debe incluir al menos un producto' });
    }
    for (const it of items) {
      if (!it.product_id) {
        return res.status(400).json({ mensaje: 'Falta product_id en uno de los productos' });
      }
      if (!it.quantity || it.quantity <= 0 || !Number.isInteger(it.quantity)) {
        return res.status(400).json({ mensaje: 'La cantidad debe ser un entero mayor a 0' });
      }
      if (it.unit_cost === undefined || it.unit_cost < 0) {
        return res.status(400).json({ mensaje: 'El costo unitario es inválido' });
      }
    }

    // Verificar que el proveedor exista
    const prov = await client.query(
      'SELECT id FROM suppliers WHERE id = $1',
      [supplier_id]
    );
    if (prov.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Proveedor no existe' });
    }

    // Calcular total
    let total = 0;
    items.forEach(it => {
      it.subtotal = Number((it.quantity * it.unit_cost).toFixed(2));
      total += it.subtotal;
    });
    total = Number(total.toFixed(2));

    // ---------- INICIO DE TRANSACCIÓN ----------
    await client.query('BEGIN');

    // 1) Encabezado de compra
    const purchaseNumber = 'COMPRA-' + Date.now();
    const compraRes = await client.query(
      `INSERT INTO purchases
         (supplier_id, user_id, purchase_number, purchase_date, subtotal, total, notes)
       VALUES ($1, $2, $3, NOW(), $4, $5, $6)
       RETURNING *`,
      [supplier_id, user_id, purchaseNumber, total, total, notes || null]
    );
    const purchase_id = compraRes.rows[0].id;

    // 2) Por cada ítem: detalle + inventario + movimiento
    for (const it of items) {
      // 2a. Detalle
      await client.query(
        `INSERT INTO purchase_details
           (purchase_id, product_id, quantity, unit_cost, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [purchase_id, it.product_id, it.quantity, it.unit_cost, it.subtotal]
      );

      // 2b. Stock actual (FOR UPDATE bloquea la fila dentro de la transacción)
      const stockRes = await client.query(
        'SELECT quantity FROM inventory WHERE product_id = $1 FOR UPDATE',
        [it.product_id]
      );
      const stockAnterior = stockRes.rows.length > 0 ? Number(stockRes.rows[0].quantity) : 0;
      const stockNuevo = stockAnterior + it.quantity;

      // 2c. Actualizar inventario (crea fila si no existe)
      await client.query(
        `INSERT INTO inventory (product_id, quantity)
         VALUES ($1, $2)
         ON CONFLICT (product_id)
         DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = CURRENT_TIMESTAMP`,
        [it.product_id, stockNuevo]
      );

      // 2d. Movimiento tipo 'purchase'
      await client.query(
        `INSERT INTO inventory_movements
           (product_id, user_id, movement_type, quantity, previous_quantity, new_quantity)
         VALUES ($1, $2, 'purchase', $3, $4, $5)`,
        [it.product_id, user_id, it.quantity, stockAnterior, stockNuevo]
      );
    }

    // ---------- CONFIRMAR TRANSACCIÓN ----------
    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      mensaje: 'Compra registrada correctamente',
      compra: compraRes.rows[0]
    });

  } catch (error) {
    // ---------- DESHACER TODO SI ALGO FALLA ----------
    await client.query('ROLLBACK');
    console.error(' Rollback ejecutado:', error.message);
    res.status(500).json({
      mensaje: 'Error al registrar la compra, operación deshecha',
      detalle: error.message
    });
  } finally {
    client.release();
  }
};

module.exports = { listar, obtenerPorId, crear };
