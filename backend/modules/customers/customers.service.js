const { query } = require('../../db');

const getAll = async (search = '') => {
  try {
    let sql = `SELECT * FROM customers`;
    const params = [];
    if (search) {
      sql += ` WHERE name ILIKE $1 OR document_number ILIKE $1`;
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
    const { name, document_number, phone, email, address } = data;
    const result = await query(
      `INSERT INTO customers (name, document_number, phone, email, address)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, document_number, phone || null, email || null, address || null]
    );
    return { success: true, message: 'Cliente creado', row: result.rows[0] };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

module.exports = { getAll, create };
