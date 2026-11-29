const pool = require('../../db');

const getAllCustomers = async (search = '') => {
  let query = `
    SELECT id, name, document, phone, email, address, is_active, created_at
    FROM customers
    WHERE is_active = TRUE
  `;
  const params = [];

  if (search) {
    query += ` AND (name ILIKE $1 OR document ILIKE $1)`;
    params.push(`%${search}%`);
  }

  query += ' ORDER BY name';
  const result = await pool.query(query, params);
  return result.rows;
};

const createCustomer = async (customerData) => {
  const { name, document, phone, email, address } = customerData;

  if (!name) {
    const error = new Error('El nombre es obligatorio');
    error.statusCode = 400;
    throw error;
  }

  try {
    const result = await pool.query(
      `INSERT INTO customers (name, document, phone, email, address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, document, phone, email, address, is_active, created_at`,
      [name, document || null, phone || null, email || null, address || null]
    );
    return result.rows[0];
  } catch (error) {
    if (error.code === '23505') {
      const conflictError = new Error('El documento ya está registrado');
      conflictError.statusCode = 409;
      throw conflictError;
    }
    throw error;
  }
};

module.exports = {
  getAllCustomers,
  createCustomer
};
