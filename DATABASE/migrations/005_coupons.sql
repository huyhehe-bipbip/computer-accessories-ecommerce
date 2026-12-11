-- =============================================
-- Project: TechGear E-Commerce
-- Module: Coupon Management
-- Migration: 005_coupons.sql
-- Author: Nguyen Tran Gia Huy
-- =============================================

USE [EcommerceDB];
GO

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.coupons', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.coupons
        (
            coupon_id INT IDENTITY(1,1) NOT NULL,

            coupon_code NVARCHAR(50) NOT NULL,

            discount_type NVARCHAR(20) NOT NULL,

            discount_value DECIMAL(18,2) NOT NULL,

            min_order_amount DECIMAL(18,2) NOT NULL
                CONSTRAINT DF_coupons_min_order_amount
                DEFAULT (0),

            max_discount_amount DECIMAL(18,2) NULL,

            usage_limit INT NULL,

            used_count INT NOT NULL
                CONSTRAINT DF_coupons_used_count
                DEFAULT (0),

            start_date DATETIME2 NULL,

            end_date DATETIME2 NULL,

            is_active BIT NOT NULL
                CONSTRAINT DF_coupons_is_active
                DEFAULT (1),

            created_at DATETIME2 NOT NULL
                CONSTRAINT DF_coupons_created_at
                DEFAULT (GETDATE()),

            CONSTRAINT PK_coupons
                PRIMARY KEY (coupon_id),

            CONSTRAINT UQ_coupons_coupon_code
                UNIQUE (coupon_code)
        );
    END;

    -- Detect an incomplete existing table.
    IF COL_LENGTH('dbo.coupons', 'coupon_id') IS NULL
       OR COL_LENGTH('dbo.coupons', 'coupon_code') IS NULL
       OR COL_LENGTH('dbo.coupons', 'discount_type') IS NULL
       OR COL_LENGTH('dbo.coupons', 'discount_value') IS NULL
       OR COL_LENGTH('dbo.coupons', 'min_order_amount') IS NULL
       OR COL_LENGTH('dbo.coupons', 'max_discount_amount') IS NULL
       OR COL_LENGTH('dbo.coupons', 'usage_limit') IS NULL
       OR COL_LENGTH('dbo.coupons', 'used_count') IS NULL
       OR COL_LENGTH('dbo.coupons', 'start_date') IS NULL
       OR COL_LENGTH('dbo.coupons', 'end_date') IS NULL
       OR COL_LENGTH('dbo.coupons', 'is_active') IS NULL
       OR COL_LENGTH('dbo.coupons', 'created_at') IS NULL
    BEGIN
        THROW 50003, 'Existing coupons schema is incomplete.', 1;
    END;

    COMMIT TRANSACTION;

    PRINT 'Migration 005 completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO