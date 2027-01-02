use BIIT_Portal

create table TEACHER(
id INT IDENTITY(1,1) PRIMARY KEY,
user_id INT NOT NULL,
teacher_code NVARCHAR(20) NOT NULL,
designation NVARCHAR(100) NOT NULL,
phone NVARCHAR(20) NOT NULL,
    CONSTRAINT UQ_TEACHER_USER UNIQUE (user_id),
    CONSTRAINT FK_TEACHER_USER FOREIGN KEY (user_id) REFERENCES USERS(id)
);

INSERT INTO USERS (name, email, password, role)
VALUES ('Test Teacher', 'teacher@biit.edu', '1234', 'teacher');
INSERT INTO TEACHER (user_id, teacher_code, designation)
VALUES (SCOPE_IDENTITY(), 'T-001', 'Lecturer');

SELECT u.id, u.name, u.role, t.teacher_code
FROM USERS u JOIN TEACHERS t ON t.user_id = u.id;

ALTER TABLE dbo.USERS DROP CONSTRAINT CK__USERS__role__4BAC3F29;
ALTER TABLE dbo.USERS ADD CONSTRAINT CK_USERS_role CHECK (role IN ('admin', 'student', 'teacher'));

EXEC sp_rename 'dbo.TEACHER', 'TEACHERS';

INSERT INTO USERS (name, email, password, role)
VALUES ('Test Teacher', 'teacher@biit.edu', '1234', 'teacher');
INSERT INTO TEACHERS (user_id, teacher_code, designation)
VALUES (SCOPE_IDENTITY(), 'T-001', 'Lecturer');

SELECT u.id, u.name, u.role, t.teacher_code
FROM USERS u JOIN TEACHERS t ON t.user_id = u.id;

ALTER TABLE dbo.TEACHERS ALTER COLUMN phone NVARCHAR(20) NULL;
GO

SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'TEACHERS';

ALTER TABLE dbo.TEACHERS ALTER COLUMN designation NVARCHAR(100) NULL;
GO

SELECT id, name, email, role FROM USERS WHERE email = 'teacher@biit.edu';

INSERT INTO TEACHERS (user_id, teacher_code, designation)
SELECT * FROM USERS WHERE email = 'teacher@biit.edu' AND role = 'teacher';


SELECT u.id, u.name, u.role, t.teacher_code
FROM USERS u JOIN TEACHERS t ON t.user_id = u.id;

USE [BIIT_Portal];
GO

-- Shows all notices created by any teacher (safe check before deleting)
SELECT
    n.id,
    n.title,
    n.category,
    n.status,
    n.image_url,
    n.created_at,
    u.name AS posted_by_name,
    u.email AS posted_by_email,
    t.teacher_code
FROM dbo.NOTICES n
INNER JOIN dbo.USERS u ON n.posted_by = u.id
LEFT JOIN dbo.TEACHERS t ON u.id = t.user_id
WHERE u.role = 'teacher'
ORDER BY n.created_at DESC;

USE [BIIT_Portal];
GO

-- Deletes every notice where the creator's role in USERS is 'teacher'
-- (Admin notices are NOT touched)
DELETE n
FROM dbo.NOTICES n
INNER JOIN dbo.USERS u ON n.posted_by = u.id
WHERE u.role = 'teacher';

