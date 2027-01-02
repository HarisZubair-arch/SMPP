const { getPool, sql } = require('../config/db');

// ---------- HELPERS ----------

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

function parseSemesterNum(semVal) {
    if (!semVal) return null;
    const match = String(semVal).match(/\d+/);
    return match ? parseInt(match[0], 10) : null;
}

function normalizeDeptCode(code) {
    if (!code) return '';
    const clean = String(code).trim().toUpperCase();
    const map = { BSAI: 'AI', AI: 'AI', BSCS: 'CS', CS: 'CS', BSSE: 'SE', SE: 'SE' };
    return map[clean] || clean;
}

// Returns null if empty/missing, NaN if non-numeric, otherwise finite number
function parseOptionalCgpa(val) {
    if (val === null || val === undefined || String(val).trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : NaN;
}

function isValidCgpaBound(val) {
    return val === null || (!Number.isNaN(val) && val >= 0 && val <= 4);
}

// Inclusive CGPA check; fails closed if a bound exists and viewer CGPA is missing/invalid
function cgpaMatchesRange(viewerCgpaRaw, minRaw, maxRaw) {
    const minParsed = parseOptionalCgpa(minRaw);
    const maxParsed = parseOptionalCgpa(maxRaw);
    const minBound = isValidCgpaBound(minParsed) ? minParsed : null;
    const maxBound = isValidCgpaBound(maxParsed) ? maxParsed : null;

    if (minBound === null && maxBound === null) return true;

    const viewerCgpa = parseOptionalCgpa(viewerCgpaRaw);
    if (viewerCgpa === null || Number.isNaN(viewerCgpa)) return false;

    if (minBound !== null && viewerCgpa < minBound) return false;
    if (maxBound !== null && viewerCgpa > maxBound) return false;
    return true;
}

function normalizeTargetAudience(targetAudience) {
    if (!Array.isArray(targetAudience) || targetAudience.length === 0) return null;

    const normalized = [];
    for (let i = 0; i < targetAudience.length; i++) {
        const g = targetAudience[i] || {};
        const minCgpa = parseOptionalCgpa(g.min_cgpa);
        const maxCgpa = parseOptionalCgpa(g.max_cgpa);

        if (!isValidCgpaBound(minCgpa) || !isValidCgpaBound(maxCgpa)) {
            return { error: `Group ${i + 1}: CGPA bounds must be between 0.00 and 4.00.` };
        }
        if (minCgpa !== null && maxCgpa !== null && minCgpa > maxCgpa) {
            return { error: `Group ${i + 1}: min_cgpa cannot be greater than max_cgpa.` };
        }

        normalized.push({
            departments: parseArrayField(g.departments),
            semesters: parseArrayField(g.semesters),
            sections: parseArrayField(g.sections),
            gender: g.gender || 'All',
            status: parseArrayField(g.status),
            employment_status: parseArrayField(g.employment_status),
            technologies: parseArrayField(g.technologies),
            min_cgpa: minCgpa,
            max_cgpa: maxCgpa,
        });
    }

    return { json: JSON.stringify(normalized) };
}

function isSurveyClosed(survey) {
    if (survey.status === 'closed') return true;
    if (!survey.closes_at) return false;
    return new Date() >= new Date(survey.closes_at);
}

function semesterInRange(studentSemester, from, to) {
    if (!from && !to) return true;
    const studentNum = parseSemesterNum(studentSemester);
    const fromNum = parseSemesterNum(from);
    const toNum = parseSemesterNum(to || '8');
    if (studentNum === null || fromNum === null) return true;
    return studentNum >= fromNum && studentNum <= (toNum || 8);
}

function departmentCanSee(item, department) {
    const mode = item.department_mode || 'all';
    const targets = parseArrayField(item.department_targets).map(normalizeDeptCode).filter(Boolean);
    if (mode === 'all' || (targets.length === 0 && mode !== 'include')) return true;
    if (!department) return mode === 'exclude';
    const selected = targets.includes(normalizeDeptCode(department));
    return mode === 'exclude' ? !selected : selected;
}

// Checks if a student/alumni matches ONE custom target_audience group (AND rules inside a group)
function matchesGroup(group, query) {
    const viewerStatus = query.status
        ? String(query.status).trim().toLowerCase()
        : (String(query.is_alumni) === 'true' || String(query.is_alumni) === '1' ? 'alumni' : 'current');
    const viewerTech = String(query.technology_track || query.technology || '').toLowerCase();

    if (group.departments?.length > 0) {
        const viewerDept = normalizeDeptCode(query.department);
        const allowed = group.departments.map(normalizeDeptCode);
        if (!viewerDept || !allowed.includes(viewerDept)) return false;
    }
    if (group.semesters?.length > 0) {
        const semNum = parseSemesterNum(query.semester);
        const allowed = group.semesters.map(parseSemesterNum);
        if (semNum === null || !allowed.includes(semNum)) return false;
    }
    if (group.sections?.length > 0) {
        const viewerSec = String(query.section || '').trim().toLowerCase();
        const found = group.sections.some((s) => viewerSec.includes(String(s).trim().toLowerCase()));
        if (!viewerSec || !found) return false;
    }
    if (group.gender && String(group.gender).toLowerCase() !== 'all') {
        const viewerGender = String(query.gender || '').trim().toLowerCase();
        if (!viewerGender || viewerGender !== String(group.gender).trim().toLowerCase()) return false;
    }
    if (!cgpaMatchesRange(query.cgpa, group.min_cgpa, group.max_cgpa)) return false;
    if (group.status?.length > 0) {
        const allowed = group.status.map((s) => String(s).trim().toLowerCase());
        if (!allowed.includes(viewerStatus)) return false;
    }
    if (group.employment_status?.length > 0) {
        const viewerEmp = String(query.employment_status || '').trim().toLowerCase();
        const allowed = group.employment_status.map((e) => String(e).trim().toLowerCase());
        if (!viewerEmp || !allowed.includes(viewerEmp)) return false;
    }
    if (group.technologies?.length > 0) {
        if (!group.technologies.some((t) => viewerTech.includes(String(t).trim().toLowerCase()))) return false;
    }
    return true;
}

function audienceCanSee(item, query) {
    // New multi-group filter (OR across groups)
    if (item.target_audience) {
        try {
            const groups = JSON.parse(item.target_audience);
            if (Array.isArray(groups) && groups.length > 0) {
                return groups.some((g) => matchesGroup(g, query));
            }
        } catch {
            // Fall back to old logic below if JSON is invalid
        }
    }

    const { department, semester, section, gender, status, is_alumni, employment_status, technology, technology_track, cgpa } = query;
    const isAlumniUser =
        String(status || '').toLowerCase() === 'alumni' ||
        String(is_alumni) === 'true' ||
        String(is_alumni) === '1';

    if (isAlumniUser && !item.include_alumni) return false;
    if (!isAlumniUser && item.exclude_current_student) return false;

    if (isAlumniUser) {
        if (item.alumni_employment_status && String(employment_status || '').toLowerCase() !== String(item.alumni_employment_status).toLowerCase()) {
            return false;
        }
        const techs = parseArrayField(item.alumni_technologies).map((t) => String(t).trim().toLowerCase());
        const viewerTech = String(technology_track || technology || '').trim().toLowerCase();
        if (techs.length > 0 && (!viewerTech || !techs.some((t) => viewerTech.includes(t)))) {
            return false;
        }
    }

    if (item.section && section && !String(section).trim().toLowerCase().includes(String(item.section).trim().toLowerCase())) {
        return false;
    }
    if (item.gender && item.gender !== 'All' && gender && String(item.gender).toLowerCase() !== String(gender).toLowerCase()) {
        return false;
    }
    if (!cgpaMatchesRange(cgpa, item.min_cgpa, item.max_cgpa)) {
        return false;
    }

    return departmentCanSee(item, department) && semesterInRange(semester, item.semester_from, item.semester_to);
}

// ---------- CONTROLLER ----------

const surveyController = {
    // POST /api/surveys
    create: async (req, res) => {
        try {
            const {
                title, description, image_url, closes_at,
                created_by, role, options,
                department_mode = 'all', department_targets = [],
                semester_from, semester_to, gender = 'All',
                section, min_cgpa = null, max_cgpa = null,
                include_alumni = false,
                alumni_employment_status, alumni_technologies = [],
                exclude_current_student = false,
                target_audience = null,
                advisor_only = false,
            } = req.body;

            const userRole = String(req.user?.role || role || 'admin').toLowerCase();
            if (userRole !== 'admin' && userRole !== 'teacher') {
                return res.status(403).json({ message: 'Only admin or teacher can create surveys.' });
            }

            if (!title || !created_by || !Array.isArray(options) || options.length < 2) {
                return res.status(400).json({ message: 'title, created_by and at least 2 options are required.' });
            }

            const pool = getPool();

            let mode = ['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all';
            let deptTargetsJson = JSON.stringify(parseArrayField(department_targets));
            let semFromVal = semester_from || null;
            let semToVal = semester_to || null;
            let genderVal = gender || 'All';
            let sectionVal = section || null;
            let includeAlumniFlag = include_alumni ? 1 : 0;
            let alumniEmpVal = alumni_employment_status || null;
            let alumniTechJson = JSON.stringify(parseArrayField(alumni_technologies));
            let excludeStudentFlag = exclude_current_student ? 1 : 0;

            let targetAudienceJson = null;
            let finalMinCgpa = null;
            let finalMaxCgpa = null;

            if (Boolean(advisor_only)) {
                if (userRole !== 'teacher') {
                    return res.status(403).json({ message: 'Only teachers can post advisor-section-only surveys.' });
                }

                const advisorRes = await pool.request()
                    .input('teacher_id', sql.Int, Number(created_by))
                    .query(`
                        SELECT TOP 1 department, semester, section
                        FROM SECTION_ADVISORS
                        WHERE teacher_id = @teacher_id
                        ORDER BY assigned_at DESC
                    `);

                const advisorSec = advisorRes.recordset[0];
                if (!advisorSec) {
                    return res.status(400).json({
                        message: 'You are not assigned as an advisor for any section.',
                    });
                }

                mode = 'all';
                deptTargetsJson = JSON.stringify([]);
                semFromVal = null;
                semToVal = null;
                genderVal = 'All';
                sectionVal = null;
                includeAlumniFlag = 0;
                alumniEmpVal = null;
                alumniTechJson = JSON.stringify([]);
                excludeStudentFlag = 0;
                finalMinCgpa = null;
                finalMaxCgpa = null;

                targetAudienceJson = JSON.stringify([
                    {
                        departments: [advisorSec.department],
                        semesters: [advisorSec.semester],
                        sections: [advisorSec.section],
                        gender: 'All',
                        status: ['current'],
                        employment_status: [],
                        technologies: [],
                        min_cgpa: null,
                        max_cgpa: null,
                    },
                ]);
            } else if (Array.isArray(target_audience) && target_audience.length > 0) {
                const normalized = normalizeTargetAudience(target_audience);
                if (normalized.error) {
                    return res.status(400).json({ message: normalized.error });
                }
                targetAudienceJson = normalized.json;
            } else {
                const parsedMin = parseOptionalCgpa(min_cgpa);
                const parsedMax = parseOptionalCgpa(max_cgpa);
                if (!isValidCgpaBound(parsedMin) || !isValidCgpaBound(parsedMax)) {
                    return res.status(400).json({ message: 'CGPA bounds must be between 0.00 and 4.00.' });
                }
                if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
                    return res.status(400).json({ message: 'min_cgpa cannot be greater than max_cgpa.' });
                }
                finalMinCgpa = parsedMin;
                finalMaxCgpa = parsedMax;
            }

            const inserted = await pool.request()
                .input('title', sql.NVarChar(150), title)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(sql.MAX), image_url || null)
                .input('closes_at', sql.DateTime2, closes_at ? new Date(closes_at) : null)
                .input('created_by', sql.Int, created_by)
                .input('status', sql.NVarChar(20), 'active')
                .input('department_mode', sql.NVarChar(10), mode)
                .input('department_targets', sql.NVarChar(sql.MAX), deptTargetsJson)
                .input('semester_from', sql.NVarChar(10), semFromVal)
                .input('semester_to', sql.NVarChar(10), semToVal)
                .input('gender', sql.NVarChar(20), genderVal)
                .input('section', sql.NVarChar(30), sectionVal)
                .input('min_cgpa', sql.Decimal(4, 2), finalMinCgpa)
                .input('max_cgpa', sql.Decimal(4, 2), finalMaxCgpa)
                .input('include_alumni', sql.Bit, includeAlumniFlag)
                .input('alumni_employment_status', sql.NVarChar(60), alumniEmpVal)
                .input('alumni_technologies', sql.NVarChar(sql.MAX), alumniTechJson)
                .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                .input('target_audience', sql.NVarChar(sql.MAX), targetAudienceJson)
                .query(`
                    INSERT INTO SURVEYS
                    (title, description, image_url, closes_at, created_by, status,
                     department_mode, department_targets, semester_from, semester_to, gender,
                     section, min_cgpa, max_cgpa, include_alumni, alumni_employment_status,
                     alumni_technologies, exclude_current_student, target_audience)
                    OUTPUT INSERTED.id
                    VALUES (@title, @description, @image_url, @closes_at, @created_by, @status,
                            @department_mode, @department_targets, @semester_from, @semester_to, @gender,
                            @section, @min_cgpa, @max_cgpa, @include_alumni, @alumni_employment_status,
                            @alumni_technologies, @exclude_current_student, @target_audience)
                `);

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

    // GET /api/surveys
    getAll: async (req, res) => {
        try {
            const pool = getPool();
            const surveysResult = await pool.request().query(
                "SELECT id, title, description, image_url, closes_at, created_by, status, " +
                "department_mode, department_targets, semester_from, semester_to, gender, " +
                "section, min_cgpa, max_cgpa, include_alumni, alumni_employment_status, " +
                "alumni_technologies, exclude_current_student, target_audience, created_at " +
                "FROM SURVEYS WHERE status = 'active' ORDER BY created_at DESC"
            );
            const optionsResult = await pool.request().query(
                'SELECT id, survey_id, option_text FROM SURVEY_OPTIONS'
            );

            const allOptions = optionsResult.recordset;
            const withOptions = surveysResult.recordset.map((s) => ({
                ...s,
                is_closed: isSurveyClosed(s),
                options: allOptions.filter((o) => o.survey_id === s.id),
            }));

            const viewerRole = String(req.query.role || req.user?.role || '').toLowerCase();
            const isStaff = viewerRole === 'admin' || viewerRole === 'teacher';
            const visible = isStaff ? withOptions : withOptions.filter((s) => audienceCanSee(s, req.query));

            res.json(visible);
        } catch (err) {
            res.status(500).json({ message: 'Could not load surveys.', error: err.message });
        }
    },

    // POST /api/surveys/:id/vote
    vote: async (req, res) => {
        try {
            const surveyId = req.params.id;
            const { option_id, user_id } = req.body;

            if (!option_id || !user_id) {
                return res.status(400).json({ message: 'option_id and user_id are required.' });
            }

            const pool = getPool();
            const check = await pool.request()
                .input('survey_id', sql.Int, surveyId)
                .input('option_id', sql.Int, option_id)
                .query(`
                    SELECT s.status, s.closes_at
                    FROM SURVEY_OPTIONS o
                    JOIN SURVEYS s ON o.survey_id = s.id
                    WHERE o.id = @option_id AND o.survey_id = @survey_id
                `);

            if (check.recordset.length === 0) {
                return res.status(404).json({ message: 'Survey or option not found.' });
            }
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

    // GET /api/surveys/:id/results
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
                .query(`
                    SELECT o.id AS option_id, o.option_text, COUNT(v.id) AS votes
                    FROM SURVEY_OPTIONS o
                    LEFT JOIN SURVEY_VOTES v
                      ON v.option_id = o.id AND v.survey_id = o.survey_id
                    WHERE o.survey_id = @survey_id
                    GROUP BY o.id, o.option_text
                    ORDER BY o.id
                `);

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