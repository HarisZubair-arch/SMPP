-- ============================================================
--  BIIT STUDENT MINI PORTAL — FINAL VERIFIED DATABASE
--  Cross-checked against ALL screens. MSSQL. FYP Level.
-- ============================================================

CREATE DATABASE BIIT_Portal;
GO
USE BIIT_Portal;
GO

-- ============================================================
-- TABLE 1: USERS
-- Used by: Login screen (both Student + Admin tab)
-- ============================================================
CREATE TABLE USERS (
    id         INT IDENTITY(1,1) PRIMARY KEY,
    name       NVARCHAR(100) NOT NULL,
    email      NVARCHAR(100) NOT NULL UNIQUE,
    password   NVARCHAR(255) NOT NULL,
    role       NVARCHAR(10)  NOT NULL CHECK (role IN ('student', 'admin')),
    created_at DATETIME      NOT NULL DEFAULT GETDATE()
);
GO

-- ============================================================
-- TABLE 2: STUDENTS
-- Used by: Profile screen, Edit Profile, Directory screen,
--          Verify Email screen, Verify Phone screen,
--          Monthly Update Reminder banner
-- ============================================================
CREATE TABLE STUDENTS (
    id                INT IDENTITY(1,1) PRIMARY KEY,
    user_id           INT          NOT NULL UNIQUE,
    arid_number       NVARCHAR(30) NOT NULL UNIQUE,
    phone             NVARCHAR(20) NULL,
    program           NVARCHAR(10) NOT NULL CHECK (program IN ('BSCS', 'BSSE', 'ALUMNI')),
    department        NVARCHAR(100) NULL, -- Display name; program remains the matching code for notice audiences
    semester          NVARCHAR(10) NOT NULL,
    status            NVARCHAR(10) NOT NULL CHECK (status IN ('current', 'alumni')),
    -- Needed for Verify Email / Verify Phone screens
    is_email_verified BIT          NOT NULL DEFAULT 0,
    is_phone_verified BIT          NOT NULL DEFAULT 0,

    CONSTRAINT FK_Students_Users FOREIGN KEY (user_id) REFERENCES USERS(id)
);
GO

-- ============================================================
-- TABLE 3: ADMINS
-- Used by: Admin Profile screen (shows ID + email)
-- ============================================================
CREATE TABLE ADMINS (
    id         INT IDENTITY(1,1) PRIMARY KEY,
    user_id    INT          NOT NULL UNIQUE,
    admin_code NVARCHAR(20) NOT NULL,

    CONSTRAINT FK_Admins_Users FOREIGN KEY (user_id) REFERENCES USERS(id)
);
GO

-- ============================================================
-- TABLE 4: NOTICES
-- Used by: Notice Board (student + admin), Admin Post Notice screen
-- ============================================================
CREATE TABLE NOTICES (
    id            INT IDENTITY(1,1) PRIMARY KEY,
    posted_by     INT           NOT NULL,        -- user_id of admin
    title         NVARCHAR(150) NOT NULL,
    category      NVARCHAR(50)  NOT NULL,        -- Academic / Facility / Event / Update
    description   NVARCHAR(MAX) NULL,
    image_url     NVARCHAR(500) NULL,            -- URL of an image saved by the backend
    notice_date   DATE          NULL,            -- Optional event/deadline date; used for in-app reminders
    department_mode NVARCHAR(10) NOT NULL DEFAULT 'all', -- all / include / exclude
    department_targets NVARCHAR(MAX) NOT NULL DEFAULT '[]', -- JSON list of BSCS, BSSE, ALUMNI
    semester_from NVARCHAR(10)  NULL,            -- "From Semester" on screen
    semester_to   NVARCHAR(10)  NULL,            -- "To Semester" on screen
    status        NVARCHAR(10)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    created_at    DATETIME      NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_Notices_Users FOREIGN KEY (posted_by) REFERENCES USERS(id)
);
GO

-- ============================================================
-- TABLE 5: NOTICE_REQUESTS
-- Used by: Student "Request Notice" screen,
--          Admin "Notice Approvals" screen (Approve/Reject buttons)
-- ============================================================
CREATE TABLE NOTICE_REQUESTS (
    id            INT IDENTITY(1,1) PRIMARY KEY,
    student_id    INT           NOT NULL,
    title         NVARCHAR(150) NOT NULL,
    category      NVARCHAR(50)  NOT NULL,
    description   NVARCHAR(MAX) NULL,
    image_url     NVARCHAR(500) NULL,
    department_mode NVARCHAR(10) NOT NULL DEFAULT 'all', -- all / include / exclude
    department_targets NVARCHAR(MAX) NOT NULL DEFAULT '[]', -- JSON list of BSCS, BSSE, ALUMNI
    semester_from NVARCHAR(10)  NULL,
    semester_to   NVARCHAR(10)  NULL,
    -- 'pending' shown in Approvals list, 'approved'/'rejected' after admin action
    status        NVARCHAR(10)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at    DATETIME      NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_NoticeRequests_Students FOREIGN KEY (student_id) REFERENCES STUDENTS(id)
);
GO

-- ============================================================
-- TABLE 6: OTP_CODES
-- Used by: Verify Email screen, Verify Phone screen
--          "Resend Code" button also uses this table
-- ============================================================
CREATE TABLE OTP_CODES (
    id         INT IDENTITY(1,1) PRIMARY KEY,
    user_id    INT          NOT NULL,
    otp_code   NVARCHAR(4)  NOT NULL,
    otp_type   NVARCHAR(10) NOT NULL CHECK (otp_type IN ('email', 'phone')),
    is_used    BIT          NOT NULL DEFAULT 0,    -- 1 = already verified
    expires_at DATETIME     NOT NULL,              -- 10 minutes from creation
    created_at DATETIME     NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_OTP_Users FOREIGN KEY (user_id) REFERENCES USERS(id)
);
GO

