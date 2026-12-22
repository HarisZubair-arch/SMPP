// src/routes/adminRoutes.js
const express = require('express');
const router  = express.Router();
const adminController = require('../controllers/adminController');

// GET /api/admin/profile/:user_id — AdminProfile screen
router.get('/profile/:user_id', adminController.getAdminProfile);

module.exports = router;