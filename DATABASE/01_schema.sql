-- =============================================
-- TechGear - 01_schema.sql
-- Tao database EcommerceDB (khop appsettings.json) va cac bang cot loi.
-- Chay lai nhieu lan an toan (idempotent). Chay bang SSMS hoac: sqlcmd -I -i 01_schema.sql
-- Thu tu cai dat: xem README.md
-- =============================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF DB_ID(N'EcommerceDB') IS NULL
BEGIN
    CREATE DATABASE EcommerceDB;
END
GO

USE EcommerceDB;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ---------------------------------------------
-- categories
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.categories (
        category_id   INT IDENTITY(1,1) PRIMARY KEY,
        category_name NVARCHAR(100) NOT NULL UNIQUE,
        description   NVARCHAR(500) NULL,
        image_url     NVARCHAR(500) NULL
    );
END
ELSE
BEGIN
    IF COL_LENGTH(N'dbo.categories', N'description') IS NULL
        ALTER TABLE dbo.categories ADD description NVARCHAR(500) NULL;

    IF COL_LENGTH(N'dbo.categories', N'image_url') IS NULL
        ALTER TABLE dbo.categories ADD image_url NVARCHAR(500) NULL;
END
GO

-- ---------------------------------------------
-- products
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.products', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.products (
        product_id     INT IDENTITY(1,1) PRIMARY KEY,
        product_name   NVARCHAR(200) NOT NULL,
        description    NVARCHAR(MAX) NULL,
        guest_price    DECIMAL(18,2) NOT NULL CHECK (guest_price >= 0),
        member_price   DECIMAL(18,2) NOT NULL CHECK (member_price >= 0),
        stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        category_id    INT NOT NULL,
        image_url      NVARCHAR(500) NULL,
        status         NVARCHAR(20) NOT NULL DEFAULT N'Active',
        is_active      BIT NOT NULL DEFAULT 1,
        created_at     DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_products_categories FOREIGN KEY (category_id)
            REFERENCES dbo.categories(category_id)
    );
END
ELSE
BEGIN
    IF COL_LENGTH(N'dbo.products', N'image_url') IS NULL
        ALTER TABLE dbo.products ADD image_url NVARCHAR(500) NULL;

    IF COL_LENGTH(N'dbo.products', N'status') IS NULL
        ALTER TABLE dbo.products ADD status NVARCHAR(20) NOT NULL DEFAULT N'Active';

    IF COL_LENGTH(N'dbo.products', N'is_active') IS NULL
        ALTER TABLE dbo.products ADD is_active BIT NOT NULL DEFAULT 1;

    IF COL_LENGTH(N'dbo.products', N'created_at') IS NULL
        ALTER TABLE dbo.products ADD created_at DATETIME NOT NULL DEFAULT GETDATE();
END
GO

-- ---------------------------------------------
-- users (khop migration 000 + 003)
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        user_id       INT IDENTITY(1,1) PRIMARY KEY,
        full_name     NVARCHAR(100) NOT NULL,
        email         NVARCHAR(150) NOT NULL UNIQUE,
        password_hash NVARCHAR(255) NOT NULL,
        phone_number  NVARCHAR(20) NULL,
        address       NVARCHAR(500) NULL,
        created_at    DATETIME NULL DEFAULT GETDATE(),
        role          NVARCHAR(20) NOT NULL DEFAULT N'Member',
        is_active     BIT NOT NULL DEFAULT 1
    );
END
GO

-- ---------------------------------------------
-- coupons (khop Models/Coupon.cs + migration 005)
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.coupons', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.coupons (
        coupon_id           INT IDENTITY(1,1) NOT NULL,
        coupon_code         NVARCHAR(50) NOT NULL,
        discount_type       NVARCHAR(20) NOT NULL,
        discount_value      DECIMAL(18,2) NOT NULL,
        min_order_amount    DECIMAL(18,2) NOT NULL CONSTRAINT DF_coupons_min_order_amount DEFAULT (0),
        max_discount_amount DECIMAL(18,2) NULL,
        usage_limit         INT NULL,
        used_count          INT NOT NULL CONSTRAINT DF_coupons_used_count DEFAULT (0),
        start_date          DATETIME2 NULL,
        end_date            DATETIME2 NULL,
        is_active           BIT NOT NULL CONSTRAINT DF_coupons_is_active DEFAULT (1),
        created_at          DATETIME2 NOT NULL CONSTRAINT DF_coupons_created_at DEFAULT (GETDATE()),
        CONSTRAINT PK_coupons PRIMARY KEY (coupon_id),
        CONSTRAINT UQ_coupons_coupon_code UNIQUE (coupon_code)
    );
