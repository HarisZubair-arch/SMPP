const { getPool, sql } = require('../config/db');

const MAX_PINNED_NOTICES = 4;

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

function normalizeFeedbackQuestions(val) {
    return parseTechArray(val)
        .map((q) => (typeof q === 'string' ? q.trim() : String(q?.question || q || '').trim()))
        .filter(Boolean)
        .slice(0, 3);
}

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

function normalizeDeptTargets(rawTargets) {
    const list = parseTechArray(rawTargets);
    return Array.from(new Set(list.map(normalizeDeptCode).filter(Boolean)));
}

function normalizeBatchTargets(rawTargets) {
    const list = parseTechArray(rawTargets);
    return Array.from(
        new Set(
            list
                .map((b) => String(b || '').trim())
                .filter(Boolean)
        )
    );
}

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
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
}

function computeAlertAtFromDeadline(deadlineDate, alertBefore) {
    const d = parseDateTimeValue(deadlineDate);
    const mode = normalizeAlertBefore(alertBefore);
    if (!d || mode === 'none') return null;
    const days = mode === '1_week' ? 7 : 1;
    return new Date(d.getTime() - days * 24 * 60 * 60 * 1000);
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

    const groups = parseTechArray(targetAudience);
    const normalized = [];

    for (let i = 0; i < groups.length; i++) {
        const g = groups[i] && typeof groups[i] === 'object' ? groups[i] : {};
        const gMin = parseCgpaValue(g.min_cgpa);
        const gMax = parseCgpaValue(g.max_cgpa);
        const err = validateCgpaBounds(gMin, gMax, `Group ${i + 1}`);
        if (err) {
            return { json: null, error: err };
        }
        normalized.push({
            ...g,
            min_cgpa: gMin,
            max_cgpa: gMax,
        });
    }

    return {
        json: normalized.length > 0 ? JSON.stringify(normalized) : null,
        error: null,
    };
}

async function getActivePinnedCount(pool) {
    const result = await pool.request().query(`
        SELECT COUNT(*) AS total
        FROM NOTICES
        WHERE status = 'active'
          AND is_pinned = 1
          AND (expires_at IS NULL OR expires_at > SYSUTCDATETIME())
    `);
    return Number(result.recordset[0]?.total || 0);
}

async function resolveNoticeAuthorUserId(pool, requesterId) {
    const studentResult = await pool.request()
        .input('id', sql.Int, requesterId)
        .query('SELECT user_id FROM STUDENTS WHERE id = @id');

    if (studentResult.recordset[0]?.user_id) {
        return studentResult.recordset[0].user_id;
    }

    const directUserResult = await pool.request()
        .input('id', sql.Int, requesterId)
        .query('SELECT id FROM USERS WHERE id = @id');

    return directUserResult.recordset[0]?.id || null;
}

