const { query } = require('../../db');

const getAll = async (search = '') => {
  let sql = `
    SELECT
      id,
      name,
      document_number,
      document_number AS document,
      phone,
      email,
      created_at,
      updated_at
    FROM customers
  `;
  const params = [];

  if (search && search.trim()) {
    sql += ` WHERE name ILIKE $1 OR COALESCE(document_number, '') ILIKE $1`;
    params.push(`%${search.trim()}%`);
  }

  sql += ` ORDER BY name ASC`;

  const result = await query(sql, params);
  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al obtener clientes', detalle: result.error };
  }

  return {
    success: true,
    total: result.rows.length,
    customers: result.rows,
    data: result.rows,
  };
};

const create = async (data) => {
  const { name, document_number, document, phone, email } = data;

  if (!name || !String(name).trim()) {
    return { success: false, status: 400, mensaje: 'El nombre del cliente es obligatorio' };
  }

  const docValue = document_number !== undefined ? document_number : document;
  const cleanDoc = docValue && String(docValue).trim() ? String(docValue).trim() : null;

  const result = await query(
    `INSERT INTO customers (name, document_number, phone, email)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, document_number, document_number AS document, phone, email, created_at, updated_at`,
    [
      String(name).trim(),
      cleanDoc,
      phone && String(phone).trim() ? String(phone).trim() : null,
      email && String(email).trim() ? String(email).trim() : null,
    ]
  );

  if (!result.success) {
    if (result.code === '23505') {
      return { success: false, status: 409, mensaje: 'El número de documento ya está registrado' };
    }
    return { success: false, status: 500, mensaje: 'Error al registrar cliente', detalle: result.error };
  }

  return {
    success: true,
    mensaje: 'Cliente registrado correctamente',
    customer: result.rows[0],
    data: result.rows[0],
  };
};

module.exports = { getAll, create };
