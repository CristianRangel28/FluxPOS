const bcrypt = require('bcryptjs');
const { query } = require('../../db');

let columnsChecked = false;
async function ensureUserColumns() {
  if (columnsChecked) return;
  try {
    await query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(150);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
    `);
    columnsChecked = true;
  } catch (err) {
    console.error('Advertencia al verificar columnas de users:', err.message);
  }
}

const getAll = async (search = '') => {
  await ensureUserColumns();

  let sql = `
    SELECT
      u.id,
      u.role_id,
      LOWER(r.name) AS role,
      u.username,
      u.name,
      COALESCE(u.email, '') AS email,
      u.is_active AS active,
      u.last_login_at,
      u.created_at
    FROM users u
    INNER JOIN roles r ON u.role_id = r.id
  `;
  const params = [];

  if (search && search.trim()) {
    sql += ` WHERE u.name ILIKE $1 OR u.username ILIKE $1 OR COALESCE(u.email, '') ILIKE $1`;
    params.push(`%${search.trim()}%`);
  }

  sql += ` ORDER BY u.id ASC`;

  const result = await query(sql, params);
  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al obtener usuarios', detalle: result.error };
  }

  return { success: true, total: result.rows.length, users: result.rows };
};

const create = async ({ name, username, email, role = 'seller', temporaryPassword, password }) => {
  await ensureUserColumns();

  if (!name || !name.trim() || !username || !username.trim()) {
    return { success: false, status: 400, mensaje: 'El nombre y el nombre de usuario son obligatorios' };
  }

  const cleanUsername = username.trim();
  const cleanName = name.trim();
  const cleanEmail = email && email.trim() ? email.trim() : null;

  const existing = await query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [cleanUsername]);
  if (!existing.success) {
    return { success: false, status: 500, mensaje: 'Error al verificar usuario', detalle: existing.error };
  }
  if (existing.rows.length > 0) {
    return { success: false, status: 409, mensaje: 'El nombre de usuario ya está registrado' };
  }

  const plainPassword = temporaryPassword || password || 'Flux-' + Math.floor(1000 + Math.random() * 9000);
  const passwordHash = await bcrypt.hash(plainPassword, 10);

  const roleName = String(role).toLowerCase() === 'admin' ? 'admin' : 'seller';
  const roleId = roleName === 'admin' ? 1 : 2;

  const result = await query(
    `INSERT INTO users (role_id, username, name, email, password_hash, is_active, must_change_password)
     VALUES ($1, $2, $3, $4, $5, TRUE, TRUE)
     RETURNING id, role_id, username, name, COALESCE(email, '') AS email, is_active AS active, must_change_password, created_at`,
    [roleId, cleanUsername, cleanName, cleanEmail, passwordHash]
  );

  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al registrar el usuario', detalle: result.error };
  }

  return {
    success: true,
    mensaje: 'Usuario creado exitosamente',
    user: { ...result.rows[0], role: roleName },
    temporaryPassword: plainPassword,
  };
};

const update = async (id, { name, username, email, role, is_active, active }) => {
  await ensureUserColumns();

  const campos = [];
  const valores = [];
  let idx = 1;

  if (name !== undefined) {
    if (!String(name).trim()) {
      return { success: false, status: 400, mensaje: 'El nombre no puede estar vacío' };
    }
    campos.push(`name = $${idx++}`);
    valores.push(String(name).trim());
  }

  if (username !== undefined) {
    if (!String(username).trim()) {
      return { success: false, status: 400, mensaje: 'El usuario no puede estar vacío' };
    }
    campos.push(`username = $${idx++}`);
    valores.push(String(username).trim());
  }

  if (email !== undefined) {
    campos.push(`email = $${idx++}`);
    valores.push(email ? String(email).trim() : null);
  }

  if (role !== undefined) {
    const roleName = String(role).toLowerCase() === 'admin' ? 'admin' : 'seller';
    campos.push(`role_id = $${idx++}`);
    valores.push(roleName === 'admin' ? 1 : 2);
  }

  const statusVal = active !== undefined ? active : is_active;
  if (statusVal !== undefined) {
    campos.push(`is_active = $${idx++}`);
    valores.push(Boolean(statusVal));
  }

  if (campos.length === 0) {
    return { success: false, status: 400, mensaje: 'No se enviaron campos para actualizar' };
  }

  campos.push('updated_at = CURRENT_TIMESTAMP');
  valores.push(id);

  const result = await query(
    `UPDATE users
     SET ${campos.join(', ')}
     WHERE id = $${idx}
     RETURNING id, role_id, username, name, COALESCE(email, '') AS email, is_active AS active, updated_at`,
    valores
  );

  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al actualizar usuario', detalle: result.error };
  }
  if (result.rows.length === 0) {
    return { success: false, status: 404, mensaje: 'Usuario no encontrado' };
  }

  const row = result.rows[0];
  return {
    success: true,
    mensaje: 'Usuario actualizado correctamente',
    user: { ...row, role: row.role_id === 1 ? 'admin' : 'seller' },
  };
};

const resetPassword = async (id, temporaryPassword) => {
  const plainPassword = temporaryPassword || 'Flux-' + Math.floor(1000 + Math.random() * 9000);
  const passwordHash = await bcrypt.hash(plainPassword, 10);

  const result = await query(
    `UPDATE users
     SET password_hash = $1, must_change_password = TRUE, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id, username, name`,
    [passwordHash, id]
  );

  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al restablecer la contraseña', detalle: result.error };
  }
  if (result.rows.length === 0) {
    return { success: false, status: 404, mensaje: 'Usuario no encontrado' };
  }

  return {
    success: true,
    mensaje: 'Contraseña restablecida correctamente',
    temporaryPassword: plainPassword,
    user: result.rows[0],
  };
};

const updateStatus = async (id, nextStatus, currentUserId) => {
  if (Number(currentUserId) === Number(id)) {
    return { success: false, status: 400, mensaje: 'No puedes desactivar tu propia cuenta activa' };
  }

  const result = await query(
    `UPDATE users
     SET is_active = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id, username, name, is_active AS active`,
    [Boolean(nextStatus), id]
  );

  if (!result.success) {
    return { success: false, status: 500, mensaje: 'Error al cambiar estado del usuario', detalle: result.error };
  }
  if (result.rows.length === 0) {
    return { success: false, status: 404, mensaje: 'Usuario no encontrado' };
  }

  return {
    success: true,
    mensaje: `Usuario ${nextStatus ? 'reactivado' : 'desactivado'} correctamente`,
    user: result.rows[0],
  };
};

module.exports = {
  getAll,
  create,
  update,
  resetPassword,
  updateStatus,
};
