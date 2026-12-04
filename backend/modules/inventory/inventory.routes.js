const express = require('express');
const { getInventory, postAdjustment, getMovements } = require('./inventory.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

//  Criterio: Admin y Seller pueden consultar inventario
router.get('/', authenticate, getInventory);

//  Criterio: Solo Admin puede registrar ajustes
router.post('/adjustments', authenticate, requireRole('admin'), postAdjustment);

//  Criterio: Solo Admin puede ver historial completo
router.get('/movements', authenticate, requireRole('admin'), getMovements);

module.exports = router;
