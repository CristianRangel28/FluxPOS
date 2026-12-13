const customerService = require('./customers.service');

const getAll = async (req, res) => {
  try {
    const result = await customerService.getAll(req.query.q);
    return res.status(result.status || (result.success ? 200 : 500)).json(result);
  } catch (error) {
    console.error('Error al listar clientes:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

const create = async (req, res) => {
  try {
    const result = await customerService.create(req.body);
    return res.status(result.status || (result.success ? 201 : 400)).json(result);
  } catch (error) {
    console.error('Error al crear cliente:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

module.exports = { getAll, create };
