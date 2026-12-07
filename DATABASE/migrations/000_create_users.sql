USE [EcommerceDB];
GO

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.users', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.users
        (
            user_id INT IDENTITY(1,1) PRIMARY KEY,

            full_name NVARCHAR(100) NOT NULL,

            email NVARCHAR(150) NOT NULL UNIQUE,

            password_hash NVARCHAR(255) NOT NULL,

            phone_number NVARCHAR(20) NULL,

            created_at DATETIME NULL DEFAULT GETDATE(),

            role NVARCHAR(20) NOT NULL DEFAULT 'Member'
        );

        PRINT 'Users table created successfully.';
    END
    ELSE
    BEGIN
        PRINT 'Users table already exists.';
    END;

    COMMIT TRANSACTION;

    PRINT 'Migration 000 completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO