const pool = require('../../db');

const getAllSuppliers = async (search = '') => {
  let query = `
    SELECT id, name, contact_name, phone, email, address, is_active, created_at
    FROM suppliers
    WHERE is_active = TRUE
  `;
  const params = [];

  if (search) {
    query += ` AND (name ILIKE $1 OR contact_name ILIKE $1)`;
    params.push(`%${search}%`);
  }

  query += ' ORDER BY name';
  const result = await pool.query(query, params);
  return result.rows;
};

const createSupplier = async (supplierData) => {
  const { name, contact_name, phone, email, address } = supplierData;

  if (!name) {
    const error = new Error('El nombre es obligatorio');
    error.statusCode = 400;
    throw error;
  }

  const result = await pool.query(
    `INSERT INTO suppliers (name, contact_name, phone, email, address)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, contact_name, phone, email, address, is_active, created_at`,
    [name, contact_name || null, phone || null, email || null, address || null]
  );
  return result.rows[0];
};

module.exports = {
  getAllSuppliers,
  createSupplier
};
