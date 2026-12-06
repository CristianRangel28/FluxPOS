const express = require('express');
const { getInventory, postAdjustment, getMovements } = require('./inventory.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/movements', authenticate, requireRole('admin'), getMovements);
router.post('/adjustments', authenticate, requireRole('admin'), postAdjustment);
router.get('/', authenticate, requireRole('admin', 'seller'), getInventory);

module.exports = router;
