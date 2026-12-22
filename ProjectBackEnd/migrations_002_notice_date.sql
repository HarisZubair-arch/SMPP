-- Run once against BIIT_Portal after migrations_001_notice_audience.sql.
-- The date is optional: notices without an event/deadline date have no reminder.
USE BIIT_Portal;
GO
IF COL_LENGTH('dbo.NOTICES', 'notice_date') IS NULL
    ALTER TABLE dbo.NOTICES ADD notice_date DATE NULL;
GO
