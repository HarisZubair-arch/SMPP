const { getPool, sql } = require('../config/db');

// Array ya JSON string ko safe array mein badalne ka helper
function parseTechArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [String(val)];
    } catch {
        return String(val).trim() ? [String(val).trim()] : [];
    }
}

// Program aur Department codes ko normalize karne ka helper (e.g. 'BSAI' / 'AI' -> 'AI')
function normalizeDeptCode(code) {
    if (!code) return '';
    const clean = String(code).trim().toUpperCase();
    if (clean === 'ALUMNI') return 'ALUMNI';
    const map = {
        BSAI: 'AI',
        AI: 'AI',
        BSCS: 'CS',
        CS: 'CS',
        BSSE: 'SE',
        SE: 'SE',
    };
    return map[clean] || clean;
}

// Department targets array ko clean aur normalized banane ka helper
function normalizeDeptTargets(rawTargets) {
    const list = parseTechArray(rawTargets);
    return Array.from(new Set(list.map(normalizeDeptCode).filter(Boolean)));
}

// Boolean / 0 / 1 / '1' ko SQL BIT (0 ya 1) mein badalne ka helper
function toBitFlag(val) {
    return val === true || val === 1 || val === '1' ? 1 : 0;
}

const noticeRequestController = {
    // POST /api/notice-requests — Student/user ki notice request save karta hai
    createRequest: async (req, res) => {
        try {
            const {
                student_id, title, category, description, image_url,
                department_mode = 'all', department_targets = [],
                semester_from, semester_to, gender = 'All', section,
                include_alumni = false,
                alumni_employment_status = null,
                alumni_technologies = [],
                exclude_current_student = false,
                target_audience = null,
            } = req.body;

            if (!student_id || !title || !category) {
                return res.status(400).json({ message: 'student_id, title and category are required.' });
            }

            const excludeStudentFlag = toBitFlag(exclude_current_student);

            // Agar exclude_current_student check hai (1) to alumni ke ilawa department, semester, gender aur section null/clear kar do
            const finalDeptMode = excludeStudentFlag ? 'all' : (['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all');
            const finalDeptTargets = excludeStudentFlag ? [] : normalizeDeptTargets(department_targets);
            const finalSemFrom = excludeStudentFlag ? null : (semester_from || null);
            const finalSemTo = excludeStudentFlag ? null : (semester_to || null);
            const finalGender = excludeStudentFlag ? 'All' : (gender || 'All');
            const finalSection = excludeStudentFlag ? null : (section ? section.trim() : null);

            const alumniFlag = toBitFlag(include_alumni);
            const empStatusValue = alumniFlag && alumni_employment_status ? alumni_employment_status : null;
            const techArray = alumniFlag ? parseTechArray(alumni_technologies) : [];
            const techJsonValue = alumniFlag ? JSON.stringify(techArray) : null;

            const targetAudienceJson = target_audience ? JSON.stringify(target_audience) : null;

            const pool = getPool();

            await pool.request()
                .input('student_id', sql.Int, student_id)
                .input('title', sql.NVarChar(150), title)
                .input('category', sql.NVarChar(50), category)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(500), image_url || null)
                .input('department_mode', sql.NVarChar(10), finalDeptMode)
                .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                .input('semester_from', sql.NVarChar(10), finalSemFrom)
                .input('semester_to', sql.NVarChar(10), finalSemTo)
                .input('gender', sql.NVarChar(20), finalGender)
                .input('section', sql.NVarChar(10), finalSection)
                .input('include_alumni', sql.Bit, alumniFlag)
                .input('alumni_employment_status', sql.NVarChar(50), empStatusValue)
                .input('alumni_technologies', sql.NVarChar(sql.MAX), techJsonValue)
                .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                .input('target_audience', sql.NVarChar(sql.MAX), targetAudienceJson)
                .query(`INSERT INTO NOTICE_REQUESTS
          (student_id, title, category, description, image_url, department_mode, department_targets, semester_from, semester_to, gender, section, include_alumni, alumni_employment_status, alumni_technologies, exclude_current_student, target_audience)
          VALUES (@student_id, @title, @category, @description, @image_url, @department_mode, @department_targets, @semester_from, @semester_to, @gender, @section, @include_alumni, @alumni_employment_status, @alumni_technologies, @exclude_current_student, @target_audience)`);

            res.status(201).json({ message: 'Notice request submitted. Waiting for admin approval.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not submit notice request.', error: err.message });
        }
    },

    // GET /api/notice-requests — Admin approval screen aur student ki rejected requests ke liye list laata hai
    getAllRequests: async (req, res) => {
        try {
            const pool = getPool();
            const request = pool.request();

            let query = `SELECT nr.*, u.name AS student_name, s.program, s.department, s.status AS student_status
        FROM NOTICE_REQUESTS nr
        LEFT JOIN STUDENTS s ON nr.student_id = s.id
        LEFT JOIN USERS u ON s.user_id = u.id
        WHERE 1=1`;

            if (req.query.status) {
                query += ' AND nr.status = @status';
                request.input('status', sql.NVarChar(20), req.query.status);
            }

            if (req.query.student_id) {
                query += ' AND nr.student_id = @student_id';
                request.input('student_id', sql.Int, parseInt(req.query.student_id, 10));
            }

            query += ' ORDER BY nr.id DESC';

            const result = await request.query(query);
            res.json(result.recordset);
        } catch (err) {
            console.error('getAllRequests error:', err.message);
            res.status(500).json({ message: 'Could not load notice requests.', error: err.message });
        }
    },

    // PUT /api/notice-requests/:id — Admin approve/reject kare to status + rejection_reason update aur approve par NOTICES mein insert
    updateRequestStatus: async (req, res) => {
        try {
            const { status, rejection_reason } = req.body;

            if (!['approved', 'rejected'].includes(status)) {
                return res.status(400).json({ message: 'Status must be approved or rejected.' });
            }

            const cleanReason = rejection_reason ? String(rejection_reason).trim() : '';
            if (status === 'rejected' && !cleanReason) {
                return res.status(400).json({ message: 'Rejection reason is required when rejecting a request.' });
            }

            const pool = getPool();

            const requestResult = await pool.request()
                .input('id', sql.Int, req.params.id)
                .query('SELECT * FROM NOTICE_REQUESTS WHERE id = @id');
            const noticeRequest = requestResult.recordset[0];

            if (!noticeRequest) {
                return res.status(404).json({ message: 'Notice request not found.' });
            }

            await pool.request()
                .input('status', sql.NVarChar(10), status)
                .input('rejection_reason', sql.NVarChar(sql.MAX), status === 'rejected' ? cleanReason : null)
                .input('id', sql.Int, req.params.id)
                .query('UPDATE NOTICE_REQUESTS SET status = @status, rejection_reason = @rejection_reason WHERE id = @id');

            if (status === 'approved') {
                const studentResult = await pool.request()
                    .input('id', sql.Int, noticeRequest.student_id)
                    .query('SELECT user_id FROM STUDENTS WHERE id = @id');

                if (!studentResult.recordset.length) {
                    return res.status(404).json({ message: 'Student not found.' });
                }

                const excludeStudentFlag = toBitFlag(noticeRequest.exclude_current_student);

                // Agar exclude_current_student check hai (1) to alumni ke ilawa department, semester, gender aur section null/clear kar do
                const finalDeptMode = excludeStudentFlag ? 'all' : (noticeRequest.department_mode || 'all');
                const finalDeptTargets = excludeStudentFlag ? [] : normalizeDeptTargets(noticeRequest.department_targets);
                const finalSemFrom = excludeStudentFlag ? null : (noticeRequest.semester_from || null);
                const finalSemTo = excludeStudentFlag ? null : (noticeRequest.semester_to || null);
                const finalGender = excludeStudentFlag ? 'All' : (noticeRequest.gender || 'All');
                const finalSection = excludeStudentFlag ? null : (noticeRequest.section || null);

                const alumniFlag = toBitFlag(noticeRequest.include_alumni);
                const empStatusValue = alumniFlag ? (noticeRequest.alumni_employment_status || null) : null;
                const techArray = alumniFlag ? parseTechArray(noticeRequest.alumni_technologies) : [];
                const techJsonValue = alumniFlag ? JSON.stringify(techArray) : null;

                await pool.request()
                    .input('posted_by', sql.Int, studentResult.recordset[0].user_id)
                    .input('title', sql.NVarChar(150), noticeRequest.title)
                    .input('category', sql.NVarChar(50), noticeRequest.category)
                    .input('description', sql.NVarChar(sql.MAX), noticeRequest.description || null)
                    .input('image_url', sql.NVarChar(500), noticeRequest.image_url || null)
                    .input('department_mode', sql.NVarChar(10), finalDeptMode)
                    .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                    .input('semester_from', sql.NVarChar(10), finalSemFrom)
                    .input('semester_to', sql.NVarChar(10), finalSemTo)
                    .input('gender', sql.NVarChar(20), finalGender)
                    .input('section', sql.NVarChar(10), finalSection)
                    .input('include_alumni', sql.Bit, alumniFlag)
                    .input('alumni_employment_status', sql.NVarChar(50), empStatusValue)
                    .input('alumni_technologies', sql.NVarChar(sql.MAX), techJsonValue)
                    .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                    .input('target_audience', sql.NVarChar(sql.MAX), noticeRequest.target_audience || null)
                    .query(`INSERT INTO NOTICES
            (posted_by, title, category, description, image_url, department_mode, department_targets, semester_from, semester_to, gender, section, include_alumni, alumni_employment_status, alumni_technologies, exclude_current_student, target_audience)
            VALUES (@posted_by, @title, @category, @description, @image_url, @department_mode, @department_targets, @semester_from, @semester_to, @gender, @section, @include_alumni, @alumni_employment_status, @alumni_technologies, @exclude_current_student, @target_audience)`);
            }

            res.json({ message: `Request ${status} successfully.` });
        } catch (err) {
            res.status(500).json({ message: 'Could not update notice request.', error: err.message });
        }
    },
};

module.exports = noticeRequestController;