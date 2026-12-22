// src/controllers/adminController.js
const { getPool, sql } = require('../config/db');

const adminController = {

  // GET /api/admin/profile/:user_id — AdminProfile screen
  getAdminProfile: async (req, res) => {
    try {
      const pool   = getPool();
      const result = await pool.request()
        .input('user_id', sql.Int, req.params.user_id)
        .query(`
          SELECT u.name, u.email, a.admin_code
          FROM ADMINS a
          JOIN USERS u ON a.user_id = u.id
          WHERE a.user_id = @user_id
        `);

      if (result.recordset.length === 0) {
        return res.status(404).json({ message: 'Admin not found' });
      }

      res.json(result.recordset[0]);

    } catch (err) {
      res.status(500).json({ message: 'Server error', error: err.message });
    }
  }
};

module.exports = adminController;