END
ELSE
BEGIN
    -- Nang cap bang coupons cu (min_order / expiry_date) len dung schema cua migration 005.
    IF COL_LENGTH(N'dbo.coupons', N'min_order_amount') IS NULL AND COL_LENGTH(N'dbo.coupons', N'min_order') IS NOT NULL
        EXEC sp_rename N'dbo.coupons.min_order', N'min_order_amount', N'COLUMN';

    IF COL_LENGTH(N'dbo.coupons', N'end_date') IS NULL AND COL_LENGTH(N'dbo.coupons', N'expiry_date') IS NOT NULL
        EXEC sp_rename N'dbo.coupons.expiry_date', N'end_date', N'COLUMN';

    IF COL_LENGTH(N'dbo.coupons', N'min_order_amount') IS NULL
        ALTER TABLE dbo.coupons ADD min_order_amount DECIMAL(18,2) NOT NULL CONSTRAINT DF_coupons_min_order_amount DEFAULT (0);
    IF COL_LENGTH(N'dbo.coupons', N'max_discount_amount') IS NULL
        ALTER TABLE dbo.coupons ADD max_discount_amount DECIMAL(18,2) NULL;
    IF COL_LENGTH(N'dbo.coupons', N'usage_limit') IS NULL
        ALTER TABLE dbo.coupons ADD usage_limit INT NULL;
    IF COL_LENGTH(N'dbo.coupons', N'used_count') IS NULL
        ALTER TABLE dbo.coupons ADD used_count INT NOT NULL CONSTRAINT DF_coupons_used_count DEFAULT (0);
    IF COL_LENGTH(N'dbo.coupons', N'start_date') IS NULL
        ALTER TABLE dbo.coupons ADD start_date DATETIME2 NULL;
    IF COL_LENGTH(N'dbo.coupons', N'end_date') IS NULL
        ALTER TABLE dbo.coupons ADD end_date DATETIME2 NULL;
    IF COL_LENGTH(N'dbo.coupons', N'is_active') IS NULL
        ALTER TABLE dbo.coupons ADD is_active BIT NOT NULL CONSTRAINT DF_coupons_is_active DEFAULT (1);
    IF COL_LENGTH(N'dbo.coupons', N'created_at') IS NULL
        ALTER TABLE dbo.coupons ADD created_at DATETIME2 NOT NULL CONSTRAINT DF_coupons_created_at DEFAULT (GETDATE());
END
GO

-- ---------------------------------------------
-- orders (khop Models/Order.cs + migration 004)
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.orders (
        order_id         INT IDENTITY(1,1) PRIMARY KEY,
        customer_name    NVARCHAR(100) NOT NULL,
        phone_number     NVARCHAR(20) NOT NULL,
        shipping_address NVARCHAR(500) NOT NULL,
        total_amount     DECIMAL(18,2) NOT NULL CHECK (total_amount >= 0),
        order_status     NVARCHAR(50) NULL DEFAULT N'Pending',
        created_at       DATETIME NULL DEFAULT GETDATE(),
        user_id          INT NULL,
        payment_method   NVARCHAR(20) NOT NULL CONSTRAINT DF_orders_payment_method DEFAULT (N'COD'),
        payment_status   NVARCHAR(20) NOT NULL CONSTRAINT DF_orders_payment_status DEFAULT (N'Pending'),
        discount_amount  DECIMAL(18,2) NOT NULL CONSTRAINT DF_orders_discount_amount DEFAULT (0),
        shipping_fee     DECIMAL(18,2) NOT NULL CONSTRAINT DF_orders_shipping_fee DEFAULT (30000),
        coupon_code      NVARCHAR(50) NULL,
        CONSTRAINT FK_orders_users FOREIGN KEY (user_id)
            REFERENCES dbo.users(user_id)
    );
