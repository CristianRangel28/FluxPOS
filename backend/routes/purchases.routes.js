const express = require('express');
const { listar, obtenerPorId, crear } = require('../controllers/purchases.controller');
const { authenticate, requireRole } = require('../middlewares/auth.middleware');

const router = express.Router();

// Solo administradores
router.get('/', authenticate, requireRole('admin'), listar);
router.get('/:id', authenticate, requireRole('admin'), obtenerPorId);
router.post('/', authenticate, requireRole('admin'), crear);

module.exports = router;


