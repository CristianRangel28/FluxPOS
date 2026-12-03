const { query } = require('../../db');

const getAll = async (search = '') => {
  let sql = `
    SELECT id, name, phone, email, address, created_at, updated_at
    FROM suppliers
  `;
  const params = [];

  if (search && search.trim()) {
    sql += ` WHERE name ILIKE $1 OR COALESCE(email, '') ILIKE $1 OR COALESCE(phone, '') ILIKE $1`;
    params.push(`%${search.trim()}%`);
  }

  sql += ` ORDER BY name ASC`;

  const result = await query(sql, params);
  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al obtener proveedores', detalle: result.error };
  }

  return {
    success: true,
    total: result.rows.length,
    suppliers: result.rows,
    data: result.rows,
  };
};

const create = async (data) => {
  const { name, phone, email, address } = data;

  if (!name || !String(name).trim()) {
    return { success: false, status: 400, mensaje: 'El nombre del proveedor es obligatorio' };
  }

  const result = await query(
    `INSERT INTO suppliers (name, phone, email, address)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, phone, email, address, created_at, updated_at`,
    [
      String(name).trim(),
      phone && String(phone).trim() ? String(phone).trim() : null,
      email && String(email).trim() ? String(email).trim() : null,
      address && String(address).trim() ? String(address).trim() : null,
    ]
  );

  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al registrar proveedor', detalle: result.error };
  }

  return {
    success: true,
    mensaje: 'Proveedor registrado correctamente',
    supplier: result.rows[0],
    data: result.rows[0],
  };
};

module.exports = { getAll, create };
