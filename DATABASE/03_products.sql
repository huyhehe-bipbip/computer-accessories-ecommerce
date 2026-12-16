-- =============================================
-- TechGear - 03_products.sql
-- Seed 6 danh muc + 27 san pham. KHONG xoa du lieu cua nguoi dung:
--   * chi them danh muc/san pham con thieu (so khop theo ten), chay lai nhieu lan an toan;
--   * khong dung toi orders, order_items, cart_items.
--
-- CANH BAO: dat @ResetCatalog = 1 se XOA TOAN BO cart_items, order_items, products, categories
-- (ke ca san pham/danh muc do Admin tao) roi seed lai tu dau. Chi dung cho DB demo/phat trien.
-- =============================================
USE EcommerceDB;
GO

SET NOCOUNT ON;

DECLARE @ResetCatalog BIT = 0;   -- 0 = giu du lieu hien co (mac dinh); 1 = XOA va seed lai

BEGIN TRANSACTION;

BEGIN TRY
    IF @ResetCatalog = 1
    BEGIN
        PRINT N'CANH BAO: @ResetCatalog = 1 - dang xoa cart_items, order_items, products, categories.';

        IF OBJECT_ID(N'dbo.cart_items', N'U') IS NOT NULL
            DELETE FROM dbo.cart_items;

        IF OBJECT_ID(N'dbo.order_items', N'U') IS NOT NULL
            DELETE FROM dbo.order_items;

        DELETE FROM dbo.products;
        DBCC CHECKIDENT (N'dbo.products', RESEED, 0);

        DELETE FROM dbo.categories;
        DBCC CHECKIDENT (N'dbo.categories', RESEED, 0);
    END

    DECLARE @cat TABLE (category_name NVARCHAR(100), description NVARCHAR(500), image_url NVARCHAR(500));
    INSERT INTO @cat (category_name, description, image_url)
    VALUES
        (N'Keyboards', N'Custom mechanical, optical, and wireless gaming keyboards', N'/images/categories/keyboards.png'),
        (N'Gaming Mice', N'Ultra-lightweight wireless and wired esports gaming mice', N'/images/categories/gaming-mice.png'),
        (N'Headsets', N'Low-latency wireless headsets and studio gaming audio gear', N'/images/categories/headsets.png'),
        (N'Monitors', N'High-refresh-rate OLED and IPS esports gaming monitors', N'/images/categories/monitors.png'),
        (N'Controllers', N'Pro wireless gamepads for PC, PlayStation, and Xbox', N'/images/categories/controllers.png'),
        (N'Accessories', N'Esports mousepads, Stream Decks, coiled cables, and GPU brackets', N'/images/categories/accessories.png');

    -- Them danh muc con thieu; bo sung mo ta/anh cho danh muc co san neu dang de trong.
    INSERT INTO dbo.categories (category_name, description, image_url)
    SELECT s.category_name, s.description, s.image_url
    FROM @cat s
    WHERE NOT EXISTS (SELECT 1 FROM dbo.categories c WHERE c.category_name = s.category_name);

    UPDATE c
    SET c.description = ISNULL(NULLIF(c.description, N''), s.description),
        c.image_url   = ISNULL(NULLIF(c.image_url, N''), s.image_url)
    FROM dbo.categories c
    JOIN @cat s ON s.category_name = c.category_name;

    DECLARE @seed TABLE (
        product_name NVARCHAR(200), description NVARCHAR(MAX),
        guest_price DECIMAL(18,2), member_price DECIMAL(18,2), stock_quantity INT,
        category_name NVARCHAR(100), image_url NVARCHAR(500), days_ago INT);
    INSERT INTO @seed (product_name, description, guest_price, member_price, stock_quantity, category_name, image_url, days_ago)
    VALUES
        (N'Bàn phím cơ Keychron K2',
         N'Bàn phím cơ không dây layout 75%',
         1850000, 1650000, 45, N'Keyboards',
         N'/images/products/keychron-k2.webp', 27),

        (N'Chuột Logitech G Pro X',
         N'Chuột gaming không dây siêu nhẹ',
         2990000, 2790000, 30, N'Gaming Mice',
         N'/images/products/logitech-g-pro-x.jpg', 26),

        (N'Tai nghe HyperX Cloud II',
         N'Tai nghe gaming giả lập âm thanh vòm 7.1',
         1990000, 1790000, 20, N'Headsets',
         N'/images/products/hyperx-cloud-2.webp', 25),

        (N'Keychron Q1 Pro QMK/VIA Wireless Custom Keyboard',
         N'75% layout CNC aluminum body, double-gasket mount, hot-swappable Keychron K Pro switches, Bluetooth 5.1 & USB-C.',
         4290000, 3990000, 18, N'Keyboards', N'/images/products/keychron-q1-pro.png', 24),

        (N'Logitech G Pro X TKL Lightspeed Gaming Keyboard',
         N'Tournament-grade tenkeyless wireless mechanical keyboard with GX Tactile switches, PBT keycaps, and LIGHTSYNC RGB.',
         3890000, 3590000, 22, N'Keyboards', N'/images/products/logitech-g-pro-x-tkl.png', 23),

        (N'Razer Huntsman V3 Pro Tenkeyless Analog Optical',
         N'Gen-2 Razer Analog Optical Switches with Rapid Trigger mode, adjustable actuation (0.1–4.0 mm), and magnetic wrist rest.',
         5490000, 5150000, 12, N'Keyboards', N'/images/products/razer-huntsman-v3-pro.png', 22),

        (N'ASUS ROG Azoth 75% Wireless Custom Gaming Keyboard',
         N'OLED display with three-way control knob, silicone gasket mount, pre-lubed ROG NX switches, and SpeedNova 2.4GHz wireless.',
         6290000, 5890000, 4, N'Keyboards', N'/images/products/asus-rog-azoth.png', 21),

        (N'Logitech G Pro X Superlight 2 Lightspeed Wireless',
         N'60g ultra-lightweight esports mouse powered by HERO 2 sensor (32,000 DPI), LIGHTFORCE hybrid switches, and 95-hour battery.',
         3590000, 3290000, 30, N'Gaming Mice', N'/images/products/logitech-gpx-superlight-2.png', 20),

        (N'Razer Viper V3 Pro Ultra-Lightweight Esports Mouse',
         N'54g symmetrical design co-engineered with esports pros, Focus Pro 35K Optical Sensor Gen-2, and 8000 Hz HyperPolling dongle.',
         3990000, 3690000, 20, N'Gaming Mice', N'/images/products/razer-viper-v3-pro.png', 19),

        (N'ASUS ROG Harpe Ace Aim Lab Edition Wireless',
         N'54g bio-based nylon shell, ROG AimPoint 36,000 DPI optical sensor, SpeedNova wireless, and Aim Lab Settings Optimizer.',
         2890000, 2650000, 15, N'Gaming Mice', N'/images/products/asus-rog-harpe-ace.png', 18),

        (N'Pulsar X2V2 Wireless Gaming Mouse Medium',
         N'53g symmetrical claw/fingertip grip mouse with PAW3395 sensor, optical switches, and lag-free 2.4GHz wireless connection.',
         2390000, 2190000, 14, N'Gaming Mice', N'/images/products/pulsar-x2v2.png', 17),

        (N'HyperX Cloud III Wireless Gaming Headset',
         N'Up to 120-hour battery life, angled 53mm drivers, DTS Headphone:X Spatial Audio, and ultra-clear 10mm detachable mic.',
         3490000, 3190000, 25, N'Headsets', N'/images/products/hyperx-cloud-3-wireless.png', 16),

        (N'SteelSeries Arctis Nova Pro Wireless Multi-System',
         N'Active Noise Cancellation, Dual-Battery Infinity Power System, Hi-Fi neodymium drivers, and OLED Base Station.',
         8490000, 7990000, 8, N'Headsets', N'/images/products/steelseries-arctis-nova-pro.png', 15),

        (N'Logitech G733 Lightspeed RGB Wireless Headset',
         N'278g lightweight suspension headband, PRO-G 40mm drivers, Blue VO!CE mic filters, and dual-zone LIGHTSYNC RGB.',
         2990000, 2750000, 19, N'Headsets', N'/images/products/logitech-g733.png', 14),

        (N'Razer BlackShark V2 Pro (2023) Esports Headset',
         N'Razer HyperClear Super Wideband Mic, TriForce Titanium 50mm drivers, pro-tuned FPS audio profiles, and 70-hour battery.',
         4590000, 4250000, 3, N'Headsets', N'/images/products/razer-blackshark-v2-pro.png', 13),

        (N'LG UltraGear 27GR95QE-B 27" OLED QHD 240Hz',
         N'27-inch QHD (2560x1440) OLED display, 240Hz refresh rate, 0.03ms (GtG) response time, NVIDIA G-SYNC Compatible & FreeSync Premium.',
         18990000, 17990000, 7, N'Monitors', N'/images/products/lg-ultragear-27gr95qe.png', 12),

        (N'ASUS ROG Swift PG27AQDM 27" 1440p 240Hz OLED',
         N'Anti-glare micro-texture OLED panel, custom heatsink, 1000 nits peak brightness, 240Hz refresh rate, and 0.03ms response.',
         21490000, 20290000, 6, N'Monitors', N'/images/products/asus-rog-pg27aqdm.png', 11),

        (N'Samsung Odyssey G7 28" 4K UHD IPS 144Hz',
         N'28-inch 4K UHD (3840x2160) Fast IPS panel, 144Hz, 1ms GtG, HDMI 2.1 for PC & next-gen consoles, DisplayHDR 400.',
         12490000, 11690000, 11, N'Monitors', N'/images/products/samsung-odyssey-g7.png', 10),

        (N'BenQ ZOWIE XL2546K 24.5" 240Hz DyAc+ Esports',
         N'24.5-inch Fast TN 240Hz esports monitor with DyAc+ motion clarity, XL Setting to Share, and adjustable S-Switch.',
         11290000, 10590000, 9, N'Monitors', N'/images/products/benq-zowie-xl2546k.png', 9),

        (N'Sony DualSense Wireless Controller (PS5 / PC)',
         N'Haptic feedback, adaptive triggers, built-in microphone, USB-C & Bluetooth connectivity for PC and PlayStation 5.',
         1790000, 1650000, 35, N'Controllers', N'/images/products/sony-dualsense.png', 8),

        (N'Sony DualSense Edge Pro Wireless Controller',
         N'Customizable stick caps, replaceable stick modules, adjustable trigger stops, remappable back buttons, and braided locking cable.',
         5290000, 4950000, 10, N'Controllers', N'/images/products/sony-dualsense-edge.png', 7),

        (N'Xbox Wireless Controller Carbon Black + USB-C',
         N'Textured triggers and bumpers, hybrid D-pad, Share button, Bluetooth + USB-C cable for Windows PC and Xbox Series X|S.',
         1590000, 1450000, 28, N'Controllers', N'/images/products/xbox-wireless-controller.png', 6),

        (N'8BitDo Ultimate 2.4G Wireless Controller with Dock',
         N'Hall Effect joysticks, multifunctional charging dock, 2 pro back paddle buttons, and custom profile switching for PC.',
         1290000, 1150000, 24, N'Controllers', N'/images/products/8bitdo-ultimate-24g.png', 5),

        (N'Artisan Ninja FX Zero Soft XL Gaming Mousepad',
         N'Japanese esports cloth mousepad (490 x 420 x 4 mm) with balanced glide, high stopping power, and non-slip Poron base.',
         1490000, 1350000, 16, N'Accessories', N'/images/products/artisan-zero-xl.png', 4),

        (N'Elgato Stream Deck MK.2 Studio Controller',
         N'15 customizable LCD keys for instant OBS, Discord, Spotify, and macro triggers with detachable USB-C cable and stand.',
         3990000, 3690000, 13, N'Accessories', N'/images/products/elgato-stream-deck-mk2.png', 3),

        (N'Keychron Coiled Aviator USB-C Custom Cable',
         N'Double-sleeved braided coiled mechanical keyboard cable with detachable 5-pin aviator connector and USB-C to USB-A.',
         690000, 590000, 40, N'Accessories', N'/images/products/keychron-coiled-cable.png', 2),

        (N'ASUS ROG Herculx Anti-Sag Graphics Card Holder',
         N'Tool-free adjustable height (72–128mm) heavy-duty GPU support bracket with magnetic spirit level and Aura Sync ARGB.',
         990000, 890000, 21, N'Accessories', N'/images/products/asus-rog-herculx.png', 1);

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    SELECT s.product_name, s.description, s.guest_price, s.member_price, s.stock_quantity,
           c.category_id, s.image_url, N'Active', 1, DATEADD(DAY, -s.days_ago, GETDATE())
    FROM @seed s
    JOIN dbo.categories c ON c.category_name = s.category_name
    WHERE NOT EXISTS (SELECT 1 FROM dbo.products p WHERE p.product_name = s.product_name);

    -- Synchronize image paths for sample products.
    UPDATE p
    SET p.image_url = s.image_url
    FROM dbo.products p
    JOIN @seed s ON p.product_name = s.product_name
    WHERE ISNULL(p.image_url, N'') <> s.image_url;

    COMMIT TRANSACTION;
    DECLARE @TotalCategories INT;
DECLARE @TotalProducts INT;

SELECT @TotalCategories = COUNT(*)
FROM dbo.categories;

SELECT @TotalProducts = COUNT(*)
FROM dbo.products;

PRINT N'Seed hoan tat: '
    + CAST(@TotalCategories AS NVARCHAR(10))
    + N' danh muc, '
    + CAST(@TotalProducts AS NVARCHAR(10))
    + N' san pham.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH
GO

