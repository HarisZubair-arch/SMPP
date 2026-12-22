// src/routes/otpRoutes.js
const express = require('express');
const router  = express.Router();
const otpController = require('../controllers/otpController');

// POST /api/otp/send    — Send OTP when verify screen opens
router.post('/send',   otpController.sendOtp);

// POST /api/otp/verify  — Verify button on OTP screens
router.post('/verify', otpController.verifyOtp);

// POST /api/otp/resend  — Resend Code button
router.post('/resend', otpController.resendOtp);

module.exports = router;