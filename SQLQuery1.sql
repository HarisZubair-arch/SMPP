-- Survey feature ke tables hatane ka script.
-- PEHLE: database ka backup lo (SSMS: Database par right click > Tasks > Back Up).
-- USE ke baad apne database ka naam likho.
USE BIIT_Portal;
GO

-- Tarteeb zaroori hai: pehle child tables (jin mein foreign key hai), phir parent.
IF OBJECT_ID('dbo.SurveyVotes',   'U') IS NOT NULL DROP TABLE dbo.SurveyVotes;
IF OBJECT_ID('dbo.SurveyOptions', 'U') IS NOT NULL DROP TABLE dbo.SurveyOptions;
IF OBJECT_ID('dbo.Surveys',       'U') IS NOT NULL DROP TABLE dbo.Surveys;
GO

-- Check: ye query koi row na de to teeno tables hat gaye.
SELECT name FROM sys.tables WHERE name LIKE 'Survey%';

create table SURVEYS (

id int identity(1,1) primary key,
title Nvarchar(150) not null,
created_by int not null foreign key references USERS(id),
status  Nvarchar(20) not null default 'active',
department_mode Nvarchar(10) not null default 'all',
department_targets Nvarchar(MAX) null,
semester_from Nvarchar(10) null,
semester_to Nvarchar(10) null,
gender Nvarchar not null default 'ALL',
created_at datetime not null default GETDATE()


);


create table SURVEY_OPTIONS (

id int identity(1,1) primary key,
survey_id int not null foreign key references SURVEYS(id),
options_text Nvarchar(200) not null

);


create table SURVEY_VOTES (

id int identity(1,1) primary key,
survey_id int not null foreign key references SURVEYS(id),
option_id int not null foreign key references SURVEY_OPTIONS(id),
user_id int not null foreign key references USERS(id),
voted_at datetime not null default GETDATE(),
constraint UQ_SURVEY_USER unique (survey_id, user_id)

);

SELECT id, name, role FROM USERS WHERE role = 'admin';

INSERT INTO SURVEYS (title, created_by, department_mode, department_targets)
VALUES ('Test survey', 1, 'include', '["BSCS"]');

INSERT INTO SURVEY_OPTIONS (survey_id, options_text)
VALUES (1, 'Yes'), (1, 'No');

SELECT * FROM SURVEYS;
SELECT * FROM SURVEY_OPTIONS;

SELECT name FROM sys.tables WHERE name LIKE '%SURVEY%';

DROP TABLE IF EXISTS dbo.SURVEY_VOTES;
DROP TABLE IF EXISTS dbo.SURVEY_OPTIONS;
DROP TABLE IF EXISTS dbo.SURVEYS;
GO

SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'SURVEYS';

SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME LIKE 'SURVEY%'
ORDER BY TABLE_NAME, ORDINAL_POSITION;


CREATE TABLE SURVEYS (
    id                  INT IDENTITY(1,1) PRIMARY KEY,
    title               NVARCHAR(150) NOT NULL,
    created_by          INT NOT NULL FOREIGN KEY REFERENCES USERS(id),
    status              NVARCHAR(20)  NOT NULL DEFAULT 'active',
    department_mode     NVARCHAR(10)  NOT NULL DEFAULT 'all',
    department_targets  NVARCHAR(MAX) NULL,
    semester_from       NVARCHAR(10)  NULL,
    semester_to         NVARCHAR(10)  NULL,
    gender              NVARCHAR(20)  NOT NULL DEFAULT 'All',
    created_at          DATETIME      NOT NULL DEFAULT GETDATE()
);
GO

CREATE TABLE SURVEY_OPTIONS (
    id           INT IDENTITY(1,1) PRIMARY KEY,
    survey_id    INT NOT NULL FOREIGN KEY REFERENCES SURVEYS(id),
    option_text  NVARCHAR(200) NOT NULL
);
GO

CREATE TABLE SURVEY_VOTES (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    survey_id   INT NOT NULL FOREIGN KEY REFERENCES SURVEYS(id),
    option_id   INT NOT NULL FOREIGN KEY REFERENCES SURVEY_OPTIONS(id),
    user_id     INT NOT NULL FOREIGN KEY REFERENCES USERS(id),
    voted_at    DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT UQ_SURVEY_USER UNIQUE (survey_id, user_id)
);
GO

SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME LIKE 'SURVEY_OPTIONS%'
ORDER BY TABLE_NAME, ORDINAL_POSITION;

INSERT INTO SURVEYS (title, created_by, department_mode, department_targets)
VALUES ('Test survey', 1, 'include', '["BSCS"]');

INSERT INTO SURVEY_OPTIONS (survey_id, option_text) VALUES (1, 'Yes'), (1, 'No');

INSERT INTO SURVEY_VOTES (survey_id, option_id, user_id) VALUES (1, 1, 5);
INSERT INTO SURVEY_VOTES (survey_id, option_id, user_id) VALUES (1, 2, 5);  -- must FAIL

SELECT * FROM USERS
SELECT * FROM STUDENTS
SELECT * FROM SURVEY_OPTIONS;

SELECT id, survey_id, option_text FROM SURVEY_OPTIONS;
SELECT id, name FROM USERS WHERE role = 'student';

SELECT * FROM COURSE;


create table COURSE (

id int identity(1,1) primary key,
title Nvarchar(100) NOT NULL,
user_id int not null foreign key references STUDENTS(id),
grade Nvarchar(200) not null

);


INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 2, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 2, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 2, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 2, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 2, 'A');

INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 3, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 3, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 3, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 3, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 3, 'A');

INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 4, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 4, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 4, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 4, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 4, 'A');



INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 22, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 22, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 22, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 22, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 22, 'C');

INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 28, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 28, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 28, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 28, 'C');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 28, 'A');

INSERT INTO COURSE (title, user_id, grade)
VALUES ('Mobile App Development', 29, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Data Structure And Algorithms', 29, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Programing Fundamental', 29, 'C');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Professional Practices', 29, 'A');
INSERT INTO COURSE (title, user_id, grade)
VALUES ('Linear Algebra', 29, 'A');


ALTER TABLE NOTICES ADD require_min_three_a BIT NOT NULL DEFAULT 0;
ALTER TABLE NOTICES ADD forbid_c_grade BIT NOT NULL DEFAULT 0;



delete from  COURSE