-- 1. Add CGPA to students (nullable so existing rows don't break)
ALTER TABLE dbo.STUDENTS
ADD cgpa DECIMAL(3,2) NULL;

ALTER TABLE dbo.STUDENTS
ADD CONSTRAINT CK_STUDENTS_CGPA
CHECK (cgpa IS NULL OR (cgpa >= 0.00 AND cgpa <= 4.00));

-- 2. Add CGPA range to notices
ALTER TABLE dbo.NOTICES
ADD min_cgpa DECIMAL(3,2) NULL,
    max_cgpa DECIMAL(3,2) NULL;

ALTER TABLE dbo.NOTICES
ADD CONSTRAINT CK_NOTICES_CGPA_RANGE
CHECK (
  (min_cgpa IS NULL OR (min_cgpa >= 0.00 AND min_cgpa <= 4.00)) AND
  (max_cgpa IS NULL OR (max_cgpa >= 0.00 AND max_cgpa <= 4.00)) AND
  (min_cgpa IS NULL OR max_cgpa IS NULL OR min_cgpa <= max_cgpa)
);

-- 3. Add CGPA range to notice requests (so students/teachers can request CGPA-based notices too)
ALTER TABLE dbo.NOTICE_REQUESTS
ADD min_cgpa DECIMAL(3,2) NULL,
    max_cgpa DECIMAL(3,2) NULL;

    ALTER TABLE dbo.NOTICE_REQUESTS
ADD CONSTRAINT CK_NOTICE_REQUESTS_CGPA_RANGE
CHECK (
  (min_cgpa IS NULL OR (min_cgpa >= 0.00 AND min_cgpa <= 4.00)) AND
  (max_cgpa IS NULL OR (max_cgpa >= 0.00 AND max_cgpa <= 4.00)) AND
  (min_cgpa IS NULL OR max_cgpa IS NULL OR min_cgpa <= max_cgpa)
);

SELECT id, arid_number, program, semester, status, cgpa
FROM dbo.STUDENTS;

-- Current BSCS students
UPDATE dbo.STUDENTS SET cgpa = 3.85 WHERE id = 1;  -- 2023-ARID-0323 (BSCS-7B)
UPDATE dbo.STUDENTS SET cgpa = 3.15 WHERE id = 2;  -- 21-ARID-1234   (BSCS-6A)
UPDATE dbo.STUDENTS SET cgpa = 2.60 WHERE id = 4;  -- 22-ARID-0912   (BSCS-4B)
UPDATE dbo.STUDENTS SET cgpa = 3.40 WHERE id = 11; -- 2026-ARID-1234 (BSCS-1A)
UPDATE dbo.STUDENTS SET cgpa = 3.72 WHERE id = 20; -- 23-ARID-0401   (BSCS-7A)
UPDATE dbo.STUDENTS SET cgpa = 2.85 WHERE id = 22; -- 22-ARID-0303   (BSCS-6A)
UPDATE dbo.STUDENTS SET cgpa = 2.25 WHERE id = 26; -- 26-ARID-0345   (BSCS-1A)
UPDATE dbo.STUDENTS SET cgpa = 3.55 WHERE id = 27; -- 26-ARID-0346   (BSCS-1A)
UPDATE dbo.STUDENTS SET cgpa = 3.10 WHERE id = 28; -- 26-ARID-0340   (BSCS-1A)

-- Current BSSE students
UPDATE dbo.STUDENTS SET cgpa = 3.45 WHERE id = 3;  -- 20-ARID-5678   (BSSE-8B)
UPDATE dbo.STUDENTS SET cgpa = 2.40 WHERE id = 21; -- 24-ARID-0502   (BSSE-5B)

-- Current BSAI students
UPDATE dbo.STUDENTS SET cgpa = 3.92 WHERE id = 33; -- 23-ARID-0901   (BSAI-5A)
UPDATE dbo.STUDENTS SET cgpa = 3.20 WHERE id = 34; -- 23-ARID-0902   (BSAI-5A)
UPDATE dbo.STUDENTS SET cgpa = 2.70 WHERE id = 35; -- 23-ARID-0903   (BSAI-5A)
UPDATE dbo.STUDENTS SET cgpa = 3.60 WHERE id = 36; -- 22-ARID-0904   (BSAI-7B)
UPDATE dbo.STUDENTS SET cgpa = 2.15 WHERE id = 37; -- 24-ARID-0905   (BSAI-3A)

-- Alumni students
UPDATE dbo.STUDENTS SET cgpa = 3.65 WHERE id = 5;  -- 19-ARID-4421   (BSSE-8A)
UPDATE dbo.STUDENTS SET cgpa = 3.80 WHERE id = 17; -- 19-ARID-4422   (BSCS-8A)
UPDATE dbo.STUDENTS SET cgpa = 2.95 WHERE id = 18; -- 19-ARID-4423   (BSSE-8B)
UPDATE dbo.STUDENTS SET cgpa = 3.30 WHERE id = 19; -- 19-ARID-4424   (BSCS-8B)
UPDATE dbo.STUDENTS SET cgpa = 2.55 WHERE id = 23; -- 19-ARID-4425   (BSCS-8A)
UPDATE dbo.STUDENTS SET cgpa = 3.50 WHERE id = 24; -- 19-ARID-4426   (BSSE-8B)
UPDATE dbo.STUDENTS SET cgpa = 3.05 WHERE id = 25; -- 19-ARID-4427   (BSCS-8B)
UPDATE dbo.STUDENTS SET cgpa = 3.88 WHERE id = 38; -- 19-ARID-0906   (BSAI-8A)


SELECT id, arid_number, program, semester, status, cgpa
FROM dbo.STUDENTS
ORDER BY id;

select * from USERS
select * from STUDENTS

SELECT TOP 1 id, user_id, cgpa FROM STUDENTS WHERE user_id = 2;

ALTER TABLE surveys
  ADD COLUMN min_cgpa DECIMAL(4,2) NULL,
  ADD COLUMN max_cgpa DECIMAL(4,2) NULL,
  ADD COLUMN target_audience JSON NULL;

  select * from SURVEYS

  ALTER TABLE surveys ADD
  min_cgpa       DECIMAL(4,2)  NULL,
  max_cgpa       DECIMAL(4,2)  NULL,
  target_audience NVARCHAR(MAX) NULL;
GO



-- 1) Add top-level CGPA columns to SURVEYS only if missing
IF COL_LENGTH('dbo.SURVEYS', 'min_cgpa') IS NULL
BEGIN
    ALTER TABLE dbo.SURVEYS ADD min_cgpa DECIMAL(4,2) NULL;
