const customerService = require('./customers.service');

const getAll = async (req, res) => {
  try {
    const { q } = req.query;
    const result = await customerService.getAll(q);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

const create = async (req, res) => {
  try {
    const data = req.body;
    const result = await customerService.create(data);
    return res.status(result.success ? 201 : 400).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

module.exports = { getAll, create };
