const { getPool, sql } = require('../config/db');

const MAX_PINNED_NOTICES = 4;

// ---------- HELPERS ----------

function toBitFlag(val) {
    return val === true || val === 1 || val === '1' ? 1 : 0;
}

function normalizeAlertBefore(val) {
    if (!val) return 'none';
    const clean = String(val).trim().toLowerCase();
    return ['none', '1_day', '1_week'].includes(clean) ? clean : 'none';
}

function parseDateTimeValue(val) {
    if (!val) return null;
    if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
    const str = String(val).trim();
    if (!str) return null;
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (dateOnlyMatch) {
        const d = new Date(`${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}T00:00:00.000Z`);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
}

function parseDateOnlyValue(val) {
    const d = parseDateTimeValue(val);
    if (!d) return null;
    const isoDate = d.toISOString().slice(0, 10);
    return new Date(`${isoDate}T00:00:00.000Z`);
}

function computeAlertAtFromDeadline(deadlineDate, alertBefore) {
    const d = parseDateTimeValue(deadlineDate);
    const mode = normalizeAlertBefore(alertBefore);
    if (!d || mode === 'none') return null;
    const days = mode === '1_week' ? 7 : 1;
    return new Date(d.getTime() - days * 24 * 60 * 60 * 1000);
}

function parseSemesterNum(semVal) {
    if (!semVal) return null;
    const match = String(semVal).match(/\d+/);
    return match ? parseInt(match[0], 10) : null;
}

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

function normalizeFeedbackQuestions(val) {
    const list = parseArrayField(val)
        .map((q) => (typeof q === 'string' ? q.trim() : String(q?.question || q || '').trim()))
        .filter(Boolean)
        .slice(0, 3);
    return list;
}

function extractBatchCode(aridNumber) {
    if (!aridNumber) return null;
    const match = String(aridNumber).trim().match(/^(\d{2})-/);
    return match ? match[1] : null;
}

function parseCgpaValue(val) {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
}

function validateCgpaBounds(minCgpa, maxCgpa, label = '') {
    const prefix = label ? `${label}: ` : '';
    if (minCgpa !== null && (minCgpa < 0 || minCgpa > 4)) {
        return `${prefix}min_cgpa must be between 0.00 and 4.00.`;
    }
    if (maxCgpa !== null && (maxCgpa < 0 || maxCgpa > 4)) {
        return `${prefix}max_cgpa must be between 0.00 and 4.00.`;
    }
    if (minCgpa !== null && maxCgpa !== null && minCgpa > maxCgpa) {
        return `${prefix}min_cgpa cannot be greater than max_cgpa.`;
    }
    return null;
}

function normalizeTargetAudience(targetAudience) {
    if (!targetAudience) return { json: null, error: null };

    const rawGroups = parseArrayField(targetAudience);
    const normalizedGroups = [];
    for (let i = 0; i < rawGroups.length; i++) {
        const g = rawGroups[i] && typeof rawGroups[i] === 'object' ? rawGroups[i] : {};
        const gMin = parseCgpaValue(g.min_cgpa);
        const gMax = parseCgpaValue(g.max_cgpa);
        const gErr = validateCgpaBounds(gMin, gMax, `Group ${i + 1}`);
        if (gErr) {
            return { json: null, error: gErr };
        }
        normalizedGroups.push({
            ...g,
            min_cgpa: gMin,
            max_cgpa: gMax,
        });
    }

    return {
        json: normalizedGroups.length > 0 ? JSON.stringify(normalizedGroups) : null,
        error: null,
    };
}

function normalizeDeptCode(code) {
    if (!code) return '';
    const clean = String(code).trim().toUpperCase();
    const map = { BSAI: 'AI', AI: 'AI', BSCS: 'CS', CS: 'CS', BSSE: 'SE', SE: 'SE' };
    return map[clean] || clean;
}

function semesterInRange(studentSemester, from, to) {
    if (!from && !to) return true;
    const studentNum = parseSemesterNum(studentSemester);
    const fromNum = parseSemesterNum(from);
    const toNum = parseSemesterNum(to || '8');
    if (studentNum === null || fromNum === null) return true;
    return studentNum >= fromNum && studentNum <= (toNum || 8);
}

function cgpaInRange(viewerCgpaRaw, minCgpaRaw, maxCgpaRaw) {
    const minCgpa = parseCgpaValue(minCgpaRaw);
    const maxCgpa = parseCgpaValue(maxCgpaRaw);
    if (minCgpa === null && maxCgpa === null) return true;

    const viewerCgpa = parseCgpaValue(viewerCgpaRaw);
    if (viewerCgpa === null) return false;
    if (minCgpa !== null && viewerCgpa < minCgpa) return false;
    if (maxCgpa !== null && viewerCgpa > maxCgpa) return false;
    return true;
}

function courseCanSeeNotice(notice, viewerCourseIdsRaw) {
    const targetCourses = parseArrayField(notice.course_targets)
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0);
    if (targetCourses.length === 0) return true;

    const viewerCourses = parseArrayField(viewerCourseIdsRaw)
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0);
    return viewerCourses.length > 0 && targetCourses.some((id) => viewerCourses.includes(id));
}

function departmentCanSeeNotice(notice, department) {
    const mode = notice.department_mode || 'all';
    const targets = parseArrayField(notice.department_targets).map(normalizeDeptCode).filter(Boolean);
    if (mode === 'all') return true;

    const viewerDept = normalizeDeptCode(department);
    if (mode === 'include') return Boolean(viewerDept) && targets.length > 0 && targets.includes(viewerDept);
    if (mode === 'exclude') return targets.length === 0 ? true : Boolean(viewerDept) && !targets.includes(viewerDept);
    return true;
}

