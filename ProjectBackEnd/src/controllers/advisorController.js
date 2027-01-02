const { getPool, sql } = require('../config/db');

function normalizeDeptCode(code) {
    if (!code) return '';
    const clean = String(code).trim().toUpperCase();
    const map = { BSAI: 'AI', AI: 'AI', BSCS: 'CS', CS: 'CS', BSSE: 'SE', SE: 'SE' };
    return map[clean] || clean;
}

const advisorController = {
    // GET /api/advisors
    // Returns all section-advisor assignments with teacher info
    getAll: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request().query(`
        SELECT
          sa.id,
          sa.department,
          sa.semester,
          sa.section,
          sa.teacher_id,
          sa.assigned_by,
          sa.created_at,
          u.name AS teacher_name,
          u.email AS teacher_email
        FROM SECTION_ADVISORS sa
        LEFT JOIN USERS u ON sa.teacher_id = u.id
        ORDER BY sa.department, sa.semester, sa.section
      `);

            res.json(result.recordset);
        } catch (err) {
            console.error('GET /api/advisors error:', err);
            res.status(500).json({ message: 'Could not load advisor assignments.', error: err.message });
        }
    },

    // GET /api/advisors/teachers
    // Returns all teachers and flags those who are already assigned as an advisor
    getTeachers: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request().query(`
        SELECT
          u.id,
          u.name,
          u.email,
          sa.department AS assigned_department,
          sa.semester AS assigned_semester,
          sa.section AS assigned_section,
          CASE WHEN sa.id IS NOT NULL THEN 1 ELSE 0 END AS is_advisor
        FROM USERS u
        OUTER APPLY (
          SELECT TOP 1
            id,
            department,
            semester,
            section
          FROM SECTION_ADVISORS
          WHERE teacher_id = u.id
          ORDER BY created_at DESC, id DESC
        ) sa
        WHERE LOWER(u.role) = 'teacher'
        ORDER BY u.name ASC
      `);

            res.json(result.recordset);
        } catch (err) {
            console.error('GET /api/advisors/teachers error:', err);
            res.status(500).json({ message: 'Could not load teachers.', error: err.message });
        }
    },

    // PUT /api/advisors
    // Assigns or replaces the single advisor for (department, semester, section)
    assign: async (req, res) => {
        try {
            const { department, semester, section, teacher_id, assigned_by } = req.body;

            const dept = normalizeDeptCode(department);
            const sem = String(semester || '').trim();
            const sec = String(section || '').trim().toUpperCase();
            const teacherId = Number(teacher_id);
            const rawAssignedBy = assigned_by ?? req.user?.id ?? null;
            const assignedById =
                rawAssignedBy !== null && Number.isInteger(Number(rawAssignedBy)) && Number(rawAssignedBy) > 0
                    ? Number(rawAssignedBy)
                    : null;

            if (!dept || !sem || !sec || !Number.isInteger(teacherId) || teacherId <= 0) {
                return res.status(400).json({
                    message: 'department, semester, section, and a valid teacher_id are required.',
                });
            }

            const pool = getPool();

            // Verify teacher exists
            const teacherCheck = await pool.request()
                .input('teacher_id', sql.Int, teacherId)
                .query('SELECT id, name, role FROM USERS WHERE id = @teacher_id');

            if (teacherCheck.recordset.length === 0) {
                return res.status(404).json({ message: 'Teacher user not found.' });
            }

            // Prevent assigning a teacher who is already advisor for another section
            const alreadyAdvisor = await pool.request()
                .input('teacher_id', sql.Int, teacherId)
                .input('department', sql.NVarChar(30), dept)
                .input('semester', sql.NVarChar(20), sem)
                .input('section', sql.NVarChar(30), sec)
                .query(`
                    SELECT TOP 1 department, semester, section
                    FROM SECTION_ADVISORS
                    WHERE teacher_id = @teacher_id
                      AND NOT (department = @department AND semester = @semester AND section = @section)
                `);

            if (alreadyAdvisor.recordset.length > 0) {
                const ex = alreadyAdvisor.recordset[0];
                return res.status(409).json({
                    message: `This teacher is already advisor for ${ex.department} · ${ex.semester} · Sec ${ex.section}.`,
                });
            }

            const result = await pool.request()
                .input('department', sql.NVarChar(30), dept)
                .input('semester', sql.NVarChar(20), sem)
                .input('section', sql.NVarChar(30), sec)
                .input('teacher_id', sql.Int, teacherId)
                .input('assigned_by', sql.Int, assignedById)
                .query(`
          MERGE SECTION_ADVISORS AS target
          USING (SELECT @department AS department, @semester AS semester, @section AS section) AS src
            ON target.department = src.department
           AND target.semester = src.semester
           AND target.section = src.section
          WHEN MATCHED THEN
            UPDATE SET
              teacher_id = @teacher_id,
              assigned_by = COALESCE(@assigned_by, target.assigned_by)
          WHEN NOT MATCHED THEN
            INSERT (department, semester, section, teacher_id, assigned_by)
            VALUES (@department, @semester, @section, @teacher_id, @assigned_by)
          OUTPUT
            inserted.id,
            inserted.department,
            inserted.semester,
            inserted.section,
            inserted.teacher_id,
            inserted.assigned_by,
            inserted.created_at;
        `);

            res.json({
                message: 'Advisor assigned.',
                assignment: result.recordset[0],
            });
        } catch (err) {
            console.error('PUT /api/advisors error:', err);
            res.status(500).json({ message: 'Could not assign advisor.', error: err.message });
        }
    },

    // GET /api/advisors/my-section/:teacherId
    // Returns the assigned advisor section for a logged-in teacher (or null)
    getByTeacher: async (req, res) => {
        try {
            const teacherId = Number(req.params.teacherId);
            if (!Number.isInteger(teacherId) || teacherId <= 0) {
                return res.status(400).json({ message: 'Invalid teacherId.' });
            }

            const pool = getPool();
            const result = await pool.request()
                .input('teacher_id', sql.Int, teacherId)
                .query(`
          SELECT TOP 1
            id,
            department,
            semester,
            section,
            teacher_id,
            assigned_by,
            created_at
          FROM SECTION_ADVISORS
          WHERE teacher_id = @teacher_id
          ORDER BY created_at DESC, id DESC
        `);

            res.json({
                advisor_section: result.recordset[0] || null,
            });
        } catch (err) {
            console.error('GET /api/advisors/my-section error:', err);
            res.status(500).json({ message: 'Could not fetch advisor section.', error: err.message });
        }
    },
};

module.exports = advisorController;