-- ============================================================
-- SAMPLE DATA
-- ============================================================

-- Admin
INSERT INTO USERS (name, email, password, role) VALUES ('Muhammad Ali', 'MuhammadAli@biit.edu', 'admin123', 'admin');
INSERT INTO ADMINS (user_id, admin_code) VALUES (1, 'BIIT123');

-- Students
INSERT INTO USERS (name, email, password, role) VALUES ('Ahmed Ali',      'Ahmed.Ali@biit.edu',   'pass123', 'student');
INSERT INTO USERS (name, email, password, role) VALUES ('Hamza Ahmed',    'Hamza.Ahmed@biit.edu', 'pass123', 'student');
INSERT INTO USERS (name, email, password, role) VALUES ('Sara Khan',      'Sara.Khan@biit.edu',   'pass123', 'student');
INSERT INTO USERS (name, email, password, role) VALUES ('Bilal Siddiqui', 'Bilal.S@biit.edu',     'pass123', 'student');
INSERT INTO USERS (name, email, password, role) VALUES ('Ayesha Malik',   'Ayesha.M@biit.edu',    'pass123', 'student');

-- Student profiles
INSERT INTO STUDENTS (user_id, arid_number, phone, program, semester, status, is_email_verified, is_phone_verified)
VALUES (2, '2023-ARID-0323', '+92 300 1234567', 'BSCS', 'BSCS-7B', 'current', 1, 1);
INSERT INTO STUDENTS (user_id, arid_number, phone, program, semester, status, is_email_verified, is_phone_verified)
VALUES (3, '21-ARID-1234',   '+92 301 0000001', 'BSCS', '6th',     'current', 0, 0);
INSERT INTO STUDENTS (user_id, arid_number, phone, program, semester, status, is_email_verified, is_phone_verified)
VALUES (4, '20-ARID-5678',   '+92 302 0000002', 'BSSE', '8th',     'current', 1, 0);
INSERT INTO STUDENTS (user_id, arid_number, phone, program, semester, status, is_email_verified, is_phone_verified)
VALUES (5, '22-ARID-0912',   '+92 303 0000003', 'BSCS', '4th',     'current', 0, 0);
INSERT INTO STUDENTS (user_id, arid_number, phone, program, semester, status, is_email_verified, is_phone_verified)
VALUES (6, '19-ARID-4421',   '+92 304 0000004', 'BSSE', '8th',     'alumni',  1, 1);

-- Human-readable department names used on student profiles. Audience matching uses program codes.
UPDATE STUDENTS SET department = 'Computer Science' WHERE program = 'BSCS';
UPDATE STUDENTS SET department = 'Software Engineering' WHERE program = 'BSSE';
UPDATE STUDENTS SET department = 'Alumni' WHERE program = 'ALUMNI';
GO

-- Notices
INSERT INTO NOTICES (posted_by, title, category, description, semester_from, semester_to)
VALUES (1, 'Fall Registration Open',  'Academic', 'New semester registration is now open for all students.', '1st', '8th');
INSERT INTO NOTICES (posted_by, title, category, description, semester_from, semester_to)
VALUES (1, 'Library Maintenance',     'Facility', 'Main library wing will be closed this weekend.',          '1st', '8th');
INSERT INTO NOTICES (posted_by, title, category, description, semester_from, semester_to)
VALUES (1, 'Annual Sports Gala 2024', 'Event',    'Opening ceremony at the main ground. Register now.',      '1st', '8th');
INSERT INTO NOTICES (posted_by, title, category, description, semester_from, semester_to)
VALUES (1, 'Internship Update',       'Update',   'Quality Assurance internship opportunity at JDA.',        '5th', '8th');

-- Notice requests
INSERT INTO NOTICE_REQUESTS (student_id, title, category, description, semester_from, semester_to)
VALUES (1, 'Annual Sports Meet 2024',    'Event',    'Inter-department sports meet scheduled next month.', '1st', '8th');
INSERT INTO NOTICE_REQUESTS (student_id, title, category, description, semester_from, semester_to)
VALUES (3, 'Digital Marketing Workshop', 'Academic', 'Session with industry experts for final year students.', '6th', '8th');

-- OTP samples
INSERT INTO OTP_CODES (user_id, otp_code, otp_type, is_used, expires_at)
VALUES (3, '4829', 'email', 0, DATEADD(MINUTE, 10, GETDATE()));
INSERT INTO OTP_CODES (user_id, otp_code, otp_type, is_used, expires_at)
VALUES (3, '7163', 'phone', 0, DATEADD(MINUTE, 10, GETDATE()));
GO

-- Quick check
SELECT 'USERS'           AS [Table], COUNT(*) AS [Rows] FROM USERS           UNION ALL
SELECT 'STUDENTS',         COUNT(*) FROM STUDENTS                             UNION ALL
SELECT 'ADMINS',           COUNT(*) FROM ADMINS                               UNION ALL
SELECT 'NOTICES',          COUNT(*) FROM NOTICES                              UNION ALL
SELECT 'NOTICE_REQUESTS',  COUNT(*) FROM NOTICE_REQUESTS                     UNION ALL
SELECT 'OTP_CODES',        COUNT(*) FROM OTP_CODES;
GO