function batchCanSeeNotice(notice, aridNumber, batch) {
    const targets = parseArrayField(notice.batch_targets)
        .map((b) => String(b).trim())
        .filter(Boolean);
    if (targets.length === 0) return true;

    const viewerBatch = String(batch || extractBatchCode(aridNumber) || '').trim();
    return Boolean(viewerBatch) && targets.includes(viewerBatch);
}

function studentTechCanSeeNotice(notice, viewerTechRaw) {
    const noticeTechs = parseArrayField(notice.student_technologies)
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean);
    if (noticeTechs.length === 0) return true;

    const viewerTechs = parseArrayField(viewerTechRaw)
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean);
    if (viewerTechs.length === 0) return false;

    return noticeTechs.some((nt) =>
        viewerTechs.some((vt) => vt === nt || vt.includes(nt) || nt.includes(vt))
    );
}

function studentCanSeeNotice(notice, studentGender, studentSection) {
    if (notice.gender && notice.gender !== 'All') {
        if (!studentGender || notice.gender.toLowerCase() !== studentGender.toLowerCase()) return false;
    }
    if (notice.section && notice.section.trim() !== '') {
        if (!studentSection || !studentSection.toLowerCase().includes(notice.section.toLowerCase().trim())) return false;
    }
    return true;
}

function alumniCanSeeNotice(notice, department, employmentStatus, studentTechRaw, cgpa) {
    if (!Boolean(notice.include_alumni)) return false;
    if (!departmentCanSeeNotice(notice, department)) return false;
    if (!cgpaInRange(cgpa, notice.min_cgpa, notice.max_cgpa)) return false;

    const targetEmp = notice.alumni_employment_status;
    if (targetEmp && targetEmp !== 'All' && targetEmp.trim() !== '') {
        if (!employmentStatus || employmentStatus.toLowerCase() !== targetEmp.toLowerCase()) return false;
    }

    const noticeTechs = parseArrayField(notice.alumni_technologies);
    if (noticeTechs.length > 0) {
        const alumniTechs = parseArrayField(studentTechRaw).map((t) => String(t).toLowerCase());
        if (!noticeTechs.some((t) => alumniTechs.includes(String(t).toLowerCase()))) return false;
    }

    return true;
}

function matchesGroup(group, viewer) {
    const departments = parseArrayField(group.departments);
    if (departments.length > 0) {
        const viewerDept = normalizeDeptCode(viewer.department);
        const allowed = departments.map(normalizeDeptCode);
        if (!viewerDept || !allowed.includes(viewerDept)) return false;
    }

    const batches = parseArrayField(group.batches);
    if (batches.length > 0) {
        const viewerBatch = String(viewer.batch || extractBatchCode(viewer.arid_number) || '').trim();
        const allowed = batches.map((b) => String(b).trim());
        if (!viewerBatch || !allowed.includes(viewerBatch)) return false;
    }

    const semesters = parseArrayField(group.semesters);
    if (semesters.length > 0) {
        const semNum = parseSemesterNum(viewer.semester);
        const allowed = semesters.map(parseSemesterNum);
        if (semNum === null || !allowed.includes(semNum)) return false;
    }

    const sections = parseArrayField(group.sections);
    if (sections.length > 0) {
        const viewerSec = String(viewer.section || '').trim().toLowerCase();
        const found = sections.some((s) => viewerSec.includes(String(s).trim().toLowerCase()));
        if (!viewerSec || !found) return false;
    }

    if (group.gender && String(group.gender).toLowerCase() !== 'all') {
        const viewerGender = String(viewer.gender || '').trim().toLowerCase();
        if (!viewerGender || viewerGender !== String(group.gender).trim().toLowerCase()) return false;
    }

    const statuses = parseArrayField(group.status);
    if (statuses.length > 0) {
        const viewerStatus = String(viewer.status || 'current').trim().toLowerCase();
        const allowed = statuses.map((s) => String(s).trim().toLowerCase());
        if (!allowed.includes(viewerStatus)) return false;
    }

    const employmentStatuses = parseArrayField(group.employment_status);
    if (employmentStatuses.length > 0) {
        const viewerEmp = String(viewer.employment_status || '').trim().toLowerCase();
        const allowed = employmentStatuses.map((e) => String(e).trim().toLowerCase());
        if (!viewerEmp || !allowed.includes(viewerEmp)) return false;
    }

    const technologies = parseArrayField(group.technologies);
    if (technologies.length > 0) {
        const viewerTechs = parseArrayField(viewer.technology_track).map((t) => String(t).trim().toLowerCase());
        const matched = technologies.some((t) => {
            const target = String(t).trim().toLowerCase();
            return viewerTechs.some((vt) => vt === target || vt.includes(target) || target.includes(vt));
        });
        if (!matched) return false;
    }

    if (!cgpaInRange(viewer.cgpa, group.min_cgpa, group.max_cgpa)) return false;
    return true;
}