const noticeRequestController = {
    createRequest: async (req, res) => {
        try {
            const {
                student_id, title, category, description, image_url,
                notice_date = null, alert_before = 'none', alert_at = null, expires_at = null,
                department_mode = 'all', department_targets = [],
                batch_targets = [], student_technologies = [],
                semester_from, semester_to, gender = 'All', section,
                min_cgpa = null, max_cgpa = null,
                include_alumni = false,
                alumni_employment_status = null,
                alumni_technologies = [],
                exclude_current_student = false,
                target_audience = null,
                comments_disabled = false,
                is_priority = false,
                feedback_enabled = false,
                feedback_button_label = null,
                feedback_questions = [],
            } = req.body;

            if (!student_id || !title || !category) {
                return res.status(400).json({ message: 'student_id, title and category are required.' });
            }

            const excludeStudentFlag = toBitFlag(exclude_current_student);
            const commentsDisabledFlag = toBitFlag(comments_disabled);
            const isPriorityFlag = toBitFlag(is_priority);
            const feedbackEnabledFlag = toBitFlag(feedback_enabled);
            const feedbackButtonLabel = feedbackEnabledFlag
                ? (String(feedback_button_label || '').trim().slice(0, 60) || 'Give Feedback')
                : null;
            const feedbackQuestionsList = feedbackEnabledFlag ? normalizeFeedbackQuestions(feedback_questions) : [];
            const feedbackQuestionsJson = feedbackEnabledFlag ? JSON.stringify(feedbackQuestionsList) : null;

            const deadlineObj = parseDateTimeValue(notice_date);
            const cleanAlertBefore = deadlineObj ? normalizeAlertBefore(alert_before) : 'none';
            const finalAlertAt =
                cleanAlertBefore === 'none'
                    ? null
                    : parseDateTimeValue(alert_at) || computeAlertAtFromDeadline(deadlineObj, cleanAlertBefore);
            const finalExpiresAt = parseDateTimeValue(expires_at);

            const finalMinCgpa = excludeStudentFlag ? null : parseCgpaValue(min_cgpa);
            const finalMaxCgpa = excludeStudentFlag ? null : parseCgpaValue(max_cgpa);
            const cgpaError = validateCgpaBounds(finalMinCgpa, finalMaxCgpa);
            if (cgpaError) {
                return res.status(400).json({ message: cgpaError });
            }

            const { json: targetAudienceJson, error: groupError } = normalizeTargetAudience(target_audience);
            if (groupError) {
                return res.status(400).json({ message: groupError });
            }

            const finalDeptMode = excludeStudentFlag ? 'all' : (['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all');
            const finalDeptTargets = excludeStudentFlag ? [] : normalizeDeptTargets(department_targets);
            const finalBatchTargets = excludeStudentFlag ? [] : normalizeBatchTargets(batch_targets);
            const finalStudentTechs = excludeStudentFlag ? [] : normalizeBatchTargets(student_technologies);
            const finalSemFrom = excludeStudentFlag ? null : (semester_from || null);
            const finalSemTo = excludeStudentFlag ? null : (semester_to || null);
            const finalGender = excludeStudentFlag ? 'All' : (gender || 'All');
            const finalSection = excludeStudentFlag ? null : (section ? section.trim() : null);

            const alumniFlag = toBitFlag(include_alumni);
            const empStatusValue = alumniFlag && alumni_employment_status ? alumni_employment_status : null;
            const techArray = alumniFlag ? parseTechArray(alumni_technologies) : [];
            const techJsonValue = alumniFlag ? JSON.stringify(techArray) : null;

            const pool = getPool();

            await pool.request()
                .input('student_id', sql.Int, student_id)
                .input('title', sql.NVarChar(150), title)
                .input('category', sql.NVarChar(50), category)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(500), image_url || null)
                .input('alert_before', sql.NVarChar(20), cleanAlertBefore)
                .input('alert_at', sql.DateTime2, finalAlertAt)
                .input('expires_at', sql.DateTime2, finalExpiresAt)
                .input('department_mode', sql.NVarChar(10), finalDeptMode)
                .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                .input('batch_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalBatchTargets))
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
                .input('is_priority', sql.Bit, isPriorityFlag)
                .input('feedback_enabled', sql.Bit, feedbackEnabledFlag)
                .input('feedback_button_label', sql.NVarChar(60), feedbackButtonLabel)
                .input('feedback_questions', sql.NVarChar(sql.MAX), feedbackQuestionsJson)
                .query(`INSERT INTO NOTICE_REQUESTS
          (student_id, title, category, description, image_url, alert_before, alert_at, expires_at, department_mode, department_targets, batch_targets, semester_from, semester_to, gender, section, min_cgpa, max_cgpa, include_alumni, alumni_employment_status, alumni_technologies, student_technologies, exclude_current_student, target_audience, comments_disabled, is_priority, feedback_enabled, feedback_button_label, feedback_questions)
          VALUES (@student_id, @title, @category, @description, @image_url, @alert_before, @alert_at, @expires_at, @department_mode, @department_targets, @batch_targets, @semester_from, @semester_to, @gender, @section, @min_cgpa, @max_cgpa, @include_alumni, @alumni_employment_status, @alumni_technologies, @student_technologies, @exclude_current_student, @target_audience, @comments_disabled, @is_priority, @feedback_enabled, @feedback_button_label, @feedback_questions)`);

            res.status(201).json({ message: 'Notice request submitted. Waiting for admin approval.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not submit notice request.', error: err.message });
        }
    },

    getAllRequests: async (req, res) => {
        try {
            const pool = getPool();
            const request = pool.request();

            let query = `SELECT nr.*,
                COALESCE(u.name, direct_u.name) AS student_name,
                COALESCE(u.role, direct_u.role) AS requester_role,
                s.program, s.department, s.status AS student_status
        FROM NOTICE_REQUESTS nr
        LEFT JOIN STUDENTS s ON nr.student_id = s.id
        LEFT JOIN USERS u ON s.user_id = u.id
        LEFT JOIN USERS direct_u ON nr.student_id = direct_u.id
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

    updateRequestStatus: async (req, res) => {
        try {
            const { status, rejection_reason, comments_disabled, is_pinned } = req.body;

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

            const hasCommentsOverride = status === 'approved' && comments_disabled !== undefined;
            const commentsDisabledFlag = hasCommentsOverride
                ? toBitFlag(comments_disabled)
                : toBitFlag(noticeRequest.comments_disabled);

            let pinnedFlag = 0;
            let pinnedAtValue = null;

            if (status === 'approved') {
                const hasPinOverride = is_pinned !== undefined;
                pinnedFlag = hasPinOverride
                    ? toBitFlag(is_pinned)
                    : toBitFlag(noticeRequest.is_priority);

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
                    pinnedAtValue = new Date();
                }

                const postedByUserId = await resolveNoticeAuthorUserId(pool, noticeRequest.student_id);
                if (!postedByUserId) {
                    return res.status(404).json({ message: 'Requester user mapping not found.' });
                }

                const excludeStudentFlag = toBitFlag(noticeRequest.exclude_current_student);

                const finalDeptMode = excludeStudentFlag ? 'all' : (noticeRequest.department_mode || 'all');
                const finalDeptTargets = excludeStudentFlag ? [] : normalizeDeptTargets(noticeRequest.department_targets);
                const finalBatchTargets = excludeStudentFlag ? [] : normalizeBatchTargets(noticeRequest.batch_targets);
                const finalSemFrom = excludeStudentFlag ? null : (noticeRequest.semester_from || null);
                const finalSemTo = excludeStudentFlag ? null : (noticeRequest.semester_to || null);
                const finalGender = excludeStudentFlag ? 'All' : (noticeRequest.gender || 'All');
                const finalSection = excludeStudentFlag ? null : (noticeRequest.section || null);
                const finalMinCgpa = excludeStudentFlag ? null : parseCgpaValue(noticeRequest.min_cgpa);
                const finalMaxCgpa = excludeStudentFlag ? null : parseCgpaValue(noticeRequest.max_cgpa);

                const { json: targetAudienceJson } = normalizeTargetAudience(noticeRequest.target_audience);

                const alumniFlag = toBitFlag(noticeRequest.include_alumni);
                const empStatusValue = alumniFlag ? (noticeRequest.alumni_employment_status || null) : null;
                const techArray = alumniFlag ? parseTechArray(noticeRequest.alumni_technologies) : [];
                const techJsonValue = alumniFlag ? JSON.stringify(techArray) : null;

                const studentTechArray = excludeStudentFlag ? [] : parseTechArray(noticeRequest.student_technologies);
                const studentTechJsonValue = studentTechArray.length > 0 ? JSON.stringify(studentTechArray) : null;

                const reqAlertBefore = normalizeAlertBefore(noticeRequest.alert_before);
                const reqAlertAt = parseDateTimeValue(noticeRequest.alert_at);
                const reqExpiresAt = parseDateTimeValue(noticeRequest.expires_at);

                const feedbackEnabledFlag = toBitFlag(noticeRequest.feedback_enabled);
                const feedbackButtonLabel = feedbackEnabledFlag
                    ? (String(noticeRequest.feedback_button_label || '').trim().slice(0, 60) || 'Give Feedback')
                    : null;
                const feedbackQuestionsList = feedbackEnabledFlag
                    ? normalizeFeedbackQuestions(noticeRequest.feedback_questions)
                    : [];
                const feedbackQuestionsJson = feedbackEnabledFlag ? JSON.stringify(feedbackQuestionsList) : null;

                await pool.request()
                    .input('posted_by', sql.Int, postedByUserId)
                    .input('title', sql.NVarChar(150), noticeRequest.title)
                    .input('category', sql.NVarChar(50), noticeRequest.category)
                    .input('description', sql.NVarChar(sql.MAX), noticeRequest.description || null)
                    .input('image_url', sql.NVarChar(500), noticeRequest.image_url || null)
                    .input('alert_before', sql.NVarChar(20), reqAlertBefore)
                    .input('alert_at', sql.DateTime2, reqAlertAt)
                    .input('expires_at', sql.DateTime2, reqExpiresAt)
                    .input('department_mode', sql.NVarChar(10), finalDeptMode)
                    .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                    .input('batch_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalBatchTargets))
                    .input('semester_from', sql.NVarChar(10), finalSemFrom)
                    .input('semester_to', sql.NVarChar(10), finalSemTo)
                    .input('gender', sql.NVarChar(20), finalGender)
                    .input('section', sql.NVarChar(10), finalSection)
                    .input('min_cgpa', sql.Decimal(3, 2), finalMinCgpa)
                    .input('max_cgpa', sql.Decimal(3, 2), finalMaxCgpa)
                    .input('include_alumni', sql.Bit, alumniFlag)
                    .input('alumni_employment_status', sql.NVarChar(50), empStatusValue)
                    .input('alumni_technologies', sql.NVarChar(sql.MAX), techJsonValue)
                    .input('student_technologies', sql.NVarChar(sql.MAX), studentTechJsonValue)
                    .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                    .input('target_audience', sql.NVarChar(sql.MAX), targetAudienceJson)
                    .input('comments_disabled', sql.Bit, commentsDisabledFlag)
                    .input('is_pinned', sql.Bit, pinnedFlag)
                    .input('pinned_at', sql.DateTime2, pinnedAtValue)
                    .input('feedback_enabled', sql.Bit, feedbackEnabledFlag)
                    .input('feedback_button_label', sql.NVarChar(60), feedbackButtonLabel)
                    .input('feedback_questions', sql.NVarChar(sql.MAX), feedbackQuestionsJson)
                    .query(`INSERT INTO NOTICES
            (posted_by, title, category, description, image_url, alert_before, alert_at, expires_at, department_mode, department_targets, batch_targets, semester_from, semester_to, gender, section, min_cgpa, max_cgpa, include_alumni, alumni_employment_status, alumni_technologies, student_technologies, exclude_current_student, target_audience, comments_disabled, is_pinned, pinned_at, feedback_enabled, feedback_button_label, feedback_questions)
            VALUES (@posted_by, @title, @category, @description, @image_url, @alert_before, @alert_at, @expires_at, @department_mode, @department_targets, @batch_targets, @semester_from, @semester_to, @gender, @section, @min_cgpa, @max_cgpa, @include_alumni, @alumni_employment_status, @alumni_technologies, @student_technologies, @exclude_current_student, @target_audience, @comments_disabled, @is_pinned, @pinned_at, @feedback_enabled, @feedback_button_label, @feedback_questions)`);
            }

            await pool.request()
                .input('status', sql.NVarChar(10), status)
                .input('rejection_reason', sql.NVarChar(sql.MAX), status === 'rejected' ? cleanReason : null)
                .input('comments_disabled', sql.Bit, commentsDisabledFlag)
                .input('id', sql.Int, req.params.id)
                .query(
                    hasCommentsOverride
                        ? 'UPDATE NOTICE_REQUESTS SET status = @status, rejection_reason = @rejection_reason, comments_disabled = @comments_disabled WHERE id = @id'
                        : 'UPDATE NOTICE_REQUESTS SET status = @status, rejection_reason = @rejection_reason WHERE id = @id'
                );

            res.json({ message: `Request ${status} successfully.` });
        } catch (err) {
            res.status(500).json({ message: 'Could not update notice request.', error: err.message });
        }
    },
};

module.exports = noticeRequestController;