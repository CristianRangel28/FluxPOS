const userService = require('./users.service');

const getAll = async (req, res) => {
  try {
    const { q } = req.query;
    const result = await userService.getAll(q);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

const create = async (req, res) => {
  try {
    const { name, email, role } = req.body;
    const createdBy = req.user.sub;
    const result = await userService.create({ name, email, role, createdBy });
    return res.status(result.success ? 201 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role } = req.body;
    const result = await userService.update(id, { name, email, role });
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await userService.resetPassword(id);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

const updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const result = await userService.updateStatus(id, is_active);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

module.exports = { getAll, create, update, resetPassword, updateStatus };
