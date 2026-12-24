const { getPool, sql } = require('../config/db');

// Boolean / 0 / 1 / '1' ko SQL BIT (0 ya 1) mein badalne ka helper
function toBitFlag(val) {
    return val === true || val === 1 || val === '1' ? 1 : 0;
}

// Semester string (e.g. "BSCS-7B" ya "7th") se number nikalne ka helper
function parseSemesterNum(semVal) {
    if (!semVal) return null;
    const match = String(semVal).match(/\d+/);
    return match ? parseInt(match[0], 10) : null;
}

// Check karta hai ke current student ka semester notice ki from-to range mein aata hai ya nahi
function semesterInRange(studentSemester, from, to) {
    if (!from && !to) return true;

    const studentNum = parseSemesterNum(studentSemester);
    const fromNum = parseSemesterNum(from);
    const toNum = parseSemesterNum(to || '8');

    if (studentNum === null || fromNum === null) return true;

    return studentNum >= fromNum && studentNum <= (toNum || 8);
}

// JSON array ya array field ko safely array mein badalne ka helper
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

function targetsOf(notice) {
    return parseArrayField(notice.department_targets);
}

function courseTargetsOf(notice) {
    return parseArrayField(notice.course_targets)
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0);
}

function courseCanSeeNotice(notice, viewerCourseIdsRaw) {
    const targetCourses = courseTargetsOf(notice);
    if (targetCourses.length === 0) return true;

    const viewerCourses = parseArrayField(viewerCourseIdsRaw)
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0);

    if (viewerCourses.length === 0) return false;
    return targetCourses.some((id) => viewerCourses.includes(id));
}

