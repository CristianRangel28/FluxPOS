const express = require('express');
const { crear, listar, editar } = require('../controllers/products.controller');
const { authenticate, requireRole } = require('../middlewares/auth.middleware');

const router = express.Router();

// POST /api/products → Crear producto + stock inicial (solo admin)
router.post('/', authenticate, requireRole('admin'), crear);

// GET /api/products → Listar con filtros (usuario autenticado)
router.get('/', authenticate, listar);

// PATCH /api/products/:id → Editar nombre, categoría y precios (solo admin)
router.patch('/:id', authenticate, requireRole('admin'), editar);

module.exports = router;
