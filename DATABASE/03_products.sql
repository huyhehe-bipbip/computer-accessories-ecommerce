USE EcommerceDB;
GO

IF NOT EXISTS (SELECT 1 FROM categories)
BEGIN
    INSERT INTO categories (category_name) VALUES
    (N'Bàn phím cơ'),
    (N'Chuột gaming'),
    (N'Tai nghe');
END
GO

IF NOT EXISTS (SELECT 1 FROM products)
BEGIN
    DECLARE @CatKeyboard INT = (SELECT TOP 1 category_id FROM categories WHERE category_name = N'Bàn phím cơ');
    DECLARE @CatMouse INT = (SELECT TOP 1 category_id FROM categories WHERE category_name = N'Chuột gaming');
    DECLARE @CatHeadset INT = (SELECT TOP 1 category_id FROM categories WHERE category_name = N'Tai nghe');

    INSERT INTO products (product_name, description, image_url, guest_price, member_price, stock_quantity, category_id) VALUES
    (N'Bàn phím cơ Keychron K2', N'Bàn phím cơ không dây layout 75%, switch Gateron Brown', N'/images/keychron-k2.jpg', 1850000, 1650000, 50, @CatKeyboard),
    (N'Chuột Logitech G Pro X', N'Chuột gaming không dây siêu nhẹ 63g, cảm biến HERO 25K', N'/images/g-pro-x.jpg', 2990000, 2790000, 30, @CatMouse),
    (N'Tai nghe HyperX Cloud II', N'Tai nghe gaming giả lập âm thanh vòm 7.1, micro khử ồn', N'/images/hyperx-cloud2.jpg', 1990000, 1790000, 20, @CatHeadset),
    (N'Chuột Razer DeathAdder V3', N'Chuột công thái học chuyên FPS, trọng lượng nhẹ', N'/images/razer-dav3.jpg', 2490000, 2290000, 25, @CatMouse);
END
GO