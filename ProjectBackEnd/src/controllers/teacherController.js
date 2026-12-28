// src/controllers/teacherController.js

// getPool = the open database connection, sql = the SQL data types (both come from config/db.js)
const { getPool, sql } = require('../config/db');

const teacherController = {

    // GET /api/teachers/profile/:user_id — TeacherProfile screen
    getTeacherProfile: async (req, res) => {
        try {
            // Get the shared database connection
            const pool = getPool();

            // Run the query and wait for SQL Server to answer
            const result = await pool.request()
                // req.params.user_id = the number in the URL. The app sends session.user.id (the id saved at login)
                .input('user_id', sql.Int, req.params.user_id)
                .query(`
          SELECT u.name, u.email, t.teacher_code, t.designation, t.phone
          FROM TEACHERS t
          JOIN USERS u ON t.user_id = u.id
          WHERE t.user_id = @user_id
        `);

            // No row = this user has no teacher profile, so answer 404 (not found)
            if (result.recordset.length === 0) {
                return res.status(404).json({ message: 'Teacher not found' });
            }

            // Send the first (only) row back to the app as JSON
            res.json(result.recordset[0]);

        } catch (err) {
            // Any crash (SQL error, wrong column name) ends up here as a 500
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    }
};

// Export so teacherRoutes.js can use it
module.exports = teacherController;