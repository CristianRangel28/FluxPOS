const supplierService = require('./suppliers.service');

const isAdmin = (req) => {
  return req.user && req.user.role_name === 'admin';
};

const getAllSuppliers = async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Acceso denegado: solo administradores' });
    }
    const search = req.query.q || '';
    const suppliers = await supplierService.getAllSuppliers(search);
    res.json(suppliers);
  } catch (error) {
    next(error);
  }
};

const createSupplier = async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Acceso denegado: solo administradores' });
    }
    const newSupplier = await supplierService.createSupplier(req.body);
    res.status(201).json({
      mensaje: 'Proveedor creado exitosamente',
      proveedor: newSupplier
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
};

module.exports = {
  getAllSuppliers,
  createSupplier
};
