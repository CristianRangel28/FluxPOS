const express = require('express');
const { getAll, create, update, resetPassword, updateStatus } = require('./users.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, requireRole('admin'), getAll);
router.post('/', authenticate, requireRole('admin'), create);
router.patch('/:id', authenticate, requireRole('admin'), update);
router.post('/:id/reset-password', authenticate, requireRole('admin'), resetPassword);
router.patch('/:id/status', authenticate, requireRole('admin'), updateStatus);

module.exports = router;
