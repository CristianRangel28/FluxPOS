const userService = require('./users.service');

const getAll = async (req, res) => {
  try {
    const result = await userService.getAll(req.query.q);
    return res.status(result.status || (result.success ? 200 : 500)).json(result);
  } catch (error) {
    console.error('Error al listar usuarios:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

const create = async (req, res) => {
  try {
    const result = await userService.create(req.body);
    return res.status(result.status || (result.success ? 201 : 400)).json(result);
  } catch (error) {
    console.error('Error al crear usuario:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

const update = async (req, res) => {
  try {
    const result = await userService.update(req.params.id, req.body);
    return res.status(result.status || (result.success ? 200 : 400)).json(result);
  } catch (error) {
    console.error('Error al actualizar usuario:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const result = await userService.resetPassword(req.params.id, req.body?.temporaryPassword);
    return res.status(result.status || (result.success ? 200 : 400)).json(result);
  } catch (error) {
    console.error('Error al restablecer contraseña:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

const updateStatus = async (req, res) => {
  try {
    const nextStatus = req.body.active !== undefined ? req.body.active : req.body.is_active;
    if (nextStatus === undefined) {
      return res.status(400).json({ success: false, mensaje: 'El campo active es obligatorio' });
    }
    const result = await userService.updateStatus(req.params.id, nextStatus, req.user.sub);
    return res.status(result.status || (result.success ? 200 : 400)).json(result);
  } catch (error) {
    console.error('Error al cambiar estado de usuario:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

module.exports = { getAll, create, update, resetPassword, updateStatus };