END;
GO

IF COL_LENGTH('dbo.SURVEYS', 'max_cgpa') IS NULL
BEGIN
    ALTER TABLE dbo.SURVEYS ADD max_cgpa DECIMAL(4,2) NULL;
END;
GO

IF COL_LENGTH('dbo.SURVEYS', 'target_audience') IS NULL
BEGIN
    ALTER TABLE dbo.SURVEYS ADD target_audience NVARCHAR(MAX) NULL;
END;
GO

-- 2) Add the 0.00 - 4.00 check constraint only if missing
IF OBJECT_ID(N'dbo.CK_surveys_cgpa_range', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.SURVEYS ADD CONSTRAINT CK_surveys_cgpa_range
    CHECK (
        (min_cgpa IS NULL OR (min_cgpa >= 0.00 AND min_cgpa <= 4.00))
        AND (max_cgpa IS NULL OR (max_cgpa >= 0.00 AND max_cgpa <= 4.00))
        AND (min_cgpa IS NULL OR max_cgpa IS NULL OR min_cgpa <= max_cgpa)
    );
END;

CREATE TABLE SECTION_ADVISORS (
    id INT IDENTITY(1,1) PRIMARY KEY,
    department NVARCHAR(30) NOT NULL,
    semester NVARCHAR(20) NOT NULL,
    section NVARCHAR(30) NOT NULL,
    teacher_id INT NOT NULL,
    assigned_by INT NULL,
    created_at DATETIME2 DEFAULT SYSDATETIME(),
    CONSTRAINT UQ_SECTION_ADVISOR UNIQUE (department, semester, section)
);
GO

SELECT OBJECT_ID(N'dbo.SECTION_ADVISORS', N'U') AS table_id;
SELECT TOP 5 * FROM dbo.SECTION_ADVISORS;

SELECT COLUMN_NAME, DATA_TYPE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'SECTION_ADVISORS'
ORDER BY ORDINAL_POSITION;


SELECT
  sa.id,
  sa.department,
  sa.semester,
  sa.section,
  sa.teacher_id,
  u.name AS teacher_name,
  u.email AS teacher_email
FROM dbo.SECTION_ADVISORS sa
LEFT JOIN dbo.USERS u ON sa.teacher_id = u.id
ORDER BY sa.department, sa.semester, sa.section;

WITH SeedTeachers (name, email, role, password_hash) AS (
  SELECT N'Dr. Tariq Mehmood',   N'tariq.mehmood@smp.edu',   N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Prof. Nadia Farooq',   N'nadia.farooq@smp.edu',    N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Dr. Kamran Siddiqui',  N'kamran.siddiqui@smp.edu', N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Ms. Hina Mahmood',     N'hina.mahmood@smp.edu',    N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Mr. Bilal Qureshi',    N'bilal.qureshi@smp.edu',   N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Ms. Sana Tariq',       N'sana.tariq@smp.edu',      N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Dr. Faisal Abbasi',    N'faisal.abbasi@smp.edu',   N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Ms. Ayesha Noor',      N'ayesha.noor@smp.edu',     N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Mr. Usman Raza',       N'usman.raza@smp.edu',      N'teacher', N'ChangeMe@123' UNION ALL
  SELECT N'Ms. Zainab Malik',     N'zainab.malik@smp.edu',    N'teacher', N'ChangeMe@123'
)
INSERT INTO dbo.USERS (name, email, role, password_hash)
SELECT s.name, s.email, s.role, s.password_hash
FROM SeedTeachers s
WHERE NOT EXISTS (
  SELECT 1
  FROM dbo.USERS u
  WHERE LOWER(u.email) = LOWER(s.email)
);

SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN ('USERS', 'TEACHERS')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 1. Add 10 teachers to USERS
INSERT INTO USERS (name, email, password, role, created_at)
VALUES
  ('Dr. Tariq Mehmood',  'tariq@smp.edu',   '123456', 'teacher', GETDATE()),
  ('Prof. Nadia Farooq', 'nadia@smp.edu',   '123456', 'teacher', GETDATE()),
  ('Dr. Kamran Siddiqui','kamran@smp.edu',  '123456', 'teacher', GETDATE()),
  ('Ms. Hina Mahmood',   'hina@smp.edu',    '123456', 'teacher', GETDATE()),
  ('Mr. Bilal Qureshi',  'bilal@smp.edu',   '123456', 'teacher', GETDATE()),
  ('Ms. Sana Tariq',     'sana@smp.edu',    '123456', 'teacher', GETDATE()),
  ('Dr. Faisal Abbasi',  'faisal@smp.edu',  '123456', 'teacher', GETDATE()),
  ('Ms. Ayesha Noor',    'ayesha@smp.edu',  '123456', 'teacher', GETDATE()),
  ('Mr. Usman Raza',     'usman@smp.edu',   '123456', 'teacher', GETDATE()),
  ('Ms. Zainab Malik',   'zainab@smp.edu',  '123456', 'teacher', GETDATE());

-- 2. Add matching rows to TEACHERS
INSERT INTO TEACHERS (user_id, teacher_code, designation)
SELECT
  id,
  'TCH-' + CAST(id AS NVARCHAR(10)),
  'Lecturer'
FROM USERS
WHERE role = 'teacher'
  AND id NOT IN (SELECT user_id FROM TEACHERS);

  SELECT
  u.id,
  u.name,
  u.email,
  u.role,
  t.teacher_code,
  t.designation
FROM USERS u
LEFT JOIN TEACHERS t ON t.user_id = u.id
WHERE LOWER(u.role) = 'teacher'
ORDER BY u.id DESC;

INSERT INTO dbo.SECTION_ADVISORS (department, semester, section, teacher_id, created_at)
VALUES
  ('CS', '7th', '7A', 764, SYSDATETIME()), -- Dr. Tariq Mehmood
  ('CS', '7th', '7B', 765, SYSDATETIME()), -- Prof. Nadia Farooq
  ('SE', '5th', '5A', 766, SYSDATETIME()), -- Dr. Kamran Siddiqui
  ('AI', '3rd', '3A', 767, SYSDATETIME()); -- Ms. Hina Mahmood

  SELECT
  sa.id,
  sa.department,
  sa.semester,
  sa.section,
  sa.teacher_id,
  u.name AS teacher_name
FROM dbo.SECTION_ADVISORS sa
LEFT JOIN dbo.USERS u ON u.id = sa.teacher_id
ORDER BY sa.department, sa.semester, sa.section;


select * from TEACHERS

INSERT INTO dbo.SECTION_ADVISORS (department, semester, section, teacher_id, created_at)
VALUES
  ('CS', '7th', '7A', 764, SYSDATETIME()), -- Dr. Tariq Mehmood
  ('CS', '7th', '7B', 765, SYSDATETIME()), -- Prof. Nadia Farooq
  ('SE', '5th', '5A', 766, SYSDATETIME()), -- Dr. Kamran Siddiqui
  ('AI', '3rd', '3A', 767, SYSDATETIME()); -- Ms. Hina Mahmood

  USE [BIIT_Portal];
GO

ALTER TABLE dbo.NOTICES
ADD comments_disabled BIT NOT NULL
CONSTRAINT DF_NOTICES_comments_disabled DEFAULT (0);
GO

ALTER TABLE dbo.NOTICE_REQUESTS
ADD comments_disabled BIT NOT NULL
CONSTRAINT DF_NOTICE_REQUESTS_comments_disabled DEFAULT (0);
GO


select* from STUDENTS

-- 2023-ARID-0323 (7B)
UPDATE students SET technology_track = '["React Native","Web"]' WHERE arid_number = '2023-ARID-0323';

-- 20-ARID-5678 (8B)
UPDATE students SET technology_track = '["Flutter","iOS"]' WHERE arid_number = '20-ARID-5678';

-- 23-ARID-0401 (7A)
UPDATE students SET technology_track = '["React Native"]' WHERE arid_number = '23-ARID-0401';

-- 22-ARID-0904 (7B)
UPDATE students SET technology_track = '["Web","Flutter"]' WHERE arid_number = '22-ARID-0904';

-- 26-ARID-0345 (7A)
UPDATE students SET technology_track = '["iOS","React Native"]' WHERE arid_number = '26-ARID-0345';

-- 26-ARID-0346 (7A)
UPDATE students SET technology_track = '["Web"]' WHERE arid_number = '26-ARID-0346';


SELECT arid_number, section, status, technology_track
FROM students
WHERE status = 'current'
  AND (section LIKE '7%' OR section LIKE '8%');


  -- 2023-ARID-0323 (7B)
UPDATE students SET technology_track = 'React Native' WHERE arid_number = '2023-ARID-0323';

-- 20-ARID-5678 (8B)
UPDATE students SET technology_track = 'Flutter' WHERE arid_number = '20-ARID-5678';

-- 23-ARID-0401 (7A)
UPDATE students SET technology_track = 'React Native' WHERE arid_number = '23-ARID-0401';

-- 22-ARID-0904 (7B)
UPDATE students SET arid_number = '26-ARID-1234' WHERE arid_number = '2026-ARID-1234';

-- 26-ARID-0345 (7A)
UPDATE students SET technology_track = 'iOS' WHERE arid_number = '26-ARID-0345';

-- 26-ARID-0346 (7A)
UPDATE students SET technology_track = 'Web' WHERE arid_number = '26-ARID-0346';

ALTER TABLE NOTICE_REQUESTS
ADD is_priority BIT NOT NULL DEFAULT 0;

ALTER TABLE NOTICES
ADD is_pinned BIT NOT NULL DEFAULT 0,
    pinned_at DATETIME2 NULL;

    select * from STUDENTS
    select * from NOTICES

    ALTER TABLE NOTICES
ADD student_technologies NVARCHAR(MAX) NULL;

ALTER TABLE NOTICE_REQUESTS ADD batch_targets NVARCHAR(MAX) NULL, student_technologies NVARCHAR(MAX) NULL;

SELECT
  TABLE_NAME,
  COLUMN_NAME,
  DATA_TYPE,
  IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN ('NOTICES', 'NOTICE_REQUESTS')
  AND COLUMN_NAME IN (
    'notice_date',
    'alert_before',
    'alert_at',
    'expires_at',
    'batch_targets',
    'student_technologies'
  )
ORDER BY TABLE_NAME, COLUMN_NAME;

IF COL_LENGTH('dbo.NOTICES', 'alert_before') IS NULL
  ALTER TABLE dbo.NOTICES ADD alert_before NVARCHAR(20) NULL;

IF COL_LENGTH('dbo.NOTICES', 'alert_at') IS NULL
  ALTER TABLE dbo.NOTICES ADD alert_at DATETIME2 NULL;

IF COL_LENGTH('dbo.NOTICES', 'expires_at') IS NULL
  ALTER TABLE dbo.NOTICES ADD expires_at DATETIME2 NULL;

IF COL_LENGTH('dbo.NOTICE_REQUESTS', 'alert_before') IS NULL
  ALTER TABLE dbo.NOTICE_REQUESTS ADD alert_before NVARCHAR(20) NULL;

IF COL_LENGTH('dbo.NOTICE_REQUESTS', 'alert_at') IS NULL
  ALTER TABLE dbo.NOTICE_REQUESTS ADD alert_at DATETIME2 NULL;

IF COL_LENGTH('dbo.NOTICE_REQUESTS', 'expires_at') IS NULL
  ALTER TABLE dbo.NOTICE_REQUESTS ADD expires_at DATETIME2 NULL;

  IF OBJECT_ID('dbo.NOTICE_ALERTS_SEEN', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.NOTICE_ALERTS_SEEN (
    id INT IDENTITY(1,1) PRIMARY KEY,
    notice_id INT NOT NULL,
    user_id INT NOT NULL,
    seen_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_NOTICE_ALERTS_SEEN UNIQUE (notice_id, user_id),
    CONSTRAINT FK_NOTICE_ALERTS_SEEN_NOTICE
      FOREIGN KEY (notice_id) REFERENCES dbo.NOTICES(id) ON DELETE CASCADE
  );
END;

SELECT
  fk.name AS fk_name,
  OBJECT_NAME(fk.parent_object_id) AS child_table,
  fk.delete_referential_action_desc AS on_delete
FROM sys.foreign_keys fk
WHERE OBJECT_NAME(fk.referenced_object_id) = 'NOTICES';


-- 1. Confirm scheduling columns exist on both tables
SELECT
  TABLE_NAME,
  COLUMN_NAME,
  DATA_TYPE,
  IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN ('NOTICES', 'NOTICE_REQUESTS')
  AND COLUMN_NAME IN (
    'notice_date',
    'alert_before',
    'alert_at',
    'expires_at',
    'batch_targets',
    'student_technologies'
  )
ORDER BY TABLE_NAME, COLUMN_NAME;

-- 2. Confirm NOTICE_ALERTS_SEEN table exists
SELECT OBJECT_ID('dbo.NOTICE_ALERTS_SEEN', 'U') AS alerts_seen_table_id;

-- 3. Confirm SQL Server UTC vs PKT clocks
SELECT
  SYSUTCDATETIME() AS utc_now,
  SYSDATETIMEOFFSET() AT TIME ZONE 'Pakistan Standard Time' AS pkt_now;




  SELECT TOP 5
  id,
  title,
  status,
  notice_date,
  alert_before,
  alert_at,
  expires_at,
  SYSUTCDATETIME() AS utc_now
FROM dbo.NOTICES
ORDER BY id DESC;



SELECT TOP 1 id, title, status, notice_date, alert_before, alert_at, expires_at, SYSUTCDATETIME() AS utc_now
FROM dbo.NOTICES
ORDER BY id DESC;



-- 1. Add feedback configuration columns to notices
ALTER TABLE notices ADD
  feedback_enabled BIT NOT NULL CONSTRAINT DF_notices_feedback_enabled DEFAULT 0,
  feedback_button_label NVARCHAR(60) NULL,
  feedback_questions NVARCHAR(MAX) NULL;

-- 2. Create two-way feedback table
CREATE TABLE notice_feedback (
  id INT IDENTITY(1,1) PRIMARY KEY,
  notice_id INT NOT NULL,
  student_id INT NOT NULL,
  button_label NVARCHAR(60) NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  answers NVARCHAR(MAX) NULL,
  reviewer_rating INT NULL CHECK (reviewer_rating BETWEEN 1 AND 5),
  reviewer_comment NVARCHAR(MAX) NULL,
  reviewed_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT UQ_notice_feedback_notice_student UNIQUE (notice_id, student_id),
  CONSTRAINT FK_notice_feedback_notice FOREIGN KEY (notice_id) REFERENCES notices(id) ON DELETE CASCADE,
  CONSTRAINT FK_notice_feedback_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE [dbo].[NOTICE_REQUESTS]
ADD [feedback_enabled] [bit] NOT NULL CONSTRAINT [DF_NOTICE_REQUESTS_feedback_enabled] DEFAULT ((0)),
    [feedback_button_label] [nvarchar](60) NULL,
    [feedback_questions] [nvarchar](max) NULL;