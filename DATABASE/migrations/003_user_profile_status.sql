-- =============================================
-- Project: TechGear E-Commerce
-- Module: User Profile and Account Status
-- Migration: 003_user_profile_status.sql
-- Author: Nguyen Tran Gia Huy
-- =============================================

USE [EcommerceDB];
GO

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.users', 'U') IS NULL
        THROW 50001, 'users table is missing.', 1;

    -- User address
    IF COL_LENGTH('dbo.users', 'address') IS NULL
    BEGIN
        ALTER TABLE dbo.users
        ADD address NVARCHAR(500) NULL;
    END;

    -- Account activation status
    IF COL_LENGTH('dbo.users', 'is_active') IS NULL
    BEGIN
        ALTER TABLE dbo.users
        ADD is_active BIT NOT NULL
            CONSTRAINT DF_users_is_active DEFAULT (1);
    END;

    COMMIT TRANSACTION;

    PRINT 'Migration 003 completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO