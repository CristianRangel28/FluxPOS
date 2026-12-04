const { query, getTransactionClient } = require('../../db');

// Obtener inventario completo con nombre de categoría
const getAllInventory = async () => {
  try {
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
    return { success: true, rows: result.rows };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Registrar ajuste de inventario con TRANSACCIÓN
const createAdjustment = async ({ productId, quantityChange, notes, userId }) => {
  const client = await getTransactionClient();

  try {
    await client.query('BEGIN');

    // 1️⃣ Obtener cantidad actual y bloquear la fila
    const currentResult = await client.query(
      `SELECT id, quantity FROM inventory WHERE product_id = $1 FOR UPDATE`,
      [productId]
    );

    let inventoryId;
    let previousQuantity;

    if (currentResult.rows.length === 0) {
      // No existe registro → crearlo
      previousQuantity = 0;
      const newResult = await client.query(
        `INSERT INTO inventory (product_id, quantity) VALUES ($1, $2) RETURNING id, quantity`,
        [productId, Math.max(0, quantityChange)]
      );
      inventoryId = newResult.rows[0].id;
    } else {
      inventoryId = currentResult.rows[0].id;
      previousQuantity = currentResult.rows[0].quantity;
    }

    // 2️⃣ Calcular nueva cantidad
    const newQuantity = previousQuantity + quantityChange;

    // ❌ No permitir stock negativo
    if (newQuantity < 0) {
      throw new Error(`No se puede ajustar: quedaría en stock negativo (${newQuantity})`);
    }

    // 3️⃣ Actualizar inventario
    await client.query(
      `UPDATE inventory SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [newQuantity, inventoryId]
    );

    // 4️⃣ Registrar movimiento
    const movementQuantity = Math.abs(quantityChange);
    await client.query(
      `INSERT INTO inventory_movements 
       (product_id, quantity, previous_quantity, movement_type, notes, created_by)
       VALUES ($1, $2, $3, 'adjustment', $4, $5)`,
      [productId, movementQuantity, previousQuantity, notes || 'Ajuste manual', userId]
    );

    await client.query('COMMIT');

    return {
      success: true,
      message: 'Ajuste registrado correctamente',
      data: {
        previous_quantity: previousQuantity,
        new_quantity: newQuantity,
        cambio: quantityChange
      }
    };
  } catch (error) {
    await client.query('ROLLBACK');
    return { success: false, message: error.message };
  } finally {
    client.release();
  }
};

// Obtener historial de movimientos con filtros
const getMovements = async (productId = null, movementType = null) => {
  try {
    let sql = `
      SELECT 
        im.id,
        p.name AS product_name,
        im.quantity,
        im.previous_quantity,
        im.movement_type,
        im.notes,
        im.created_at,
        u.name AS created_by_name
      FROM inventory_movements im
      INNER JOIN products p ON im.product_id = p.id
      LEFT JOIN users u ON im.created_by = u.id
      WHERE 1 = 1
    `;
    const params = [];

    if (productId) {
      params.push(productId);
      sql += ` AND im.product_id = $${params.length}`;
    }
    if (movementType) {
      params.push(movementType);
      sql += ` AND im.movement_type = $${params.length}`;
    }

    sql += ` ORDER BY im.created_at DESC`;

    const result = await query(sql, params);
    return { success: true, rows: result.rows };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

module.exports = {
  getAllInventory,
  createAdjustment,
  getMovements
};
