const express = require('express');
const { getAll, create } = require('./customers.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, requireRole('admin', 'seller'), getAll);
router.post('/', authenticate, requireRole('admin', 'seller'), create);

module.exports = router;
