const inventoryService = require('./inventory.service');

// GET /api/inventory — Listar inventario (admin y seller)
const getInventory = async (req, res) => {
  try {
    const result = await inventoryService.getAllInventory();
    return res.status(result.success ? 200 : 500).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

// POST /api/inventory/adjustments — Registrar ajuste (solo admin)
const postAdjustment = async (req, res) => {
  try {
    const { productId, quantityChange, notes } = req.body;
    const userId = req.user.sub;

    // Validaciones básicas
    if (!productId || quantityChange === undefined || quantityChange === null) {
      return res.status(400).json({
        success: false,
        message: 'Faltan datos: productId y quantityChange son obligatorios'
      });
    }

    if (typeof quantityChange !== 'number') {
      return res.status(400).json({
        success: false,
        message: 'quantityChange debe ser un número (positivo = entrada, negativo = salida)'
      });
    }

    const result = await inventoryService.createAdjustment({
      productId,
      quantityChange,
      notes,
      userId
    });

    return res.status(result.success ? 201 : (result.message.includes('stock negativo') ? 400 : 400)).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

// GET /api/inventory/movements — Historial de movimientos (solo admin)
const getMovements = async (req, res) => {
  try {
    const { productId, movementType } = req.query;
    const result = await inventoryService.getMovements(productId, movementType);
    return res.status(result.success ? 200 : 500).json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error en el servidor' });
  }
};

module.exports = {
  getInventory,
  postAdjustment,
  getMovements
};
