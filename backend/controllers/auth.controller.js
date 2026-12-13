const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { query } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';
let authColumnsChecked = false;

async function ensureAuthColumns() {
  if (authColumnsChecked) return;
  const result = await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`);
  if (!result.success) {
    const error = new Error('No fue posible preparar el campo de cambio de contraseña');
    error.code = result.code;
    error.unavailable = result.unavailable;
    throw error;
  }
  authColumnsChecked = true;
}

function nombreRol(roleId) {
  return roleId === 1 ? 'admin' : 'seller';
}

const login = async (req, res) => {
  try {
    await ensureAuthColumns();
    const identificador = req.body.username || req.body.email || req.body.correo || req.body.usuario;
    const password = req.body.password;

    if (!identificador || !password) {
      return res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos' });
    }

    const result = await query('SELECT * FROM users WHERE username = $1', [identificador]);

    if (!result.success) {
      console.error('Error BD login:', result.error);
      return res.status(result.unavailable ? 503 : 500).json({ mensaje: result.unavailable ? 'Base de datos no disponible' : 'Error del servidor' });
    }

    const user = result.rows[0];

    if (!user || !user.is_active) {
      console.warn('Intento de acceso rechazado: usuario inexistente o inactivo');
      return res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      console.warn('Intento de acceso rechazado: contraseña inválida');
      return res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos' });
    }

    const rol = nombreRol(user.role_id);

    const token = jwt.sign(
      { sub: user.id, role: rol, username: user.username },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const { password_hash, ...usuarioSinClave } = user;
    const usuario = { ...usuarioSinClave, role: rol };

    res.json({
      mensaje: 'Inicio de sesión exitoso',
      token,
      role: rol,
      must_change_password: Boolean(user.must_change_password),
      usuario,
      user: { ...usuario, must_change_password: Boolean(user.must_change_password) }
    });
  } catch (error) {
    console.error('Error en login:', error.message);
    res.status(error.unavailable ? 503 : 500).json({ mensaje: error.unavailable ? 'Base de datos no disponible' : 'Error del servidor' });
  }
};

const me = async (req, res) => {
  try {
    const result = await query(
      'SELECT id, username, name, role_id, is_active, created_at FROM users WHERE id = $1',
      [req.user.sub]
    );

    if (!result.success) {
      return res.status(500).json({ mensaje: 'Error del servidor' });
    }
    if (result.rows.length === 0) {
      return res.status(401).json({ mensaje: 'Usuario no encontrado' });
    }

    const fila = result.rows[0];
    res.json({
      usuario: { ...fila, role: nombreRol(fila.role_id) }
    });
  } catch (error) {
    console.error('Error al obtener usuario:', error.message);
    res.status(500).json({ mensaje: 'Error del servidor' });
  }
};

const changePassword = async (req, res) => {
  try {
    await ensureAuthColumns();
    const userId = req.user.sub;
    const { currentPassword, newPassword } = req.body;
    if (typeof newPassword !== 'string' || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return res.status(400).json({ mensaje: 'La nueva contraseña debe tener al menos 8 caracteres, letras y números' });
    }

    const userResult = await query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (!userResult.success || userResult.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }

    const coincide = await bcrypt.compare(currentPassword, userResult.rows[0].password_hash);
    if (!coincide) {
      return res.status(401).json({ mensaje: 'Contraseña actual incorrecta' });
    }

    const nuevaClave = await bcrypt.hash(newPassword, 10);
    const update = await query(
      'UPDATE users SET password_hash = $1, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [nuevaClave, userId]
    );
    if (!update.success) return res.status(500).json({ mensaje: 'No se pudo actualizar la contraseña' });

    res.json({ mensaje: 'Contraseña actualizada correctamente' });
  } catch (error) {
    console.error('Error cambio clave:', error.message);
    res.status(500).json({ mensaje: 'Error del servidor' });
  }
};

module.exports = { login, me, changePassword };
