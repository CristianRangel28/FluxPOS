const purchaseRoutes = require('./purchases.routes');


const express = require('express');
const router = express.Router();
const saleRoutes = require('./sales.routes');

const healthRoutes = require('./health.routes');
router.use('/health', healthRoutes);

router.use('/usuarios', (req, res) => {
  res.status(200).json({
    mensaje: 'Módulo de Usuarios',
    estado: 'En desarrollo',
    ruta_base: '/api/usuarios'
  });
});

router.use('/productos', (req, res) => {
  res.status(200).json({
    mensaje: 'Módulo de Productos',
    estado: 'En desarrollo',
    ruta_base: '/api/productos'
  });
});

router.use('/ventas', (req, res) => {
  res.status(200).json({
    mensaje: 'Módulo de Ventas',
    estado: 'En desarrollo',
    ruta_base: '/api/ventas'
  });
});

router.use('/inventario', (req, res) => {
  res.status(200).json({
    mensaje: 'Módulo de Inventario',
    estado: 'En desarrollo',
    ruta_base: '/api/inventario'
  });
});

router.use('/reportes', (req, res) => {
  res.status(200).json({
    mensaje: 'Módulo de Reportes',
    estado: 'En desarrollo',
    ruta_base: '/api/reportes'
  });
});


const express = require('express');
const router = express.Router();
const categoryRoutes = require('./categories.routes');
const productRoutes = require('./products.routes');
const purchaseRoutes = require('./purchases.routes');
const saleRoutes = require('./sales.routes');  // ← nueva línea

router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/purchases', purchaseRoutes);
router.use('/sales', saleRoutes);  // ← nueva línea

module.exports = router;