function viewerMatchesNotice(notice, viewer) {
    const { audience, status, department, semester, gender, section, employment_status, technology_track, arid_number, batch, course_ids, cgpa } = viewer;
    const isStudentOrAlumni = audience === 'student' || status === 'alumni';
    if (!isStudentOrAlumni) return true;

    if (notice.target_audience) {
        const groups = parseArrayField(notice.target_audience);
        if (groups.length > 0 && typeof groups[0] === 'object') {
            return groups.some((g) => matchesGroup(g, viewer));
        }
    }

    if (status === 'alumni') {
        return alumniCanSeeNotice(notice, department, employment_status, technology_track, cgpa);
    }

    if (Boolean(notice.exclude_current_student)) return false;
    if (!departmentCanSeeNotice(notice, department)) return false;
    if (!batchCanSeeNotice(notice, arid_number, batch)) return false;
    if (semester && !semesterInRange(semester, notice.semester_from, notice.semester_to)) return false;
    if (!studentTechCanSeeNotice(notice, technology_track)) return false;
    if (audience === 'student' && (gender || section) && !studentCanSeeNotice(notice, gender, section)) return false;
    if (!cgpaInRange(cgpa, notice.min_cgpa, notice.max_cgpa)) return false;
    if (course_ids && !courseCanSeeNotice(notice, course_ids)) return false;

    return true;
}

function formatNoticeRow(row) {
    return {
        ...row,
        feedback_enabled: toBitFlag(row.feedback_enabled) === 1,
        feedback_questions: normalizeFeedbackQuestions(row.feedback_questions),
    };
}

async function getActivePinnedCount(pool, excludeNoticeId = null) {
    const request = pool.request();
    let query = `
        SELECT COUNT(*) AS total
        FROM NOTICES
        WHERE status = 'active'
          AND is_pinned = 1
          AND (expires_at IS NULL OR expires_at > SYSUTCDATETIME())
    `;
    if (excludeNoticeId) {
        query += ' AND id <> @excludeId';
        request.input('excludeId', sql.Int, excludeNoticeId);
    }
    const result = await request.query(query);
    return Number(result.recordset[0]?.total || 0);
}

async function cleanupExpiredNotices() {
    const pool = getPool();
    const res = await pool.request().query(`
        DELETE FROM dbo.NOTICES
        WHERE expires_at IS NOT NULL AND expires_at <= SYSUTCDATETIME()
    `);
    return Number(res.rowsAffected?.[0] || 0);
}

async function resolveCallerRole(pool, req, source) {
    const tokenRole = String(req.user?.role || '').trim().toLowerCase();
    if (tokenRole) return tokenRole;

    const suppliedRole = String(source?.role ?? source?.reviewer_role ?? '').trim().toLowerCase();
    if (suppliedRole) return suppliedRole;

    const callerId = Number(req.user?.id ?? source?.user_id ?? source?.reviewer_id);
    if (Number.isInteger(callerId) && callerId > 0) {
        const res = await pool.request()
            .input('id', sql.Int, callerId)
            .query('SELECT role FROM USERS WHERE id = @id');
        return String(res.recordset[0]?.role || '').trim().toLowerCase();
    }
    return '';
}

// ---------- CONTROLLER ----------

