const express = require('express');
const router = express.Router();
const healthRoutes = require('./health.routes');
const userRoutes = require('../modules/users/users.routes');
const customerRoutes = require('../modules/customers/customers.routes');
const supplierRoutes = require('../modules/suppliers/suppliers.routes');

router.use('/health', healthRoutes);
router.use('/usuarios', userRoutes);
router.use('/customers', customerRoutes);
router.use('/suppliers', supplierRoutes);

module.exports = router;
