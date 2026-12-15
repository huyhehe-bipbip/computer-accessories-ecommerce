IF DB_ID(N'TechGearDB') IS NULL
BEGIN
    CREATE DATABASE TechGearDB;
END
GO

USE TechGearDB;
GO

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

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        user_id       INT IDENTITY(1,1) PRIMARY KEY,
        full_name     NVARCHAR(150) NOT NULL,
        email         NVARCHAR(150) NOT NULL UNIQUE,
        password_hash NVARCHAR(500) NOT NULL,
        phone_number  NVARCHAR(20) NULL,
        address       NVARCHAR(500) NULL,
        role          NVARCHAR(20) NOT NULL DEFAULT N'Member',
        is_active     BIT NOT NULL DEFAULT 1,
        created_at    DATETIME NOT NULL DEFAULT GETDATE()
    );
END
GO

IF OBJECT_ID(N'dbo.coupons', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.coupons (
        coupon_id      INT IDENTITY(1,1) PRIMARY KEY,
        coupon_code    NVARCHAR(50) NOT NULL UNIQUE,
        discount_type  NVARCHAR(20) NOT NULL DEFAULT N'Percent',
        discount_value DECIMAL(18,2) NOT NULL CHECK (discount_value >= 0),
        min_order      DECIMAL(18,2) NOT NULL DEFAULT 0,
        expiry_date    DATETIME NULL,
        is_active      BIT NOT NULL DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.orders (
        order_id         INT IDENTITY(1,1) PRIMARY KEY,
        user_id          INT NULL,
        customer_name    NVARCHAR(150) NOT NULL,
        phone_number     NVARCHAR(20) NOT NULL,
        shipping_address NVARCHAR(500) NOT NULL,
        total_amount     DECIMAL(18,2) NOT NULL CHECK (total_amount >= 0),
        order_status     NVARCHAR(30) NOT NULL DEFAULT N'Pending',
        coupon_code      NVARCHAR(50) NULL,
        created_at       DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_orders_users FOREIGN KEY (user_id)
            REFERENCES dbo.users(user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.order_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_items (
        order_item_id INT IDENTITY(1,1) PRIMARY KEY,
        order_id      INT NOT NULL,
        product_id    INT NOT NULL,
        quantity      INT NOT NULL CHECK (quantity > 0),
        unit_price    DECIMAL(18,2) NOT NULL CHECK (unit_price >= 0),
        CONSTRAINT FK_order_items_orders FOREIGN KEY (order_id)
            REFERENCES dbo.orders(order_id) ON DELETE CASCADE,
        CONSTRAINT FK_order_items_products FOREIGN KEY (product_id)
            REFERENCES dbo.products(product_id)
    );
END
GO

IF OBJECT_ID(N'dbo.cart_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.cart_items (
        cart_item_id INT IDENTITY(1,1) PRIMARY KEY,
        user_id      INT NOT NULL,
        product_id   INT NOT NULL,
        quantity     INT NOT NULL CHECK (quantity > 0),
        created_at   DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_cart_items_users FOREIGN KEY (user_id)
            REFERENCES dbo.users(user_id) ON DELETE CASCADE,
        CONSTRAINT FK_cart_items_products FOREIGN KEY (product_id)
            REFERENCES dbo.products(product_id) ON DELETE CASCADE
    );
END
GO