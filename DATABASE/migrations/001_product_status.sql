-- =============================================
-- Project: TechGear E-Commerce
-- Module: BE01 - Product Management
-- Migration: 001_product_status.sql
-- Author: Nguyen Ha Thai Tuan
-- =============================================

USE EcommerceDB;
GO

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.products', 'U') IS NULL
        THROW 50001, 'products table is missing.', 1;

    IF COL_LENGTH('dbo.products', 'is_active') IS NULL
    BEGIN
        ALTER TABLE dbo.products
        ADD is_active BIT NOT NULL
            CONSTRAINT DF_products_is_active DEFAULT (1);

        PRINT 'Product status column added successfully.';
    END
    ELSE
    BEGIN
        PRINT 'Product status column already exists.';
    END;

    COMMIT TRANSACTION;

    PRINT 'BE01 Product Status migration completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO