const express = require('express');
const router = express.Router();
const { authenticate, requireRole } = require('../middlewares/auth.middleware');
const { metodosPago, listar, obtenerPorId, crear } = require('../controllers/sales.controller');

router.get('/payment-methods', authenticate, requireRole('admin', 'seller'), metodosPago);
router.get('/', authenticate, requireRole('admin', 'seller'), listar);
router.get('/:id', authenticate, requireRole('admin', 'seller'), obtenerPorId);
router.post('/', authenticate, requireRole('admin', 'seller'), crear);

module.exports = router;
