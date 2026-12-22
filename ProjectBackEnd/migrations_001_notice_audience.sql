-- Run this once against an EXISTING BIIT_Portal database before starting the updated backend.
-- Fresh databases created from database.sql already contain these columns.
USE BIIT_Portal;
GO

IF COL_LENGTH('dbo.NOTICES', 'department_mode') IS NULL
    ALTER TABLE dbo.NOTICES ADD department_mode NVARCHAR(10) NOT NULL
        CONSTRAINT DF_NOTICES_department_mode DEFAULT 'all';
GO
IF COL_LENGTH('dbo.NOTICES', 'department_targets') IS NULL
    ALTER TABLE dbo.NOTICES ADD department_targets NVARCHAR(MAX) NOT NULL
        CONSTRAINT DF_NOTICES_department_targets DEFAULT '[]';
GO
IF COL_LENGTH('dbo.NOTICE_REQUESTS', 'department_mode') IS NULL
    ALTER TABLE dbo.NOTICE_REQUESTS ADD department_mode NVARCHAR(10) NOT NULL
        CONSTRAINT DF_NOTICE_REQUESTS_department_mode DEFAULT 'all';
GO
IF COL_LENGTH('dbo.NOTICE_REQUESTS', 'department_targets') IS NULL
    ALTER TABLE dbo.NOTICE_REQUESTS ADD department_targets NVARCHAR(MAX) NOT NULL
        CONSTRAINT DF_NOTICE_REQUESTS_department_targets DEFAULT '[]';
GO

-- Existing student queries already use this display field; add it if the original database did not have it.
IF COL_LENGTH('dbo.STUDENTS', 'department') IS NULL
    ALTER TABLE dbo.STUDENTS ADD department NVARCHAR(100) NULL;
GO
UPDATE dbo.STUDENTS SET department = 'Computer Science' WHERE program = 'BSCS' AND (department IS NULL OR department = '');
UPDATE dbo.STUDENTS SET department = 'Software Engineering' WHERE program = 'BSSE' AND (department IS NULL OR department = '');
UPDATE dbo.STUDENTS SET department = 'Alumni' WHERE program = 'ALUMNI' AND (department IS NULL OR department = '');
GO

-- Image URLs can be longer than the original 255-character field.
ALTER TABLE dbo.NOTICES ALTER COLUMN image_url NVARCHAR(500) NULL;
ALTER TABLE dbo.NOTICE_REQUESTS ALTER COLUMN image_url NVARCHAR(500) NULL;
GO
