const { query } = require('../../db');

const getAll = async (search = '') => {
  try {
    let sql = `SELECT * FROM suppliers`;
    const params = [];
    if (search) {
      sql += ` WHERE name ILIKE $1 OR email ILIKE $1`;
      params.push(`%${search}%`);
    }
    sql += ` ORDER BY created_at DESC`;
    const result = await query(sql, params);
    return { success: true, rows: result.rows };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

const create = async (data) => {
  try {
    const { name, phone, email, address } = data;
    const result = await query(
      `INSERT INTO suppliers (name, phone, email, address)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, phone || null, email || null, address || null]
    );
    return { success: true, message: 'Proveedor creado', row: result.rows[0] };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

module.exports = { getAll, create };