// Program aur Department codes ko normalize karne ka helper (e.g. 'BSAI' / 'AI' -> 'AI')
function normalizeDeptCode(code) {
    if (!code) return '';
    const clean = String(code).trim().toUpperCase();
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

// Department targeting check (all / include / exclude)
function departmentCanSeeNotice(notice, department) {
    const mode = notice.department_mode || 'all';
    const targets = targetsOf(notice).map(normalizeDeptCode).filter(Boolean);

    if (mode === 'all') return true;

    const viewerDept = normalizeDeptCode(department);

    if (mode === 'include') {
        if (!viewerDept || targets.length === 0) return false;
        return targets.includes(viewerDept);
    }

    if (mode === 'exclude') {
        if (targets.length === 0) return true;
        if (!viewerDept) return false;
        return !targets.includes(viewerDept);
    }

    return true;
}

// Current student ke liye gender aur section filter
function studentCanSeeNotice(notice, studentGender, studentSection) {
    if (notice.gender && notice.gender !== 'All') {
        if (!studentGender || notice.gender.toLowerCase() !== studentGender.toLowerCase()) {
            return false;
        }
    }
    if (notice.section && notice.section.trim() !== '') {
        if (!studentSection || !studentSection.toLowerCase().includes(notice.section.toLowerCase().trim())) {
            return false;
        }
    }
    return true;
}

// Alumni ke liye special filter: include_alumni + employment_status + multiple technologies
function alumniCanSeeNotice(notice, department, employmentStatus, studentTechRaw) {
    const isAlumniEnabled = Boolean(notice.include_alumni);
    if (!isAlumniEnabled) return false;

    if (!departmentCanSeeNotice(notice, department)) {
        return false;
    }

    const targetEmp = notice.alumni_employment_status;
    if (targetEmp && targetEmp !== 'All' && targetEmp.trim() !== '') {
        if (!employmentStatus || employmentStatus.toLowerCase() !== targetEmp.toLowerCase()) {
            return false;
        }
    }

    const noticeTechs = parseArrayField(notice.alumni_technologies);
    if (noticeTechs.length > 0) {
        const alumniTechs = parseArrayField(studentTechRaw).map((t) => t.toLowerCase());
        const hasMatchingTech = noticeTechs.some((t) => alumniTechs.includes(String(t).toLowerCase()));
        if (!hasMatchingTech) {
            return false;
        }
    }

    return true;
}

// Simple helper: check karta hai ke student ya alumni ek group se match karta hai ya nahi
function matchesGroup(group, viewer) {
    if (group.departments && group.departments.length > 0) {
        const allowedDepts = group.departments.map(normalizeDeptCode);
        const viewerDept = normalizeDeptCode(viewer.department);
        if (!viewerDept || !allowedDepts.includes(viewerDept)) {
            return false;
        }
    }
    if (group.semesters && group.semesters.length > 0) {
        const semNum = parseSemesterNum(viewer.semester);
        const allowedSems = group.semesters.map(parseSemesterNum);
        if (semNum === null || !allowedSems.includes(semNum)) {
            return false;
        }
    }
    if (group.sections && group.sections.length > 0) {
        const viewerSec = String(viewer.section || '').trim().toLowerCase();
        const foundSec = group.sections.some((s) =>
            viewerSec.includes(String(s).trim().toLowerCase())
        );
        if (!viewerSec || !foundSec) {
            return false;
        }
    }
    if (group.gender && String(group.gender).toLowerCase() !== 'all') {
        const viewerGender = String(viewer.gender || '').trim().toLowerCase();
        if (!viewerGender || viewerGender !== String(group.gender).trim().toLowerCase()) {
            return false;
        }
    }
    if (group.status && group.status.length > 0) {
        const allowedStatuses = group.status.map((s) => String(s).trim().toLowerCase());
        const viewerStatus = String(viewer.status || 'current').trim().toLowerCase();
        if (!allowedStatuses.includes(viewerStatus)) {
            return false;
        }
    }
    if (group.employment_status && group.employment_status.length > 0) {
        const allowedEmp = group.employment_status.map((e) => String(e).trim().toLowerCase());
        const viewerEmp = String(viewer.employment_status || '').trim().toLowerCase();
        if (!viewerEmp || !allowedEmp.includes(viewerEmp)) {
            return false;
        }
    }
    if (group.technologies && group.technologies.length > 0) {
        const myTech = String(viewer.technology_track || '').toLowerCase();
        const found = group.technologies.some((t) => myTech.includes(String(t).trim().toLowerCase()));
        if (!found) {
            return false;
        }
    }
    return true;
}

const noticeController = {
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
                course_ids,
            } = req.query;

            const pool = getPool();
            const request = pool.request();
            let where = "WHERE n.status = 'active'";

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
               n.department_mode, n.department_targets, n.course_targets, n.semester_from, n.semester_to,
               n.gender, n.section,
               n.include_alumni, n.alumni_employment_status, n.alumni_technologies,
               n.exclude_current_student, n.target_audience,
               n.status, n.created_at, CONVERT(VARCHAR(10), n.notice_date, 23) AS notice_date,
               u.name AS posted_by_name
        FROM NOTICES n
        JOIN USERS u ON n.posted_by = u.id
        ${where}
        ORDER BY n.created_at DESC
      `);

            const viewer = {
                department,
                semester,
                gender,
                section,
                status,
                employment_status,
                technology_track,
            };

            let notices = result.recordset.filter((notice) => {
                // Admin ko saare active notices show honge (agar student/alumni viewer nahi hai)
                const isStudentOrAlumni = audience === 'student' || status === 'alumni';
                if (!isStudentOrAlumni) {
                    return true;
                }

                // Naya simple multi-group filter (target_audience)
                if (notice.target_audience) {
                    try {
                        const groups = JSON.parse(notice.target_audience);
                        if (Array.isArray(groups) && groups.length > 0) {
                            return groups.some((g) => matchesGroup(g, viewer));
                        }
                    } catch {
                        // Agar JSON parse na ho sake to purane logic par fallback karega
                    }
                }

                // Purana logic (alumni aur current student)
                if (status === 'alumni') {
                    return alumniCanSeeNotice(notice, department, employment_status, technology_track);
                }

                if (Boolean(notice.exclude_current_student)) {
                    return false;
                }
                if (!departmentCanSeeNotice(notice, department)) {
                    return false;
                }
                if (semester && !semesterInRange(semester, notice.semester_from, notice.semester_to)) {
                    return false;
                }
                if (audience === 'student' && (gender || section) && !studentCanSeeNotice(notice, gender, section)) {
                    return false;
                }
                if (course_ids && !courseCanSeeNotice(notice, course_ids)) {
                    return false;
                }
                return true;
            });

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
               n.department_mode, n.department_targets, n.course_targets, n.semester_from, n.semester_to,
               n.gender, n.section,
               n.include_alumni, n.alumni_employment_status, n.alumni_technologies,
               n.exclude_current_student, n.target_audience,
               n.status, n.created_at, CONVERT(VARCHAR(10), n.notice_date, 23) AS notice_date, u.name AS posted_by_name
        FROM NOTICES n JOIN USERS u ON n.posted_by = u.id WHERE n.id = @id
      `);
            if (!result.recordset.length) return res.status(404).json({ message: 'Notice not found.' });
            res.json(result.recordset[0]);
        } catch (err) {
            res.status(500).json({ message: 'Could not load notice.', error: err.message });
        }
    },

    createNotice: async (req, res) => {
        try {
            const {
                posted_by, title, category, description, image_url,
                notice_date, department_mode = 'all', department_targets = [],
                course_targets = [],
                semester_from, semester_to, gender = 'All', section,
                include_alumni = false,
                alumni_employment_status = null,
                alumni_technologies = [],
                exclude_current_student = false,
                target_audience = null,
            } = req.body;

            if (!posted_by || !title || !category) {
                return res.status(400).json({ message: 'posted_by, title and category are required.' });
            }

            const excludeStudentFlag = toBitFlag(exclude_current_student);

            // Agar exclude_current_student check hai (1) to alumni ke ilawa department, semester, gender aur section null/clear kar do
            const finalDeptMode = excludeStudentFlag ? 'all' : (['all', 'include', 'exclude'].includes(department_mode) ? department_mode : 'all');
            const finalDeptTargets = excludeStudentFlag ? [] : (Array.isArray(department_targets) ? department_targets : []);
            const finalCourseTargets = excludeStudentFlag
                ? []
                : [...new Set(
                    parseArrayField(course_targets)
                        .map((id) => Number(id))
                        .filter((id) => Number.isInteger(id) && id > 0)
                )];
            const finalSemFrom = excludeStudentFlag ? null : (semester_from || null);
            const finalSemTo = excludeStudentFlag ? null : (semester_to || null);
            const finalGender = excludeStudentFlag ? 'All' : (gender || 'All');
            const finalSection = excludeStudentFlag ? null : (section ? section.trim() : null);

            const alumniFlag = toBitFlag(include_alumni);
            const empStatusValue = alumniFlag && alumni_employment_status ? alumni_employment_status : null;
            const techArray = alumniFlag ? parseArrayField(alumni_technologies) : [];
            const techJsonValue = alumniFlag ? JSON.stringify(techArray) : null;

            const targetAudienceJson = target_audience ? JSON.stringify(target_audience) : null;

            const pool = getPool();

            await pool.request()
                .input('posted_by', sql.Int, posted_by)
                .input('title', sql.NVarChar(150), title)
                .input('category', sql.NVarChar(50), category)
                .input('description', sql.NVarChar(sql.MAX), description || null)
                .input('image_url', sql.NVarChar(500), image_url || null)
                .input('notice_date', sql.Date, notice_date ? new Date(`${notice_date}T00:00:00`) : null)
                .input('department_mode', sql.NVarChar(10), finalDeptMode)
                .input('department_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalDeptTargets))
                .input('course_targets', sql.NVarChar(sql.MAX), JSON.stringify(finalCourseTargets))
                .input('semester_from', sql.NVarChar(10), finalSemFrom)
                .input('semester_to', sql.NVarChar(10), finalSemTo)
                .input('gender', sql.NVarChar(20), finalGender)
                .input('section', sql.NVarChar(10), finalSection)
                .input('include_alumni', sql.Bit, alumniFlag)
                .input('alumni_employment_status', sql.NVarChar(50), empStatusValue)
                .input('alumni_technologies', sql.NVarChar(sql.MAX), techJsonValue)
                .input('exclude_current_student', sql.Bit, excludeStudentFlag)
                .input('target_audience', sql.NVarChar(sql.MAX), targetAudienceJson)
                .query(`INSERT INTO NOTICES
          (posted_by, title, category, description, image_url, notice_date, department_mode, department_targets, course_targets, semester_from, semester_to, gender, section, include_alumni, alumni_employment_status, alumni_technologies, exclude_current_student, target_audience)
          VALUES (@posted_by, @title, @category, @description, @image_url, @notice_date, @department_mode, @department_targets, @course_targets, @semester_from, @semester_to, @gender, @section, @include_alumni, @alumni_employment_status, @alumni_technologies, @exclude_current_student, @target_audience)`);

            res.status(201).json({ message: 'Notice posted successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not publish notice.', error: err.message });
        }
    },

    deleteNotice: async (req, res) => {
        try {
            const pool = getPool();
            await pool.request().input('id', sql.Int, req.params.id)
                .query("UPDATE NOTICES SET status = 'archived' WHERE id = @id");
            res.json({ message: 'Notice archived successfully.' });
        } catch (err) {
            res.status(500).json({ message: 'Could not archive notice.', error: err.message });
        }
    },
};

module.exports = noticeController;