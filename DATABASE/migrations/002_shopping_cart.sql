-- =============================================
-- Project: TechGear E-Commerce
-- Module: BE02 - Shopping Cart
-- Migration: 002_shopping_cart.sql
-- Author: Nguyen Ha Thai Tuan
-- =============================================

USE EcommerceDB;
GO

SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET ARITHABORT ON;
SET NUMERIC_ROUNDABORT OFF;

BEGIN TRY

    BEGIN TRANSACTION;

    -- 1. Check required tables
    IF OBJECT_ID('dbo.cart_items', 'U') IS NULL
        THROW 50001, 'cart_items table is missing.', 1;

    IF OBJECT_ID('dbo.users', 'U') IS NULL
        THROW 50002, 'users table is missing.', 1;

    IF OBJECT_ID('dbo.products', 'U') IS NULL
        THROW 50003, 'products table is missing.', 1;

    IF COL_LENGTH('dbo.products', 'is_active') IS NULL
        THROW 50004, 'Apply BE01 product status migration first.', 1;

    -- 2. Add Member ownership column
    IF COL_LENGTH('dbo.cart_items', 'user_id') IS NULL
    BEGIN
        ALTER TABLE dbo.cart_items
        ADD user_id INT NULL;
    END;

    -- 3. Guest session column (add if missing) and allow NULL
    IF COL_LENGTH('dbo.cart_items', 'session_id') IS NULL
    BEGIN
        ALTER TABLE dbo.cart_items
        ADD session_id NVARCHAR(100) NULL;
    END;

    IF EXISTS (
        SELECT 1
        FROM sys.columns
        WHERE object_id = OBJECT_ID('dbo.cart_items')
          AND name = 'session_id'
          AND is_nullable = 0
    )
    BEGIN
        ALTER TABLE dbo.cart_items
        ALTER COLUMN session_id NVARCHAR(100) NULL;
    END;

    -- 4. Require a valid product ID
    IF EXISTS (
        SELECT 1
        FROM sys.columns
        WHERE object_id = OBJECT_ID('dbo.cart_items')
          AND name = 'product_id'
          AND is_nullable = 1
    )
    BEGIN
        ALTER TABLE dbo.cart_items
        ALTER COLUMN product_id INT NOT NULL;
    END;

    -- 5. Add Member foreign key
    IF OBJECT_ID('dbo.FK_cart_items_users', 'F') IS NULL
    BEGIN
        EXEC sp_executesql N'
            ALTER TABLE dbo.cart_items
            WITH CHECK ADD CONSTRAINT FK_cart_items_users
            FOREIGN KEY (user_id)
            REFERENCES dbo.users(user_id);
        ';
    END;

    -- 6. Validate cart quantity
    IF OBJECT_ID('dbo.CK_cart_items_quantity', 'C') IS NULL
    BEGIN
        ALTER TABLE dbo.cart_items
        WITH CHECK ADD CONSTRAINT CK_cart_items_quantity
        CHECK (quantity > 0);
    END;

    -- 7. Require exactly one cart owner
    IF OBJECT_ID('dbo.CK_cart_items_owner', 'C') IS NULL
    BEGIN
        EXEC sp_executesql N'
            ALTER TABLE dbo.cart_items
            WITH CHECK ADD CONSTRAINT CK_cart_items_owner
            CHECK (
                (user_id IS NULL AND session_id IS NOT NULL)
                OR
                (user_id IS NOT NULL AND session_id IS NULL)
            );
        ';
    END;

    -- 8. Prevent duplicate Guest cart products
    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID('dbo.cart_items')
          AND name = 'UX_cart_items_guest'
    )
    BEGIN
        EXEC sp_executesql N'
            CREATE UNIQUE NONCLUSTERED INDEX UX_cart_items_guest
            ON dbo.cart_items(session_id, product_id)
            WHERE session_id IS NOT NULL;
        ';
    END;

    -- 9. Prevent duplicate Member cart products
    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID('dbo.cart_items')
          AND name = 'UX_cart_items_member'
    )
    BEGIN
        EXEC sp_executesql N'
            CREATE UNIQUE NONCLUSTERED INDEX UX_cart_items_member
            ON dbo.cart_items(user_id, product_id)
            WHERE user_id IS NOT NULL;
        ';
    END;

    COMMIT TRANSACTION;

    PRINT 'BE02 Shopping Cart migration completed successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    PRINT 'BE02 Shopping Cart migration failed.';

    THROW;

END CATCH;
GO