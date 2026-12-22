// src/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// POST /api/auth/login -> Email, password aur role verify karke user + role profile return karta hai
router.post('/login', authController.login);

module.exports = router;