END
GO

-- ---------------------------------------------
-- order_items
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.order_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_items (
        order_item_id INT IDENTITY(1,1) PRIMARY KEY,
        order_id      INT NULL,
        product_id    INT NULL,
        quantity      INT NOT NULL CHECK (quantity > 0),
        unit_price    DECIMAL(18,2) NOT NULL CHECK (unit_price >= 0),
        CONSTRAINT FK_order_items_orders FOREIGN KEY (order_id)
            REFERENCES dbo.orders(order_id) ON DELETE CASCADE,
        CONSTRAINT FK_order_items_products FOREIGN KEY (product_id)
            REFERENCES dbo.products(product_id)
    );
END
GO

-- ---------------------------------------------
-- cart_items (khop Models/CartItem.cs + migration 002)
-- Guest: session_id co gia tri, user_id NULL. Member: user_id co gia tri, session_id NULL.
-- ---------------------------------------------
IF OBJECT_ID(N'dbo.cart_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.cart_items (
        cart_id    INT IDENTITY(1,1) NOT NULL,
        session_id NVARCHAR(100) NULL,
        user_id    INT NULL,
        product_id INT NOT NULL,
        quantity   INT NOT NULL,
        CONSTRAINT PK_cart_items PRIMARY KEY (cart_id),
        CONSTRAINT FK_cart_items_products FOREIGN KEY (product_id)
            REFERENCES dbo.products(product_id) ON DELETE CASCADE
    );
END
ELSE
BEGIN
    -- Nang cap bang cart_items kieu cu (cart_item_id, user_id NOT NULL, khong co session_id).
    IF COL_LENGTH(N'dbo.cart_items', N'cart_id') IS NULL AND COL_LENGTH(N'dbo.cart_items', N'cart_item_id') IS NOT NULL
        EXEC sp_rename N'dbo.cart_items.cart_item_id', N'cart_id', N'COLUMN';

    IF COL_LENGTH(N'dbo.cart_items', N'session_id') IS NULL
        ALTER TABLE dbo.cart_items ADD session_id NVARCHAR(100) NULL;

    IF EXISTS (SELECT 1 FROM sys.columns
               WHERE object_id = OBJECT_ID(N'dbo.cart_items') AND name = N'user_id' AND is_nullable = 0)
        ALTER TABLE dbo.cart_items ALTER COLUMN user_id INT NULL;
END
GO

IF OBJECT_ID(N'dbo.FK_cart_items_users', N'F') IS NULL
    ALTER TABLE dbo.cart_items WITH CHECK ADD CONSTRAINT FK_cart_items_users
        FOREIGN KEY (user_id) REFERENCES dbo.users(user_id);
GO

IF OBJECT_ID(N'dbo.CK_cart_items_quantity', N'C') IS NULL
    ALTER TABLE dbo.cart_items WITH CHECK ADD CONSTRAINT CK_cart_items_quantity CHECK (quantity > 0);
GO

IF OBJECT_ID(N'dbo.CK_cart_items_owner', N'C') IS NULL
    ALTER TABLE dbo.cart_items WITH CHECK ADD CONSTRAINT CK_cart_items_owner
        CHECK ((user_id IS NULL AND session_id IS NOT NULL) OR (user_id IS NOT NULL AND session_id IS NULL));
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.cart_items') AND name = N'UX_cart_items_guest')
    CREATE UNIQUE NONCLUSTERED INDEX UX_cart_items_guest
        ON dbo.cart_items(session_id, product_id) WHERE session_id IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.cart_items') AND name = N'UX_cart_items_member')
    CREATE UNIQUE NONCLUSTERED INDEX UX_cart_items_member
        ON dbo.cart_items(user_id, product_id) WHERE user_id IS NOT NULL;
GO

PRINT N'01_schema.sql completed (EcommerceDB).';
GO
