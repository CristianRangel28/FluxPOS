const { query } = require('../../db');
const bcrypt = require('bcryptjs');

const ROLE_MAP = {
  admin: 1,
  seller: 2
};

const getAll = async (search = '') => {
  try {
    let sql = `
      SELECT u.id, u.name, u.email, r.name as role, u.is_active, u.created_at
      FROM users u
      INNER JOIN roles r ON u.role_id = r.id
    `;
    const params = [];
    if (search) {
      sql += ` WHERE u.name ILIKE $1 OR u.email ILIKE $1`;
      params.push(`%${search}%`);
    }
    sql += ` ORDER BY u.created_at DESC`;
    const result = await query(sql, params);
    return { success: true, rows: result.rows };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

const create = async ({ name, email, role, createdBy }) => {
  try {
    const roleId = ROLE_MAP[role];
    if (!roleId) return { success: false, message: 'Rol inválido' };

    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) return { success: false, message: 'El email ya está registrado' };

    const plainPassword = '123456';
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const result = await query(
      `INSERT INTO users (name, email, password, role_id, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role_id`,
      [name, email, hashedPassword, roleId, createdBy]
    );
    return { success: true, message: 'Usuario creado. Contraseña temporal: 123456', row: result.rows[0] };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

const update = async (id, { name, email, role }) => {
  try {
    const roleId = ROLE_MAP[role];
    if (!roleId) return { success: false, message: 'Rol inválido' };

    const result = await query(
      `UPDATE users SET name = $1, email = $2, role_id = $3 WHERE id = $4 RETURNING *`,
      [name, email, roleId, id]
    );
    if (result.rows.length === 0) return { success: false, message: 'Usuario no encontrado' };
    return { success: true, message: 'Usuario actualizado', row: result.rows[0] };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

const resetPassword = async (id) => {
  try {
    const plainPassword = '123456';
    const hashedPassword = await bcrypt.hash(plainPassword, 10);
    const result = await query(
      `UPDATE users SET password = $1 WHERE id = $2 RETURNING id`,
      [hashedPassword, id]
    );
    if (result.rows.length === 0) return { success: false, message: 'Usuario no encontrado' };
    return { success: true, message: 'Contraseña restablecida a: 123456' };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

const updateStatus = async (id, isActive) => {
  try {
    const result = await query(
      `UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, is_active`,
      [isActive, id]
    );
    if (result.rows.length === 0) return { success: false, message: 'Usuario no encontrado' };
    return { success: true, message: 'Estado actualizado', row: result.rows[0] };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

module.exports = { getAll, create, update, resetPassword, updateStatus };
