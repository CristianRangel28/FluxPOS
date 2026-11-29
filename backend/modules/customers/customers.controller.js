const customerService = require('./customers.service');

const hasAccess = (req) => {
  if (!req.user) return false;
  const role = req.user.role_name;
  return role === 'admin' || role === 'vendedor';
};

const getAllCustomers = async (req, res, next) => {
  try {
    if (!hasAccess(req)) {
      return res.status(403).json({ error: 'Acceso denegado: solo administradores y vendedores' });
    }
    const search = req.query.q || '';
    const customers = await customerService.getAllCustomers(search);
    res.json(customers);
  } catch (error) {
    next(error);
  }
};

const createCustomer = async (req, res, next) => {
  try {
    if (!hasAccess(req)) {
      return res.status(403).json({ error: 'Acceso denegado: solo administradores y vendedores' });
    }
    const newCustomer = await customerService.createCustomer(req.body);
    res.status(201).json({
      mensaje: 'Cliente creado exitosamente',
      cliente: newCustomer
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    if (error.statusCode === 409) {
      return res.status(409).json({ error: error.message, codigo: 'conflicto_documento' });
    }
    next(error);
  }
};

module.exports = {
  getAllCustomers,
  createCustomer
};
