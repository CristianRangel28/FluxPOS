const express = require('express');
const { getAll, create, update, resetPassword, updateStatus } = require('./users.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/', getAll);
router.post('/', create);
router.patch('/:id', update);
router.post('/:id/reset-password', resetPassword);
router.patch('/:id/status', updateStatus);

module.exports = router;
