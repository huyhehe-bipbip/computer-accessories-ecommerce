USE EcommerceDB;
GO

IF OBJECT_ID('orders', 'U') IS NULL
BEGIN
    CREATE TABLE orders (
        order_id INT IDENTITY(1,1) PRIMARY KEY,
        customer_name NVARCHAR(100) NOT NULL,
        phone_number NVARCHAR(20) NOT NULL,
        shipping_address NVARCHAR(500) NOT NULL,
        total_amount DECIMAL(18,2) NOT NULL,
        order_status NVARCHAR(50) DEFAULT 'Pending',
        created_at DATETIME DEFAULT GETDATE()
    );
END
GO

IF OBJECT_ID('order_items', 'U') IS NULL
BEGIN
    CREATE TABLE order_items (
        order_item_id INT IDENTITY(1,1) PRIMARY KEY,
        order_id INT FOREIGN KEY REFERENCES orders(order_id),
        product_id INT FOREIGN KEY REFERENCES products(product_id),
        quantity INT NOT NULL,
        unit_price DECIMAL(18,2) NOT NULL
    );
END
GO