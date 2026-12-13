const express = require('express');
const { getAll, create } = require('./suppliers.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, requireRole('admin'), getAll);
router.post('/', authenticate, requireRole('admin'), create);

module.exports = router;
