const inventoryService = require('./inventory.service');

// GET /api/inventory — Existencias (admin y seller)
const getInventory = async (req, res) => {
  try {
    const result = await inventoryService.getAllInventory();
    return res.status(result.status || (result.success ? 200 : 500)).json(result);
  } catch (error) {
    console.error('Error al listar inventario:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

// POST /api/inventory/adjustments — Ajuste manual (solo admin)
const postAdjustment = async (req, res) => {
  try {
    const { productId, quantityChange } = req.body;

    if (!productId) {
      return res.status(400).json({ success: false, mensaje: 'El campo productId es obligatorio' });
    }

    const cambio = Number(quantityChange);
    if (!Number.isFinite(cambio) || !Number.isInteger(cambio)) {
      return res.status(400).json({
        success: false,
        mensaje: 'quantityChange debe ser un número entero (positivo = entrada, negativo = salida)'
      });
    }

    if (cambio === 0) {
      return res.status(400).json({
        success: false,
        mensaje: 'quantityChange no puede ser cero; usa positivo para entrada o negativo para salida'
      });
    }

    const result = await inventoryService.createAdjustment({
      productId,
      quantityChange: cambio,
      userId: req.user.sub
    });

    return res.status(result.status || (result.success ? 200 : 400)).json(result);
  } catch (error) {
    console.error('Error al registrar ajuste de inventario:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

// GET /api/inventory/movements — Historial (solo admin)
const getMovements = async (req, res) => {
  try {
    const result = await inventoryService.getMovements(req.query.productId, req.query.movementType);
    return res.status(result.status || (result.success ? 200 : 500)).json(result);
  } catch (error) {
    console.error('Error al listar movimientos:', error.message);
    return res.status(500).json({ success: false, mensaje: 'Error del servidor' });
  }
};

module.exports = {
  getInventory,
  postAdjustment,
  getMovements
};
