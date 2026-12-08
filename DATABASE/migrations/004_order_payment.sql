-- =============================================
-- Project: TechGear E-Commerce
-- Module: Order and Payment Management
-- Migration: 004_order_payment.sql
-- Author: Nguyen Tran Gia Huy
-- =============================================

USE [EcommerceDB];
GO

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.orders', 'U') IS NULL
        THROW 50001, 'orders table is missing.', 1;

    IF OBJECT_ID('dbo.users', 'U') IS NULL
        THROW 50002, 'users table is missing.', 1;

    -- Member ownership. NULL represents Guest orders.
    IF COL_LENGTH('dbo.orders', 'user_id') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD user_id INT NULL;
    END;

    -- Payment method
    IF COL_LENGTH('dbo.orders', 'payment_method') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD payment_method NVARCHAR(20) NOT NULL
            CONSTRAINT DF_orders_payment_method
            DEFAULT ('COD');
    END;

    -- Payment status
    IF COL_LENGTH('dbo.orders', 'payment_status') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD payment_status NVARCHAR(20) NOT NULL
            CONSTRAINT DF_orders_payment_status
            DEFAULT ('Pending');
    END;

    -- Discount amount
    IF COL_LENGTH('dbo.orders', 'discount_amount') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD discount_amount DECIMAL(18,2) NOT NULL
            CONSTRAINT DF_orders_discount_amount
            DEFAULT (0);
    END;

    -- Shipping fee
    IF COL_LENGTH('dbo.orders', 'shipping_fee') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD shipping_fee DECIMAL(18,2) NOT NULL
            CONSTRAINT DF_orders_shipping_fee
            DEFAULT (30000);
    END;

    -- Preserve the coupon code in order history
    IF COL_LENGTH('dbo.orders', 'coupon_code') IS NULL
    BEGIN
        ALTER TABLE dbo.orders
        ADD coupon_code NVARCHAR(50) NULL;
    END;

    -- Create foreign key only when it does not exist
    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_key_columns
        WHERE parent_object_id = OBJECT_ID('dbo.orders')
          AND referenced_object_id = OBJECT_ID('dbo.users')
          AND COL_NAME(
              parent_object_id,
              parent_column_id
          ) = 'user_id'
          AND COL_NAME(
              referenced_object_id,
              referenced_column_id
          ) = 'user_id'
    )
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.orders
            WITH CHECK ADD CONSTRAINT FK_orders_users
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(user_id);
        ';
    END;

    COMMIT TRANSACTION;

    PRINT 'Migration 004 completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO