// Load the database connection (getPool) and SQL data types (sql) from config/db.js
const { getPool, sql } = require('../config/db');

// ---------- HELPERS ----------

// Turns any value into an array. Example: '["BSCS","BSSE"]' becomes ["BSCS","BSSE"]
function parseArrayField(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [String(val)];
    } catch {
        return String(val).trim() ? [String(val).trim()] : [];
    }
}

// Pulls the number out of text. Example: "7th" becomes 7
function parseSemesterNum(semVal) {
    if (!semVal) return null;
    const match = String(semVal).match(/\d+/);
    return match ? parseInt(match[0], 10) : null;
}

// True if survey is closed manually or closes_at time has passed
function isSurveyClosed(survey) {
    if (survey.status === 'closed') return true;
    if (!survey.closes_at) return false;
    return new Date() >= new Date(survey.closes_at);
}

// Is the student's semester between "from" and "to"?
function semesterInRange(studentSemester, from, to) {
    if (!from && !to) return true;
    const studentNum = parseSemesterNum(studentSemester);
    const fromNum = parseSemesterNum(from);
    const toNum = parseSemesterNum(to || '8');
    if (studentNum === null || fromNum === null) return true;
    return studentNum >= fromNum && studentNum <= (toNum || 8);
}

// Can a student of this department see the survey?
function departmentCanSee(item, department) {
    const mode = item.department_mode || 'all';
    const targets = parseArrayField(item.department_targets).map((d) => String(d).trim().toLowerCase());
    if (mode === 'all' || (targets.length === 0 && mode !== 'include')) return true;
    if (!department) return mode === 'exclude';
    const dept = String(department).trim().toLowerCase();
    const selected = targets.includes(dept);
    return mode === 'exclude' ? !selected : selected;
}

// Checks section, gender, alumni, and student targeting
function audienceCanSee(item, query) {
    const { department, semester, section, gender, is_alumni, employment_status, technology } = query;
    const isAlumniUser = String(is_alumni) === 'true' || String(is_alumni) === '1';

    if (isAlumniUser && !item.include_alumni) return false;
    if (!isAlumniUser && item.exclude_current_student) return false;

    if (isAlumniUser) {
        if (item.alumni_employment_status && employment_status !== item.alumni_employment_status) {
            return false;
        }
        const techs = parseArrayField(item.alumni_technologies).map((t) => String(t).trim().toLowerCase());
        if (techs.length > 0 && (!technology || !techs.includes(String(technology).trim().toLowerCase()))) {
            return false;
        }
    }

    if (item.section && section && String(item.section).trim().toLowerCase() !== String(section).trim().toLowerCase()) {
        return false;
    }
    if (item.gender && item.gender !== 'All' && gender && String(item.gender).toLowerCase() !== String(gender).toLowerCase()) {
        return false;
    }

    return (
        departmentCanSee(item, department) &&
        semesterInRange(semester, item.semester_from, item.semester_to)
    );
}

// ---------- CONTROLLER ----------
const surveyController = {

    // POST /api/surveys  (admin-only creates a survey)
    create: async (req, res) => {
        try {
            const {
                title, description, image_url, closes_at,
                created_by, role, options,
                department_mode = 'all', department_targets = [],
                semester_from, semester_to, gender = 'All',
                section, include_alumni = false,
                alumni_employment_status, alumni_technologies = [],
                exclude_current_student = false,
            } = req.body;

            // Only admin can create surveys
            const userRole = String(req.user?.role || role || 'admin').toLowerCase();
            if (userRole !== 'admin') {
                return res.status(403).json({ message: 'Only admin can create surveys.' });
            }

            // Required checks: need a title, an admin id, and at least 2 options
            if (!title || !created_by || !Array.isArray(options) || options.length < 2) {
                return res.status(400).json({ message: 'title, created_by and at least 2 options are required.' });
            }

            const mode = ['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all';
            const pool = getPool();

            const inserted = await pool.request()
                .input('title', sql.NVarChar(150), title)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(sql.MAX), image_url || null)
                .input('closes_at', sql.DateTime2, closes_at ? new Date(closes_at) : null)
                .input('created_by', sql.Int, created_by)
                .input('status', sql.NVarChar(20), 'active')
                .input('department_mode', sql.NVarChar(10), mode)
                .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(parseArrayField(department_targets)))
                .input('semester_from', sql.NVarChar(10), semester_from || null)
                .input('semester_to', sql.NVarChar(10), semester_to || null)
                .input('gender', sql.NVarChar(20), gender || 'All')
                .input('section', sql.NVarChar(30), section || null)
                .input('include_alumni', sql.Bit, include_alumni ? 1 : 0)
                .input('alumni_employment_status', sql.NVarChar(60), alumni_employment_status || null)
                .input('alumni_technologies', sql.NVarChar(sql.MAX), JSON.stringify(parseArrayField(alumni_technologies)))
                .input('exclude_current_student', sql.Bit, exclude_current_student ? 1 : 0)
                .query(`INSERT INTO SURVEYS
                        (title, description, image_url, closes_at, created_by, status,
                         department_mode, department_targets, semester_from, semester_to, gender,
                         section, include_alumni, alumni_employment_status, alumni_technologies,
                         exclude_current_student)
                        OUTPUT INSERTED.id
                        VALUES (@title, @description, @image_url, @closes_at, @created_by, @status,
                                @department_mode, @department_targets, @semester_from, @semester_to, @gender,
                                @section, @include_alumni, @alumni_employment_status, @alumni_technologies,
                                @exclude_current_student)`);

            const surveyId = inserted.recordset[0].id;

            for (const text of options) {
                await pool.request()
                    .input('survey_id', sql.Int, surveyId)
                    .input('text', sql.NVarChar(200), String(text).trim())
                    .query('INSERT INTO SURVEY_OPTIONS (survey_id, option_text) VALUES (@survey_id, @text)');
            }

            res.status(201).json({ message: 'Survey created.', id: surveyId });
        } catch (err) {
            res.status(500).json({ message: 'Could not create survey.', error: err.message });
        }
    },

    // GET /api/surveys?department=BSCS&semester=5th&role=admin
    getAll: async (req, res) => {
        try {
            const pool = getPool();

            const surveysResult = await pool.request().query(
                "SELECT id, title, description, image_url, closes_at, created_by, status, " +
                "department_mode, department_targets, semester_from, semester_to, gender, " +
                "section, include_alumni, alumni_employment_status, alumni_technologies, " +
                "exclude_current_student, created_at " +
                "FROM SURVEYS WHERE status = 'active' ORDER BY created_at DESC"
            );

            const optionsResult = await pool.request().query(
                'SELECT id, survey_id, option_text FROM SURVEY_OPTIONS'
            );

            const surveys = surveysResult.recordset;
            const allOptions = optionsResult.recordset;

            const withOptions = surveys.map((s) => ({
                ...s,
                is_closed: isSurveyClosed(s),
                options: allOptions.filter((o) => o.survey_id === s.id),
            }));

            const isAdmin =
                String(req.query.role || req.user?.role || '').toLowerCase() === 'admin';

            // Admin ko saare active surveys dikhein; student/alumni ko audience filter
            const visible = isAdmin
                ? withOptions
                : withOptions.filter((s) => audienceCanSee(s, req.query));

            res.json(visible);
        } catch (err) {
            res.status(500).json({ message: 'Could not load surveys.', error: err.message });
        }
    },

    // POST /api/surveys/:id/vote  (user picks one option before closes_at)
    vote: async (req, res) => {
        try {
            const surveyId = req.params.id;
            const { option_id, user_id } = req.body;

            if (!option_id || !user_id) {
                return res.status(400).json({ message: 'option_id and user_id are required.' });
            }

            const pool = getPool();

            // Check option belongs to survey and read closes_at / status
            const check = await pool.request()
                .input('survey_id', sql.Int, surveyId)
                .input('option_id', sql.Int, option_id)
                .query(`SELECT s.status, s.closes_at
                        FROM SURVEY_OPTIONS o
                        JOIN SURVEYS s ON o.survey_id = s.id
                        WHERE o.id = @option_id AND o.survey_id = @survey_id`);

            if (check.recordset.length === 0) {
                return res.status(404).json({ message: 'Survey or option not found.' });
            }

            // After closes_at (or if closed), block voting
            if (isSurveyClosed(check.recordset[0])) {
                return res.status(403).json({
                    message: 'Survey is closed. You can only view results.',
                    is_closed: true,
                });
            }

            await pool.request()
                .input('survey_id', sql.Int, surveyId)
                .input('option_id', sql.Int, option_id)
                .input('user_id', sql.Int, user_id)
                .query('INSERT INTO SURVEY_VOTES (survey_id, option_id, user_id) VALUES (@survey_id, @option_id, @user_id)');

            res.status(201).json({ message: 'Vote saved.' });
        } catch (err) {
            if (err.number === 2627 || err.number === 2601) {
                return res.status(400).json({ message: 'You have already voted on this survey.' });
            }
            if (err.number === 547) {
                return res.status(400).json({ message: 'Invalid user.' });
            }
            res.status(500).json({ message: 'Could not save vote.', error: err.message });
        }
    },

    // GET /api/surveys/:id/results  (read-only counts & percentages)
    results: async (req, res) => {
        try {
            const surveyId = req.params.id;
            const pool = getPool();

            const surveyRes = await pool.request()
                .input('survey_id', sql.Int, surveyId)
                .query('SELECT id, title, description, image_url, status, closes_at FROM SURVEYS WHERE id = @survey_id');

            if (surveyRes.recordset.length === 0) {
                return res.status(404).json({ message: 'Survey not found.' });
            }

            const countsRes = await pool.request()
                .input('survey_id', sql.Int, surveyId)
                .query(`SELECT o.id AS option_id, o.option_text, COUNT(v.id) AS votes
                        FROM SURVEY_OPTIONS o
                        LEFT JOIN SURVEY_VOTES v
                          ON v.option_id = o.id AND v.survey_id = o.survey_id
                        WHERE o.survey_id = @survey_id
                        GROUP BY o.id, o.option_text
                        ORDER BY o.id`);

            const rows = countsRes.recordset;
            const totalVotes = rows.reduce((sum, r) => sum + Number(r.votes || 0), 0);

            const options = rows.map((r) => ({
                option_id: r.option_id,
                option_text: r.option_text,
                votes: Number(r.votes || 0),
                percentage: totalVotes > 0 ? Math.round((Number(r.votes || 0) / totalVotes) * 100) : 0,
            }));

            const survey = surveyRes.recordset[0];
            res.json({
                survey,
                is_closed: isSurveyClosed(survey),
                total_votes: totalVotes,
                options,
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not load results.', error: err.message });
        }
    },
};

module.exports = surveyController;