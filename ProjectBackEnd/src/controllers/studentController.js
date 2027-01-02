const { getPool, sql } = require('../config/db');

// Kisi aik student ke enrolled courses laane ka simple helper
async function getStudentCourses(pool, studentId) {
    const result = await pool.request()
        .input('student_id', sql.Int, studentId)
        .query(`
            SELECT c.id, c.code, c.title, sc.enrolled_at
            FROM STUDENT_COURSES sc
            JOIN COURSES c ON sc.course_id = c.id
            WHERE sc.student_id = @student_id
            ORDER BY c.code
        `);

    return result.recordset;
}

const studentController = {

    // GET /api/students
    getAllStudents: async (req, res) => {
        try {
            const { program, search, gender, section } = req.query;
            const pool = getPool();
            const request = pool.request();

            let query = `
                SELECT s.id, s.arid_number, s.program, s.semester,
                       s.status, s.department, s.gender, s.section,
                       s.cgpa,
                       s.employment_status, s.technology_track,
                       u.name, u.email
                FROM STUDENTS s
                JOIN USERS u ON s.user_id = u.id
                WHERE 1=1
            `;

            if (program && program !== 'All Programs') {
                if (program === 'ALUMNI') {
                    query += " AND s.status = 'alumni'";
                } else {
                    query += ' AND s.program = @program';
                    request.input('program', sql.NVarChar, program);
                }
            }

            if (search) {
                query += ' AND (u.name LIKE @search OR s.arid_number LIKE @search OR s.technology_track LIKE @search)';
                request.input('search', sql.NVarChar, `%${search}%`);
            }

            if (gender && gender.trim() !== '' && gender !== 'All') {
                query += ' AND s.gender = @gender';
                request.input('gender', sql.NVarChar, gender);
            }

            if (section && section.trim() !== '') {
                query += ' AND s.section = @section';
                request.input('section', sql.NVarChar, section);
            }

            query += ' ORDER BY u.name';

            const result = await request.query(query);
            const students = result.recordset;

            // Har student ke courses attach kar rahe hain
            for (const student of students) {
                student.courses = await getStudentCourses(pool, student.id);
            }

            res.json(students);
        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    },

    // GET /api/students/:id
    getStudentById: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request()
                .input('id', sql.Int, req.params.id)
                .query(`
                    SELECT s.id, s.arid_number, s.phone, s.program, s.semester,
                           s.status, s.department, s.gender, s.section,
                           s.cgpa,
                           s.is_email_verified, s.is_phone_verified,
                           s.employment_status, s.technology_track,
                           u.name, u.email
                    FROM STUDENTS s
                    JOIN USERS u ON s.user_id = u.id
                    WHERE s.id = @id
                `);

            if (!result.recordset.length) {
                return res.status(404).json({ message: 'Student not found' });
            }

            const student = result.recordset[0];
            student.courses = await getStudentCourses(pool, student.id);

            res.json(student);
        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    },

    // GET /api/students/profile/:user_id
    getStudentByUserId: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request()
                .input('user_id', sql.Int, req.params.user_id)
                .query(`
                    SELECT s.id, s.arid_number, s.phone, s.program, s.semester,
                           s.status, s.department, s.gender, s.section,
                           s.cgpa,
                           s.is_email_verified, s.is_phone_verified,
                           s.employment_status, s.technology_track,
                           u.name, u.email
                    FROM STUDENTS s
                    JOIN USERS u ON s.user_id = u.id
                    WHERE s.user_id = @user_id
                `);

            if (!result.recordset.length) {
                return res.status(404).json({ message: 'Student not found' });
            }

            const student = result.recordset[0];
            student.courses = await getStudentCourses(pool, student.id);

            res.json(student);
        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    },

    // PUT /api/students/:id
    updateStudent: async (req, res) => {
        try {
            const { email, phone, employment_status, technology_track } = req.body;
            const pool = getPool();

            const studentResult = await pool.request()
                .input('id', sql.Int, req.params.id)
                .query('SELECT user_id FROM STUDENTS WHERE id = @id');

            if (!studentResult.recordset.length) {
                return res.status(404).json({ message: 'Student not found' });
            }

            const user_id = studentResult.recordset[0].user_id;

            if (email) {
                await pool.request()
                    .input('email', sql.NVarChar, email)
                    .input('user_id', sql.Int, user_id)
                    .query('UPDATE USERS SET email = @email WHERE id = @user_id');
            }

            if (phone !== undefined) {
                await pool.request()
                    .input('phone', sql.NVarChar, phone)
                    .input('id', sql.Int, req.params.id)
                    .query('UPDATE STUDENTS SET phone = @phone WHERE id = @id');
            }

            if (employment_status !== undefined) {
                await pool.request()
                    .input('employment_status', sql.NVarChar, employment_status)
                    .input('id', sql.Int, req.params.id)
                    .query('UPDATE STUDENTS SET employment_status = @employment_status WHERE id = @id');
            }

            if (technology_track !== undefined) {
                const techValue = Array.isArray(technology_track)
                    ? JSON.stringify(technology_track)
                    : technology_track;

                await pool.request()
                    .input('technology_track', sql.NVarChar(sql.MAX), techValue)
                    .input('id', sql.Int, req.params.id)
                    .query('UPDATE STUDENTS SET technology_track = @technology_track WHERE id = @id');
            }

            res.json({ message: 'Profile updated successfully' });
        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    }
};

module.exports = studentController;