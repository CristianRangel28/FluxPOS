const express = require('express');
const router = express.Router();

const healthRoutes = require('./health.routes');
router.use('/health', healthRoutes);

// Módulos en desarrollo — NO BORRAR
router.use('/usuarios', (req, res) => {
  res.status(200).json({ mensaje: 'Módulo de Usuarios', estado: 'En desarrollo', ruta_base: '/api/usuarios' });
});
router.use('/productos', (req, res) => {
  res.status(200).json({ mensaje: 'Módulo de Productos', estado: 'En desarrollo', ruta_base: '/api/productos' });
});
router.use('/ventas', (req, res) => {
  res.status(200).json({ mensaje: 'Módulo de Ventas', estado: 'En desarrollo', ruta_base: '/api/ventas' });
});
router.use('/inventario', (req, res) => {
  res.status(200).json({ mensaje: 'Módulo de Inventario', estado: 'En desarrollo', ruta_base: '/api/inventario' });
});
router.use('/reportes', (req, res) => {
  res.status(200).json({ mensaje: 'Módulo de Reportes', estado: 'En desarrollo', ruta_base: '/api/reportes' });
});

// Catálogo — Tarea 6
const categoryRoutes = require('./categories.routes');
const productRoutes = require('./products.routes');
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);

// Usuarios, Clientes y Proveedores — Tarea 7
const userRoutes = require('../modules/users/users.routes');
const customerRoutes = require('../modules/customers/customers.routes');
const supplierRoutes = require('../modules/suppliers/suppliers.routes');

router.use('/users', userRoutes);
router.use('/customers', customerRoutes);
router.use('/suppliers', supplierRoutes);

module.exports = router;
