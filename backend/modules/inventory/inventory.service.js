const { query, getTransactionClient } = require('../../db');

// GET /api/inventory — Existencias actuales (admin y seller)
const getAllInventory = async () => {
  const sql = `
    SELECT
      p.id AS product_id,
      p.name AS product_name,
      c.name AS category_name,
      COALESCE(i.quantity, 0) AS stock_disponible
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN inventory i ON p.id = i.product_id
    ORDER BY p.name ASC
  `;

  const result = await query(sql);

  if (!result.success) {
    return {
      success: false,
      status: 500,
      mensaje: 'Error al consultar el inventario',
      detalle: result.error
    };
  }

  return {
    success: true,
    status: 200,
    total: result.rows.length,
    inventario: result.rows
  };
};

// POST /api/inventory/adjustments — Ajuste manual (solo admin)
const createAdjustment = async ({ productId, quantityChange, userId }) => {
  if (!productId) {
    return { success: false, status: 400, mensaje: 'El campo productId es obligatorio' };
  }

  const cambio = Number(quantityChange);
  if (!Number.isFinite(cambio) || !Number.isInteger(cambio)) {
    return { success: false, status: 400, mensaje: 'quantityChange debe ser un número entero (positivo = entrada, negativo = salida)' };
  }
  if (cambio === 0) {
    return { success: false, status: 400, mensaje: 'quantityChange no puede ser cero' };
  }

  const client = await getTransactionClient();

  try {
    await client.begin();

    const current = await client.query(
      'SELECT id, quantity FROM inventory WHERE product_id = $1 FOR UPDATE',
      [productId]
    );

    let inventoryId;
    let previousQuantity;

    if (current.rows.length === 0) {
      previousQuantity = 0;
      const inserted = await client.query(
        'INSERT INTO inventory (product_id, quantity) VALUES ($1, 0) RETURNING id',
        [productId]
      );
      inventoryId = inserted.rows[0].id;
    } else {
      inventoryId = current.rows[0].id;
      previousQuantity = Number(current.rows[0].quantity);
    }

    const newQuantity = previousQuantity + cambio;

    if (newQuantity < 0) {
      await client.rollback();
      return {
        success: false,
        status: 400,
        mensaje: `Ajuste rechazado: stock insuficiente. Existencia actual: ${previousQuantity}; cambio solicitado: ${cambio}`
      };
    }

    await client.query(
      'UPDATE inventory SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [newQuantity, inventoryId]
    );

    await client.query(
      `INSERT INTO inventory_movements
         (product_id, user_id, movement_type, quantity, previous_quantity, new_quantity)
       VALUES ($1, $2, 'adjustment', $3, $4, $5)`,
      [productId, userId, Math.abs(cambio), previousQuantity, newQuantity]
    );

    await client.commit();

    return {
      success: true,
      status: 200,
      mensaje: cambio > 0
        ? 'Entrada de inventario registrada correctamente'
        : 'Salida de inventario registrada correctamente',
      data: {
        product_id: productId,
        previous_quantity: previousQuantity,
        new_quantity: newQuantity,
        cambio
      }
    };
  } catch (error) {
    await client.rollback();
    return {
      success: false,
      status: 500,
      mensaje: 'Error al registrar el ajuste de inventario',
      detalle: error.message
    };
  }
};

// GET /api/inventory/movements — Historial (solo admin)
const getMovements = async (productId = null, movementType = null) => {
  let sql = `
    SELECT
      m.id,
      m.product_id,
      p.name AS product_name,
      m.user_id,
      u.username,
      m.movement_type,
      m.quantity,
      m.previous_quantity,
      m.new_quantity,
      m.created_at
    FROM inventory_movements m
    INNER JOIN products p ON p.id = m.product_id
    INNER JOIN users u ON u.id = m.user_id
    WHERE 1 = 1
  `;
  const params = [];

  if (productId) {
    params.push(productId);
    sql += ` AND m.product_id = $${params.length}`;
  }

  if (movementType) {
    params.push(movementType);
    sql += ` AND m.movement_type = $${params.length}`;
  }

  sql += ` ORDER BY m.created_at DESC, m.id DESC`;

  const result = await query(sql, params);

  if (!result.success) {
    return {
      success: false,
      status: 500,
      mensaje: 'Error al consultar el historial de movimientos',
      detalle: result.error
    };
  }

  return {
    success: true,
    status: 200,
    total: result.rows.length,
    movimientos: result.rows
  };
};

module.exports = {
  getAllInventory,
  createAdjustment,
  getMovements
};