const noticeController = {
    cleanupExpiredNotices,

    getAllNotices: async (req, res) => {
        try {
            const {
                category,
                search,
                limit,
                department,
                semester,
                audience,
                gender,
                section,
                status,
                employment_status,
                technology_track,
                arid_number,
                batch,
                course_ids,
                cgpa,
            } = req.query;

            const pool = getPool();
            const request = pool.request();
            let where = "WHERE n.status = 'active' AND (n.expires_at IS NULL OR n.expires_at > SYSUTCDATETIME())";

            if (category) {
                where += ' AND n.category = @category';
                request.input('category', sql.NVarChar, category);
            }
            if (search) {
                where += ' AND (n.title LIKE @search OR n.description LIKE @search)';
                request.input('search', sql.NVarChar, `%${search}%`);
            }

            const result = await request.query(`
                SELECT n.id, n.posted_by, n.title, n.category, n.description, n.image_url,
                       n.department_mode, n.department_targets, n.batch_targets, n.course_targets,
                       n.semester_from, n.semester_to, n.gender, n.section, n.min_cgpa, n.max_cgpa,
                       n.include_alumni, n.alumni_employment_status, n.alumni_technologies,
                       n.student_technologies, n.exclude_current_student, n.target_audience,
                       n.comments_disabled, n.is_pinned, n.pinned_at,
                       n.feedback_enabled, n.feedback_button_label, n.feedback_questions,
                       n.alert_before, n.alert_at, n.expires_at,
                       n.status, n.created_at, CONVERT(VARCHAR(10), n.notice_date, 23) AS notice_date,
                       u.name AS posted_by_name
                FROM NOTICES n
                JOIN USERS u ON n.posted_by = u.id
                ${where}
                ORDER BY n.is_pinned DESC, n.pinned_at DESC, n.created_at DESC
            `);

            const viewer = {
                audience,
                department,
                semester,
                gender,
                section,
                status,
                employment_status,
                technology_track,
                arid_number,
                batch,
                course_ids,
                cgpa,
            };

            let notices = result.recordset
                .filter((notice) => viewerMatchesNotice(notice, viewer))
                .map(formatNoticeRow);

            if (limit && Number.isInteger(Number(limit)) && Number(limit) > 0) {
                notices = notices.slice(0, Number(limit));
            }

            res.json(notices);
        } catch (err) {
            res.status(500).json({ message: 'Could not load notices.', error: err.message });
        }
    },

    getNoticeById: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request().input('id', sql.Int, req.params.id).query(`
                SELECT n.id, n.posted_by, n.title, n.category, n.description, n.image_url,
                       n.department_mode, n.department_targets, n.batch_targets, n.course_targets,
                       n.semester_from, n.semester_to, n.gender, n.section, n.min_cgpa, n.max_cgpa,
                       n.include_alumni, n.alumni_employment_status, n.alumni_technologies,
                       n.student_technologies, n.exclude_current_student, n.target_audience,
                       n.comments_disabled, n.is_pinned, n.pinned_at,
                       n.feedback_enabled, n.feedback_button_label, n.feedback_questions,
                       n.alert_before, n.alert_at, n.expires_at,
                       n.status, n.created_at, CONVERT(VARCHAR(10), n.notice_date, 23) AS notice_date,
                       u.name AS posted_by_name
                FROM NOTICES n
                JOIN USERS u ON n.posted_by = u.id
                WHERE n.id = @id
            `);

            if (!result.recordset.length) {
                return res.status(404).json({ message: 'Notice not found.' });
            }
            res.json(formatNoticeRow(result.recordset[0]));
        } catch (err) {
            res.status(500).json({ message: 'Could not load notice.', error: err.message });
        }
    },

    getPendingAlerts: async (req, res) => {
        try {
            const userId = Number(req.query.user_id);
            if (!Number.isInteger(userId) || userId <= 0) {
                return res.status(400).json({ message: 'user_id is required.' });
            }

            const pool = getPool();
            const result = await pool.request()
                .input('user_id', sql.Int, userId)
                .query(`
                    SELECT n.id, n.posted_by, n.title, n.category, n.description, n.image_url,
                           n.department_mode, n.department_targets, n.batch_targets, n.course_targets,
                           n.semester_from, n.semester_to, n.gender, n.section, n.min_cgpa, n.max_cgpa,
                           n.include_alumni, n.alumni_employment_status, n.alumni_technologies,
                           n.student_technologies, n.exclude_current_student, n.target_audience,
                           n.comments_disabled, n.is_pinned, n.pinned_at,
                           n.feedback_enabled, n.feedback_button_label, n.feedback_questions,
                           n.alert_before, n.alert_at, n.expires_at,
                           n.status, n.created_at, CONVERT(VARCHAR(10), n.notice_date, 23) AS notice_date,
                           u.name AS posted_by_name
                    FROM NOTICES n
                    JOIN USERS u ON n.posted_by = u.id
                    WHERE n.status = 'active'
                      AND n.alert_at IS NOT NULL
                      AND n.alert_at <= SYSUTCDATETIME()
                      AND (n.expires_at IS NULL OR n.expires_at > SYSUTCDATETIME())
                      AND NOT EXISTS (
                          SELECT 1 FROM dbo.NOTICE_ALERTS_SEEN s
                          WHERE s.notice_id = n.id AND s.user_id = @user_id
                      )
                    ORDER BY n.alert_at DESC, n.id DESC
                `);

            const viewer = {
                audience: req.query.audience || 'student',
                department: req.query.department,
                semester: req.query.semester,
                gender: req.query.gender,
                section: req.query.section,
                status: req.query.status || 'current',
                employment_status: req.query.employment_status,
                technology_track: req.query.technology_track,
                arid_number: req.query.arid_number,
                batch: req.query.batch,
                course_ids: req.query.course_ids,
                cgpa: req.query.cgpa,
            };

            const alerts = result.recordset
                .filter((notice) => viewerMatchesNotice(notice, viewer))
                .map(formatNoticeRow);
            res.json(alerts);
        } catch (err) {
            res.status(500).json({ message: 'Could not load pending alerts.', error: err.message });
        }
    },

    dismissAlert: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            const userId = Number(req.body?.user_id);
            if (!Number.isInteger(noticeId) || noticeId <= 0 || !Number.isInteger(userId) || userId <= 0) {
                return res.status(400).json({ message: 'Valid notice id and user_id are required.' });
            }

            const pool = getPool();
            await pool.request()
                .input('notice_id', sql.Int, noticeId)
                .input('user_id', sql.Int, userId)
                .query(`
                    IF NOT EXISTS (
                        SELECT 1 FROM dbo.NOTICE_ALERTS_SEEN
                        WHERE notice_id = @notice_id AND user_id = @user_id
                    )
                    INSERT INTO dbo.NOTICE_ALERTS_SEEN (notice_id, user_id)
                    VALUES (@notice_id, @user_id)
                `);

            res.json({ message: 'Alert dismissed.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not dismiss alert.', error: err.message });
        }
    },

    createNotice: async (req, res) => {
        try {
            const {
                posted_by, title, category, description, image_url,
                notice_date, alert_before = 'none', alert_at = null, expires_at = null,
                department_mode = 'all', department_targets = [],
                batch_targets = [], student_technologies = [],
                course_targets = [], semester_from, semester_to, gender = 'All', section,
                min_cgpa = null, max_cgpa = null,
                include_alumni = false, alumni_employment_status = null,
                alumni_technologies = [], exclude_current_student = false,
                target_audience = null,
                advisor_only = false,
                comments_disabled = false,
                is_pinned = false,
                feedback_enabled = false,
                feedback_button_label = null,
                feedback_questions = [],
                role,
            } = req.body;

            if (!posted_by || !title || !category) {
                return res.status(400).json({ message: 'posted_by, title and category are required.' });
            }

            const pool = getPool();

            const pinnedFlag = toBitFlag(is_pinned);
            if (pinnedFlag === 1) {
                const pinnedCount = await getActivePinnedCount(pool);
                if (pinnedCount >= MAX_PINNED_NOTICES) {
                    return res.status(409).json({
                        code: 'PIN_LIMIT_REACHED',
                        message: `Maximum of ${MAX_PINNED_NOTICES} pinned notices reached. Unpin one first or publish without pinning.`,
                        pinned_count: pinnedCount,
                        max_pinned: MAX_PINNED_NOTICES,
                    });
                }
            }
            const pinnedAtValue = pinnedFlag === 1 ? new Date() : null;

            const deadlineDateObj = parseDateTimeValue(notice_date);
            const noticeDateOnlyObj = parseDateOnlyValue(notice_date);
            const cleanAlertBefore = deadlineDateObj ? normalizeAlertBefore(alert_before) : 'none';
            const finalAlertAt =
                cleanAlertBefore === 'none'
                    ? null
                    : parseDateTimeValue(alert_at) || computeAlertAtFromDeadline(deadlineDateObj, cleanAlertBefore);
            const finalExpiresAt = parseDateTimeValue(expires_at);

            if (deadlineDateObj && finalExpiresAt && finalExpiresAt.getTime() <= deadlineDateObj.getTime()) {
                return res.status(400).json({ message: 'expires_at must be after notice_date.' });
            }

            let finalMinCgpa = parseCgpaValue(min_cgpa);
            let finalMaxCgpa = parseCgpaValue(max_cgpa);
            const cgpaError = validateCgpaBounds(finalMinCgpa, finalMaxCgpa);
            if (cgpaError) {
                return res.status(400).json({ message: cgpaError });
            }

            const { json: targetAudienceJsonRaw, error: groupError } = normalizeTargetAudience(target_audience);
            if (groupError) {
                return res.status(400).json({ message: groupError });
            }

            const commentsDisabledFlag = toBitFlag(comments_disabled);
            const feedbackEnabledFlag = toBitFlag(feedback_enabled);
            const cleanFeedbackButtonLabel = feedbackEnabledFlag
                ? (String(feedback_button_label || '').trim().slice(0, 60) || 'Give Feedback')
                : null;
            const normalizedQuestions = feedbackEnabledFlag ? normalizeFeedbackQuestions(feedback_questions) : [];
            const feedbackQuestionsJson = feedbackEnabledFlag ? JSON.stringify(normalizedQuestions) : null;

            let excludeStudentFlag = toBitFlag(exclude_current_student);
            let finalDeptMode = excludeStudentFlag ? 'all' : (['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all');
            let finalDeptTargets = excludeStudentFlag ? [] : (Array.isArray(department_targets) ? department_targets : []);
            let finalBatchTargets = excludeStudentFlag
                ? []
                : [...new Set(parseArrayField(batch_targets).map((b) => String(b).trim()).filter(Boolean))];
            let finalStudentTechs = excludeStudentFlag
                ? []
                : [...new Set(parseArrayField(student_technologies).map((t) => String(t).trim()).filter(Boolean))];
            let finalCourseTargets = excludeStudentFlag
                ? []
                : [...new Set(parseArrayField(course_targets).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
            let finalSemFrom = excludeStudentFlag ? null : (semester_from || null);
            let finalSemTo = excludeStudentFlag ? null : (semester_to || null);
            let finalGender = excludeStudentFlag ? 'All' : (gender || 'All');
            let finalSection = excludeStudentFlag ? null : (section ? section.trim() : null);

            let alumniFlag = toBitFlag(include_alumni);
            let empStatusValue = alumniFlag && alumni_employment_status ? alumni_employment_status : null;
            let techJsonValue = alumniFlag ? JSON.stringify(parseArrayField(alumni_technologies)) : null;
            let targetAudienceJson = targetAudienceJsonRaw;

            if (Boolean(advisor_only)) {
                const userRes = await pool.request()
                    .input('id', sql.Int, Number(posted_by))
                    .query('SELECT role FROM USERS WHERE id = @id');
                const dbRole = String(userRes.recordset[0]?.role || '').toLowerCase();
                const effectiveRole = String(req.user?.role || role || dbRole || '').toLowerCase();

                if (effectiveRole !== 'teacher') {
                    return res.status(403).json({ message: 'Only teachers can post advisor-section-only notices.' });
                }

                const advisorRes = await pool.request()
                    .input('teacher_id', sql.Int, Number(posted_by))
                    .query(`
                        SELECT TOP 1 department, semester, section
                        FROM SECTION_ADVISORS
                        WHERE teacher_id = @teacher_id
                        ORDER BY created_at DESC, id DESC
                    `);

                const advisorSec = advisorRes.recordset[0];
                if (!advisorSec) {
                    return res.status(400).json({
                        message: 'You are not assigned as an advisor for any section.',
                    });
                }

                excludeStudentFlag = 0;
                finalDeptMode = 'all';
                finalDeptTargets = [];
                finalBatchTargets = [];
                finalStudentTechs = [];
                finalCourseTargets = [];
                finalSemFrom = null;
                finalSemTo = null;
                finalGender = 'All';
                finalSection = null;
                finalMinCgpa = null;
                finalMaxCgpa = null;
                alumniFlag = 0;
                empStatusValue = null;
                techJsonValue = null;

                targetAudienceJson = JSON.stringify([
                    {
                        departments: [advisorSec.department],
                        batches: [],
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
            }

            await pool.request()
                .input('posted_by', sql.Int, posted_by)
                .input('title', sql.NVarChar(150), title)
                .input('category', sql.NVarChar(50), category)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(500), image_url || null)
                .input('notice_date', sql.Date, noticeDateOnlyObj)
                .input('alert_before', sql.NVarChar(20), cleanAlertBefore)
                .input('alert_at', sql.DateTime2, finalAlertAt)
                .input('expires_at', sql.DateTime2, finalExpiresAt)
                .input('department_mode', sql.NVarChar(10), finalDeptMode)
                .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                .input('batch_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalBatchTargets))
                .input('course_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalCourseTargets))
                .input('semester_from', sql.NVarChar(10), finalSemFrom)
                .input('semester_to', sql.NVarChar(10), finalSemTo)
                .input('gender', sql.NVarChar(20), finalGender)
                .input('section', sql.NVarChar(10), finalSection)
                .input('min_cgpa', sql.Decimal(3, 2), finalMinCgpa)
                .input('max_cgpa', sql.Decimal(3, 2), finalMaxCgpa)
                .input('include_alumni', sql.Bit, alumniFlag)
                .input('alumni_employment_status', sql.NVarChar(50), empStatusValue)
                .input('alumni_technologies', sql.NVarChar(sql.MAX), techJsonValue)
                .input('student_technologies', sql.NVarChar(sql.MAX), finalStudentTechs.length > 0 ? JSON.stringify(finalStudentTechs) : null)
                .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                .input('target_audience', sql.NVarChar(sql.MAX), targetAudienceJson)
                .input('comments_disabled', sql.Bit, commentsDisabledFlag)
                .input('is_pinned', sql.Bit, pinnedFlag)
                .input('pinned_at', sql.DateTime2, pinnedAtValue)
                .input('feedback_enabled', sql.Bit, feedbackEnabledFlag)
                .input('feedback_button_label', sql.NVarChar(60), cleanFeedbackButtonLabel)
                .input('feedback_questions', sql.NVarChar(sql.MAX), feedbackQuestionsJson)
                .query(`
                    INSERT INTO NOTICES
                    (posted_by, title, category, description, image_url, notice_date, alert_before, alert_at, expires_at, department_mode, department_targets, batch_targets, course_targets, semester_from, semester_to, gender, section, min_cgpa, max_cgpa, include_alumni, alumni_employment_status, alumni_technologies, student_technologies, exclude_current_student, target_audience, comments_disabled, is_pinned, pinned_at, feedback_enabled, feedback_button_label, feedback_questions)
                    VALUES (@posted_by, @title, @category, @description, @image_url, @notice_date, @alert_before, @alert_at, @expires_at, @department_mode, @department_targets, @batch_targets, @course_targets, @semester_from, @semester_to, @gender, @section, @min_cgpa, @max_cgpa, @include_alumni, @alumni_employment_status, @alumni_technologies, @student_technologies, @exclude_current_student, @target_audience, @comments_disabled, @is_pinned, @pinned_at, @feedback_enabled, @feedback_button_label, @feedback_questions)
                `);

            res.status(201).json({ message: 'Notice posted successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not publish notice.', error: err.message });
        }
    },

    updateNotice: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            if (!Number.isInteger(noticeId) || noticeId <= 0) {
                return res.status(400).json({ message: 'Invalid notice id.' });
            }

            const {
                title,
                category,
                description,
                feedback_enabled,
                feedback_button_label,
                feedback_questions,
            } = req.body;
            const cleanTitle = String(title || '').trim();
            const cleanCategory = String(category || '').trim();
            const cleanDescription = description !== undefined && description !== null
                ? String(description).trim()
                : '';

            if (!cleanTitle || !cleanCategory) {
                return res.status(400).json({ message: 'title and category are required.' });
            }

            const pool = getPool();
            const existingRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query(`
                    SELECT id, status, feedback_enabled, feedback_button_label, feedback_questions
                    FROM NOTICES
                    WHERE id = @id
                `);

            const existing = existingRes.recordset[0];
            if (!existing) {
                return res.status(404).json({ message: 'Notice not found.' });
            }
            if (existing.status !== 'active') {
                return res.status(400).json({ message: 'Only active notices on the notice board can be edited.' });
            }

            const nextFeedbackEnabled = feedback_enabled !== undefined
                ? toBitFlag(feedback_enabled)
                : toBitFlag(existing.feedback_enabled);
            const nextButtonLabel = nextFeedbackEnabled
                ? (String(
                    feedback_button_label !== undefined
                        ? feedback_button_label
                        : existing.feedback_button_label || 'Give Feedback'
                ).trim().slice(0, 60) || 'Give Feedback')
                : null;
            const nextQuestionsList = nextFeedbackEnabled
                ? normalizeFeedbackQuestions(
                    feedback_questions !== undefined ? feedback_questions : existing.feedback_questions
                )
                : [];
            const nextQuestionsJson = nextFeedbackEnabled ? JSON.stringify(nextQuestionsList) : null;

            await pool.request()
                .input('id', sql.Int, noticeId)
                .input('title', sql.NVarChar(150), cleanTitle)
                .input('category', sql.NVarChar(50), cleanCategory)
                .input('description', sql.NVarChar(sql.MAX), cleanDescription || null)
                .input('feedback_enabled', sql.Bit, nextFeedbackEnabled)
                .input('feedback_button_label', sql.NVarChar(60), nextButtonLabel)
                .input('feedback_questions', sql.NVarChar(sql.MAX), nextQuestionsJson)
                .query(`
                    UPDATE NOTICES
                    SET title = @title,
                        category = @category,
                        description = @description,
                        feedback_enabled = @feedback_enabled,
                        feedback_button_label = @feedback_button_label,
                        feedback_questions = @feedback_questions
                    WHERE id = @id AND status = 'active'
                `);

            res.json({
                id: noticeId,
                title: cleanTitle,
                category: cleanCategory,
                description: cleanDescription || null,
                feedback_enabled: nextFeedbackEnabled === 1,
                feedback_button_label: nextButtonLabel,
                feedback_questions: nextQuestionsList,
                message: 'Notice updated successfully.',
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not update notice.', error: err.message });
        }
    },

    toggleComments: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            if (!Number.isInteger(noticeId) || noticeId <= 0) {
                return res.status(400).json({ message: 'Invalid notice id.' });
            }

            const pool = getPool();
            const existingRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query('SELECT id, status, comments_disabled FROM NOTICES WHERE id = @id');

            const existing = existingRes.recordset[0];
            if (!existing) {
                return res.status(404).json({ message: 'Notice not found.' });
            }
            if (existing.status !== 'active') {
                return res.status(400).json({ message: 'Only active notices can be updated.' });
            }

            const currentDisabled = toBitFlag(existing.comments_disabled) === 1;
            const nextDisabled =
                req.body && req.body.comments_disabled !== undefined
                    ? toBitFlag(req.body.comments_disabled) === 1
                    : !currentDisabled;

            await pool.request()
                .input('id', sql.Int, noticeId)
                .input('comments_disabled', sql.Bit, nextDisabled ? 1 : 0)
                .query(`
                    UPDATE NOTICES
                    SET comments_disabled = @comments_disabled
                    WHERE id = @id
                `);

            res.json({
                id: noticeId,
                comments_disabled: nextDisabled,
                message: nextDisabled ? 'Comments turned off.' : 'Comments turned on.',
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not update comment setting.', error: err.message });
        }
    },

    togglePin: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            if (!Number.isInteger(noticeId) || noticeId <= 0) {
                return res.status(400).json({ message: 'Invalid notice id.' });
            }

            const pool = getPool();
            const existingRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query('SELECT id, status, is_pinned FROM NOTICES WHERE id = @id');

            const existing = existingRes.recordset[0];
            if (!existing) {
                return res.status(404).json({ message: 'Notice not found.' });
            }
            if (existing.status !== 'active') {
                return res.status(400).json({ message: 'Only active notices can be pinned or unpinned.' });
            }

            const currentPinned = toBitFlag(existing.is_pinned) === 1;
            const nextPinned =
                req.body && req.body.is_pinned !== undefined
                    ? toBitFlag(req.body.is_pinned) === 1
                    : !currentPinned;

            if (nextPinned && !currentPinned) {
                const pinnedCount = await getActivePinnedCount(pool, noticeId);
                if (pinnedCount >= MAX_PINNED_NOTICES) {
                    return res.status(409).json({
                        code: 'PIN_LIMIT_REACHED',
                        message: `Maximum of ${MAX_PINNED_NOTICES} pinned notices reached. Unpin one first or publish without pinning.`,
                        pinned_count: pinnedCount,
                        max_pinned: MAX_PINNED_NOTICES,
                    });
                }
            }

            const nextBit = nextPinned ? 1 : 0;
            const pinnedAtValue = nextPinned ? new Date() : null;

            await pool.request()
                .input('id', sql.Int, noticeId)
                .input('is_pinned', sql.Bit, nextBit)
                .input('pinned_at', sql.DateTime2, pinnedAtValue)
                .query(`
                    UPDATE NOTICES
                    SET is_pinned = @is_pinned, pinned_at = @pinned_at
                    WHERE id = @id
                `);

            res.json({
                id: noticeId,
                is_pinned: nextPinned,
                pinned_at: pinnedAtValue,
                message: nextPinned ? 'Notice pinned.' : 'Notice unpinned.',
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not update pin status.', error: err.message });
        }
    },

    deleteNotice: async (req, res) => {
        try {
            const pool = getPool();
            await pool.request()
                .input('id', sql.Int, req.params.id)
                .query("UPDATE NOTICES SET status = 'archived' WHERE id = @id");
            res.json({ message: 'Notice archived successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not archive notice.', error: err.message });
        }
    },

    // ---------- FEEDBACK & TWO-WAY REVIEW ----------

    submitFeedback: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            const studentId = Number(req.body?.student_id);
            const rating = Number(req.body?.rating);
            const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];

            if (!Number.isInteger(noticeId) || noticeId <= 0) {
                return res.status(400).json({ message: 'Invalid notice id.' });
            }
            if (!Number.isInteger(studentId) || studentId <= 0) {
                return res.status(400).json({ message: 'student_id is required.' });
            }
            if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
                return res.status(400).json({ message: 'rating must be an integer from 1 to 5.' });
            }

            const pool = getPool();
            const noticeRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query(`
                    SELECT id, status, feedback_enabled, feedback_button_label
                    FROM NOTICES
                    WHERE id = @id
                `);
            const notice = noticeRes.recordset[0];
            if (!notice || notice.status !== 'active') {
                return res.status(404).json({ message: 'Active notice not found.' });
            }
            if (toBitFlag(notice.feedback_enabled) !== 1) {
                return res.status(400).json({ message: 'Feedback is not enabled for this notice.' });
            }

            const buttonLabel = String(
                req.body?.button_label || notice.feedback_button_label || 'Submitted'
            ).trim().slice(0, 60);
            const answersJson = JSON.stringify(answers);

            await pool.request()
                .input('notice_id', sql.Int, noticeId)
                .input('student_id', sql.Int, studentId)
                .input('button_label', sql.NVarChar(60), buttonLabel)
                .input('rating', sql.Int, rating)
                .input('answers', sql.NVarChar(sql.MAX), answersJson)
                .query(`
                    MERGE dbo.notice_feedback AS target
                    USING (SELECT @notice_id AS notice_id, @student_id AS student_id) AS src
                    ON target.notice_id = src.notice_id AND target.student_id = src.student_id
                    WHEN MATCHED THEN
                        UPDATE SET button_label = @button_label,
                                   rating = @rating,
                                   answers = @answers
                    WHEN NOT MATCHED THEN
                        INSERT (notice_id, student_id, button_label, rating, answers)
                        VALUES (@notice_id, @student_id, @button_label, @rating, @answers);
                `);

            res.status(201).json({ message: 'Feedback submitted successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not submit feedback.', error: err.message });
        }
    },

    getMyFeedback: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            const studentId = Number(req.query.student_id);
            if (!Number.isInteger(noticeId) || noticeId <= 0 || !Number.isInteger(studentId) || studentId <= 0) {
                return res.status(400).json({ message: 'Valid notice id and student_id are required.' });
            }

            const pool = getPool();
            const result = await pool.request()
                .input('notice_id', sql.Int, noticeId)
                .input('student_id', sql.Int, studentId)
                .query(`
                    SELECT TOP 1 id, notice_id, student_id, button_label, rating, answers,
                           reviewer_rating, reviewer_comment, reviewed_at, created_at
                    FROM dbo.notice_feedback
                    WHERE notice_id = @notice_id AND student_id = @student_id
                `);

            const row = result.recordset[0] || null;
            if (!row) return res.json(null);

            res.json({
                ...row,
                answers: parseArrayField(row.answers),
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not load feedback.', error: err.message });
        }
    },

    getNoticeFeedbackList: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            if (!Number.isInteger(noticeId) || noticeId <= 0) {
                return res.status(400).json({ message: 'Invalid notice id.' });
            }

            const pool = getPool();
            const noticeRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query('SELECT id, posted_by FROM NOTICES WHERE id = @id');
            const notice = noticeRes.recordset[0];
            if (!notice) {
                return res.status(404).json({ message: 'Notice not found.' });
            }

            const callerId = Number(req.user?.id ?? req.query.user_id);
            const callerRole = await resolveCallerRole(pool, req, req.query);
            if (callerRole !== 'admin' && callerId !== Number(notice.posted_by)) {
                return res.status(403).json({ message: 'Only the notice creator or admin can view feedback.' });
            }

            const listRes = await pool.request()
                .input('notice_id', sql.Int, noticeId)
                .query(`
                    SELECT nf.id, nf.notice_id, nf.student_id, nf.button_label, nf.rating, nf.answers,
                           nf.reviewer_rating, nf.reviewer_comment, nf.reviewed_at, nf.created_at,
                           u.name AS student_name, u.email AS student_email
                    FROM dbo.notice_feedback nf
                    JOIN USERS u ON u.id = nf.student_id
                    WHERE nf.notice_id = @notice_id
                    ORDER BY nf.created_at DESC, nf.id DESC
                `);

            const responses = listRes.recordset.map((r) => ({
                ...r,
                answers: parseArrayField(r.answers),
            }));

            const total = responses.length;
            const average_rating = total
                ? Number((responses.reduce((sum, r) => sum + Number(r.rating || 0), 0) / total).toFixed(2))
                : 0;

            res.json({ total, average_rating, responses });
        } catch (err) {
            res.status(500).json({ message: 'Could not load feedback list.', error: err.message });
        }
    },

    reviewFeedback: async (req, res) => {
        try {
            const noticeId = Number(req.params.id);
            const feedbackId = Number(req.params.feedbackId);
            const reviewerRating =
                req.body?.reviewer_rating !== undefined && req.body?.reviewer_rating !== null
                    ? Number(req.body.reviewer_rating)
                    : null;
            const reviewerComment =
                req.body?.reviewer_comment !== undefined && req.body?.reviewer_comment !== null
                    ? String(req.body.reviewer_comment).trim()
                    : null;

            if (!Number.isInteger(noticeId) || noticeId <= 0 || !Number.isInteger(feedbackId) || feedbackId <= 0) {
                return res.status(400).json({ message: 'Invalid notice or feedback id.' });
            }

            if (reviewerRating !== null && (!Number.isInteger(reviewerRating) || reviewerRating < 1 || reviewerRating > 5)) {
                return res.status(400).json({ message: 'reviewer_rating must be an integer from 1 to 5.' });
            }

            const pool = getPool();
            const noticeRes = await pool.request()
                .input('id', sql.Int, noticeId)
                .query('SELECT id, posted_by FROM NOTICES WHERE id = @id');
            const notice = noticeRes.recordset[0];
            if (!notice) {
                return res.status(404).json({ message: 'Notice not found.' });
            }

            const callerId = Number(req.user?.id ?? req.body?.user_id ?? req.body?.reviewer_id);
            const callerRole = await resolveCallerRole(pool, req, req.body);
            if (callerRole !== 'admin' && callerId !== Number(notice.posted_by)) {
                return res.status(403).json({ message: 'Only the notice creator or admin can review feedback.' });
            }

            const updated = await pool.request()
                .input('notice_id', sql.Int, noticeId)
                .input('feedback_id', sql.Int, feedbackId)
                .input('reviewer_rating', sql.Int, reviewerRating)
                .input('reviewer_comment', sql.NVarChar(sql.MAX), reviewerComment || null)
                .query(`
                    UPDATE dbo.notice_feedback
                    SET reviewer_rating = @reviewer_rating,
                        reviewer_comment = @reviewer_comment,
                        reviewed_at = SYSUTCDATETIME()
                    WHERE id = @feedback_id AND notice_id = @notice_id
                `);

            if (!updated.rowsAffected?.[0]) {
                return res.status(404).json({ message: 'Feedback entry not found.' });
            }

            res.json({
                id: feedbackId,
                reviewer_rating: reviewerRating,
                reviewer_comment: reviewerComment || null,
                message: 'Review saved successfully.',
            });
        } catch (err) {
            res.status(500).json({ message: 'Could not save review.', error: err.message });
        }
    },
};

module.exports = noticeController;