const express = require('express');
const router = express.Router();

const healthRoutes = require('./health.routes');
router.use('/health', healthRoutes);

const categoryRoutes = require('./categories.routes');
const productRoutes = require('./products.routes');
const purchaseRoutes = require('./purchases.routes');
const saleRoutes = require('./sales.routes');
const userRoutes = require('../modules/users/users.routes');
const customerRoutes = require('../modules/customers/customers.routes');
const supplierRoutes = require('../modules/suppliers/suppliers.routes');
const inventoryRoutes = require('../modules/inventory/inventory.routes');

router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/purchases', purchaseRoutes);
router.use('/sales', saleRoutes);
router.use('/users', userRoutes);
router.use('/customers', customerRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/inventory', inventoryRoutes);

module.exports = router;
