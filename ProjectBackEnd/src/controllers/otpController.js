// src/controllers/otpController.js
const { getPool, sql } = require('../config/db');

function generateOtp() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

const otpController = {

  // POST /api/otp/send — Verify Email / Phone screen opens
  sendOtp: async (req, res) => {
    try {
      const { user_id, otp_type } = req.body;

      if (!user_id || !otp_type) {
        return res.status(400).json({ message: 'user_id and otp_type are required' });
      }

      const otp_code  = generateOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      const pool = getPool();

      await pool.request()
        .input('user_id',    sql.Int,      user_id)
        .input('otp_code',   sql.NVarChar, otp_code)
        .input('otp_type',   sql.NVarChar, otp_type)
        .input('expires_at', sql.DateTime, expiresAt)
        .query(`
          INSERT INTO OTP_CODES (user_id, otp_code, otp_type, expires_at)
          VALUES (@user_id, @otp_code, @otp_type, @expires_at)
        `);

      res.json({
        message:  `OTP sent to your ${otp_type}`,
        otp_code,
      });

    } catch (err) {
      res.status(500).json({ message: 'Server error', error: err.message });
    }
  },

  // POST /api/otp/verify — Verify button on OTP screens
  verifyOtp: async (req, res) => {
    try {
      const { user_id, otp_code, otp_type } = req.body;

      if (!user_id || !otp_code || !otp_type) {
        return res.status(400).json({ message: 'user_id, otp_code and otp_type are required' });
      }

      const pool = getPool();

      const result = await pool.request()
        .input('user_id',  sql.Int,      user_id)
        .input('otp_code', sql.NVarChar, otp_code)
        .input('otp_type', sql.NVarChar, otp_type)
        .query(`
          SELECT id FROM OTP_CODES
          WHERE user_id  = @user_id
            AND otp_code = @otp_code
            AND otp_type = @otp_type
            AND is_used  = 0
            AND expires_at > GETDATE()
        `);

      if (result.recordset.length === 0) {
        return res.status(400).json({ message: 'Invalid or expired OTP code' });
      }

      const otp_id = result.recordset[0].id;

      await pool.request()
        .input('id', sql.Int, otp_id)
        .query('UPDATE OTP_CODES SET is_used = 1 WHERE id = @id');

      const column = otp_type === 'email' ? 'is_email_verified' : 'is_phone_verified';
      await pool.request()
        .input('user_id', sql.Int, user_id)
        .query(`UPDATE STUDENTS SET ${column} = 1 WHERE user_id = @user_id`);

      res.json({ message: `${otp_type} verified successfully` });

    } catch (err) {
      res.status(500).json({ message: 'Server error', error: err.message });
    }
  },

  // POST /api/otp/resend — Resend Code button
  resendOtp: async (req, res) => {
    try {
      const { user_id, otp_type } = req.body;

      if (!user_id || !otp_type) {
        return res.status(400).json({ message: 'user_id and otp_type are required' });
      }

      const otp_code  = generateOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      const pool = getPool();

      await pool.request()
        .input('user_id',  sql.Int,      user_id)
        .input('otp_type', sql.NVarChar, otp_type)
        .query(`
          UPDATE OTP_CODES SET is_used = 1
          WHERE user_id = @user_id AND otp_type = @otp_type AND is_used = 0
        `);

      await pool.request()
        .input('user_id',    sql.Int,      user_id)
        .input('otp_code',   sql.NVarChar, otp_code)
        .input('otp_type',   sql.NVarChar, otp_type)
        .input('expires_at', sql.DateTime, expiresAt)
        .query(`
          INSERT INTO OTP_CODES (user_id, otp_code, otp_type, expires_at)
          VALUES (@user_id, @otp_code, @otp_type, @expires_at)
        `);

      res.json({
        message:  `New OTP sent to your ${otp_type}`,
        otp_code,
      });

    } catch (err) {
      res.status(500).json({ message: 'Server error', error: err.message });
    }
  }
};

module.exports = otpController;