const { getPool, sql } = require('../config/db');

const authController = {
    login: async (req, res) => {
        try {
            const { email, password, role } = req.body;

            // Login request mein aane wala data check karne ke liye log
            console.log("-----------------------------------------");
            console.log("📥 Incoming Login Request Body:", req.body);
            console.log(`Email: "${email}", Password: "${password}", Role: "${role}"`);
            console.log("-----------------------------------------");

            // Email, password aur role teeno aana zaroori hai
            if (!email || !password || !role) {
                return res.status(400).json({ message: 'Email, password and role are required' });
            }

            const pool = getPool();

            // USERS table mein email (case-insensitive), password aur role match kar rahe hain
            const result = await pool.request()
                .input('email', sql.NVarChar, email)
                .input('password', sql.NVarChar, password)
                .input('role', sql.NVarChar, role)
                .query(`
          SELECT id, name, email, role
          FROM USERS
          WHERE LOWER(email) = LOWER(@email) 
            AND password = @password 
            AND role = @role
        `);

            console.log("📊 Database Query Records Found:", result.recordset.length);

            if (result.recordset.length === 0) {
                console.log("❌ Login Failed: No matching user found for email/password/role.");
                return res.status(401).json({ message: 'Invalid email, password or role' });
            }

            const user = result.recordset[0];
            console.log("✅ User Found in USERS table:", user);

            // Agar login karne wala student (ya alumni) hai to STUDENTS table se profile la rahe hain
            // Yahan status ('current' ya 'alumni') aur alumni ke career fields bhi fetch ho rahe hain
            if (role === 'student') {
                const studentResult = await pool.request()
                    .input('user_id', sql.Int, user.id)
                    .query(`
            SELECT id, arid_number, phone, program, semester,
                   department, section, gender, status, is_email_verified, is_phone_verified,
                   employment_status, technology_track
            FROM STUDENTS
            WHERE user_id = @user_id
          `);

                if (!studentResult.recordset[0]) {
                    console.log("❌ Student profile not found for user_id:", user.id);
                    return res.status(404).json({ message: 'Student profile not found' });
                }

                // Note: Alumni ko login se block nahi kiya jata; status session mein bheja jata hai
                // taake app mein alumni badge, career details aur edit options dikh sakein
                console.log("🎓 Student Profile Loaded Successfully (status:", studentResult.recordset[0].status, ")");
                return res.json({
                    message: 'Login successful',
                    user,
                    student: studentResult.recordset[0],
                });
            }

            // Agar login karne wala admin hai to ADMINS table se profile la rahe hain
            if (role === 'admin') {
                const adminResult = await pool.request()
                    .input('user_id', sql.Int, user.id)
                    .query('SELECT id, admin_code FROM ADMINS WHERE user_id = @user_id');

                if (!adminResult.recordset[0]) {
                    console.log("❌ Admin profile not found for user_id:", user.id);
                    return res.status(404).json({ message: 'Admin profile not found' });
                }

                console.log("🛡️ Admin Profile Loaded Successfully");
                return res.json({
                    message: 'Login successful',
                    user,
                    admin: adminResult.recordset[0],
                });
            }

            return res.status(400).json({ message: 'Invalid role' });

        } catch (err) {
            console.error("🔥 Server Error during login:", err.message);
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    }
};

module.exports = authController;