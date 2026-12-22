const { getPool, sql } = require('../config/db');

function parseCourseIds(val) {
    if (!val) return [];
    let arr = val;
    if (typeof val === 'string') {
        try {
            arr = JSON.parse(val);
        } catch {
            arr = val.split(',');
        }
    }
    if (!Array.isArray(arr)) return [];
    return [...new Set(arr.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
}

const courseController = {
    // Population selection modal ke liye DB se saare courses
    getAllCourses: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request().query(`
                SELECT id, code, title
                FROM COURSES
                ORDER BY code ASC
            `);
            res.json(result.recordset);
        } catch (err) {
            res.status(500).json({ message: 'Could not load courses.', error: err.message });
        }
    },

    // Student directory profile ke liye kisi aik student ke enrolled courses
    getStudentCourses: async (req, res) => {
        try {
            const studentId = Number(req.params.studentId);
            if (!Number.isInteger(studentId) || studentId <= 0) {
                return res.status(400).json({ message: 'Invalid studentId.' });
            }

            const pool = getPool();
            const result = await pool.request()
                .input('student_id', sql.Int, studentId)
                .query(`
                    SELECT c.id, c.code, c.title, sc.enrolled_at
                    FROM STUDENT_COURSES sc
                    INNER JOIN COURSES c ON sc.course_id = c.id
                    WHERE sc.student_id = @student_id
                    ORDER BY c.code ASC
                `);

            res.json(result.recordset);
        } catch (err) {
            res.status(500).json({ message: 'Could not load student courses.', error: err.message });
        }
    },

    // Student ko multiple courses mein enroll karna (duplicate skip)
    enrollStudentCourses: async (req, res) => {
        try {
            const studentId = Number(req.params.studentId);
            const courseIds = parseCourseIds(req.body.course_ids);

            if (!Number.isInteger(studentId) || studentId <= 0) {
                return res.status(400).json({ message: 'Invalid studentId.' });
            }
            if (!courseIds.length) {
                return res.status(400).json({ message: 'course_ids array is required.' });
            }

            const pool = getPool();

            for (const courseId of courseIds) {
                await pool.request()
                    .input('student_id', sql.Int, studentId)
                    .input('course_id', sql.Int, courseId)
                    .query(`
                        IF NOT EXISTS (
                            SELECT 1
                            FROM STUDENT_COURSES
                            WHERE student_id = @student_id AND course_id = @course_id
                        )
                        BEGIN
                            INSERT INTO STUDENT_COURSES (student_id, course_id)
                            VALUES (@student_id, @course_id)
                        END
                    `);
            }

            res.status(201).json({ message: 'Courses enrolled successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not enroll student in courses.', error: err.message });
        }
    },
};

module.exports = courseController;