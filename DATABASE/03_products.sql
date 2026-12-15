USE TechGearDB;
GO

BEGIN TRANSACTION;

BEGIN TRY
    IF OBJECT_ID(N'dbo.cart_items', N'U') IS NOT NULL
        DELETE FROM dbo.cart_items;

    IF OBJECT_ID(N'dbo.order_items', N'U') IS NOT NULL
        DELETE FROM dbo.order_items;

    DELETE FROM dbo.products;
    DBCC CHECKIDENT (N'dbo.products', RESEED, 0);

    DELETE FROM dbo.categories;
    DBCC CHECKIDENT (N'dbo.categories', RESEED, 0);

    INSERT INTO dbo.categories (category_name, description, image_url)
    VALUES
        (N'Keyboards',   N'Custom mechanical, optical, and wireless gaming keyboards',         N'/images/categories/keyboards.png'),
        (N'Gaming Mice', N'Ultra-lightweight wireless and wired esports gaming mice',           N'/images/categories/gaming-mice.png'),
        (N'Headsets',    N'Low-latency wireless headsets and studio gaming audio gear',         N'/images/categories/headsets.png'),
        (N'Monitors',    N'High-refresh-rate OLED and IPS esports gaming monitors',             N'/images/categories/monitors.png'),
        (N'Controllers', N'Pro wireless gamepads for PC, PlayStation, and Xbox',                N'/images/categories/controllers.png'),
        (N'Accessories', N'Esports mousepads, Stream Decks, coiled cables, and GPU brackets',   N'/images/categories/accessories.png');

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'Keychron Q1 Pro QMK/VIA Wireless Custom Keyboard',
         N'75% layout CNC aluminum body, double-gasket mount, hot-swappable Keychron K Pro switches, Bluetooth 5.1 & USB-C.',
         4290000, 3990000, 18, 1, N'/images/products/keychron-q1-pro.png', N'Active', 1, DATEADD(DAY, -24, GETDATE())),

        (N'Logitech G Pro X TKL Lightspeed Gaming Keyboard',
         N'Tournament-grade tenkeyless wireless mechanical keyboard with GX Tactile switches, PBT keycaps, and LIGHTSYNC RGB.',
         3890000, 3590000, 22, 1, N'/images/products/logitech-g-pro-x-tkl.png', N'Active', 1, DATEADD(DAY, -23, GETDATE())),

        (N'Razer Huntsman V3 Pro Tenkeyless Analog Optical',
         N'Gen-2 Razer Analog Optical Switches with Rapid Trigger mode, adjustable actuation (0.1–4.0 mm), and magnetic wrist rest.',
         5490000, 5150000, 12, 1, N'/images/products/razer-huntsman-v3-pro.png', N'Active', 1, DATEADD(DAY, -22, GETDATE())),

        (N'ASUS ROG Azoth 75% Wireless Custom Gaming Keyboard',
         N'OLED display with three-way control knob, silicone gasket mount, pre-lubed ROG NX switches, and SpeedNova 2.4GHz wireless.',
         6290000, 5890000, 4, 1, N'/images/products/asus-rog-azoth.png', N'Active', 1, DATEADD(DAY, -21, GETDATE()));

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'Logitech G Pro X Superlight 2 Lightspeed Wireless',
         N'60g ultra-lightweight esports mouse powered by HERO 2 sensor (32,000 DPI), LIGHTFORCE hybrid switches, and 95-hour battery.',
         3590000, 3290000, 30, 2, N'/images/products/logitech-gpx-superlight-2.png', N'Active', 1, DATEADD(DAY, -20, GETDATE())),

        (N'Razer Viper V3 Pro Ultra-Lightweight Esports Mouse',
         N'54g symmetrical design co-engineered with esports pros, Focus Pro 35K Optical Sensor Gen-2, and 8000 Hz HyperPolling dongle.',
         3990000, 3690000, 20, 2, N'/images/products/razer-viper-v3-pro.png', N'Active', 1, DATEADD(DAY, -19, GETDATE())),

        (N'ASUS ROG Harpe Ace Aim Lab Edition Wireless',
         N'54g bio-based nylon shell, ROG AimPoint 36,000 DPI optical sensor, SpeedNova wireless, and Aim Lab Settings Optimizer.',
         2890000, 2650000, 15, 2, N'/images/products/asus-rog-harpe-ace.png', N'Active', 1, DATEADD(DAY, -18, GETDATE())),

        (N'Pulsar X2V2 Wireless Gaming Mouse Medium',
         N'53g symmetrical claw/fingertip grip mouse with PAW3395 sensor, optical switches, and lag-free 2.4GHz wireless connection.',
         2390000, 2190000, 14, 2, N'/images/products/pulsar-x2v2.png', N'Active', 1, DATEADD(DAY, -17, GETDATE()));

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'HyperX Cloud III Wireless Gaming Headset',
         N'Up to 120-hour battery life, angled 53mm drivers, DTS Headphone:X Spatial Audio, and ultra-clear 10mm detachable mic.',
         3490000, 3190000, 25, 3, N'/images/products/hyperx-cloud-3-wireless.png', N'Active', 1, DATEADD(DAY, -16, GETDATE())),

        (N'SteelSeries Arctis Nova Pro Wireless Multi-System',
         N'Active Noise Cancellation, Dual-Battery Infinity Power System, Hi-Fi neodymium drivers, and OLED Base Station.',
         8490000, 7990000, 8, 3, N'/images/products/steelseries-arctis-nova-pro.png', N'Active', 1, DATEADD(DAY, -15, GETDATE())),

        (N'Logitech G733 Lightspeed RGB Wireless Headset',
         N'278g lightweight suspension headband, PRO-G 40mm drivers, Blue VO!CE mic filters, and dual-zone LIGHTSYNC RGB.',
         2990000, 2750000, 19, 3, N'/images/products/logitech-g733.png', N'Active', 1, DATEADD(DAY, -14, GETDATE())),

        (N'Razer BlackShark V2 Pro (2023) Esports Headset',
         N'Razer HyperClear Super Wideband Mic, TriForce Titanium 50mm drivers, pro-tuned FPS audio profiles, and 70-hour battery.',
         4590000, 4250000, 3, 3, N'/images/products/razer-blackshark-v2-pro.png', N'Active', 1, DATEADD(DAY, -13, GETDATE()));

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'LG UltraGear 27GR95QE-B 27" OLED QHD 240Hz',
         N'27-inch QHD (2560x1440) OLED display, 240Hz refresh rate, 0.03ms (GtG) response time, NVIDIA G-SYNC Compatible & FreeSync Premium.',
         18990000, 17990000, 7, 4, N'/images/products/lg-ultragear-27gr95qe.png', N'Active', 1, DATEADD(DAY, -12, GETDATE())),

        (N'ASUS ROG Swift PG27AQDM 27" 1440p 240Hz OLED',
         N'Anti-glare micro-texture OLED panel, custom heatsink, 1000 nits peak brightness, 240Hz refresh rate, and 0.03ms response.',
         21490000, 20290000, 6, 4, N'/images/products/asus-rog-pg27aqdm.png', N'Active', 1, DATEADD(DAY, -11, GETDATE())),

        (N'Samsung Odyssey G7 28" 4K UHD IPS 144Hz',
         N'28-inch 4K UHD (3840x2160) Fast IPS panel, 144Hz, 1ms GtG, HDMI 2.1 for PC & next-gen consoles, DisplayHDR 400.',
         12490000, 11690000, 11, 4, N'/images/products/samsung-odyssey-g7.png', N'Active', 1, DATEADD(DAY, -10, GETDATE())),

        (N'BenQ ZOWIE XL2546K 24.5" 240Hz DyAc+ Esports',
         N'24.5-inch Fast TN 240Hz esports monitor with DyAc+ motion clarity, XL Setting to Share, and adjustable S-Switch.',
         11290000, 10590000, 9, 4, N'/images/products/benq-zowie-xl2546k.png', N'Active', 1, DATEADD(DAY, -9, GETDATE()));

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'Sony DualSense Wireless Controller (PS5 / PC)',
         N'Haptic feedback, adaptive triggers, built-in microphone, USB-C & Bluetooth connectivity for PC and PlayStation 5.',
         1790000, 1650000, 35, 5, N'/images/products/sony-dualsense.png', N'Active', 1, DATEADD(DAY, -8, GETDATE())),

        (N'Sony DualSense Edge Pro Wireless Controller',
         N'Customizable stick caps, replaceable stick modules, adjustable trigger stops, remappable back buttons, and braided locking cable.',
         5290000, 4950000, 10, 5, N'/images/products/sony-dualsense-edge.png', N'Active', 1, DATEADD(DAY, -7, GETDATE())),

        (N'Xbox Wireless Controller Carbon Black + USB-C',
         N'Textured triggers and bumpers, hybrid D-pad, Share button, Bluetooth + USB-C cable for Windows PC and Xbox Series X|S.',
         1590000, 1450000, 28, 5, N'/images/products/xbox-wireless-controller.png', N'Active', 1, DATEADD(DAY, -6, GETDATE())),

        (N'8BitDo Ultimate 2.4G Wireless Controller with Dock',
         N'Hall Effect joysticks, multifunctional charging dock, 2 pro back paddle buttons, and custom profile switching for PC.',
         1290000, 1150000, 24, 5, N'/images/products/8bitdo-ultimate-24g.png', N'Active', 1, DATEADD(DAY, -5, GETDATE()));

    INSERT INTO dbo.products (product_name, description, guest_price, member_price, stock_quantity, category_id, image_url, status, is_active, created_at)
    VALUES
        (N'Artisan Ninja FX Zero Soft XL Gaming Mousepad',
         N'Japanese esports cloth mousepad (490 x 420 x 4 mm) with balanced glide, high stopping power, and non-slip Poron base.',
         1490000, 1350000, 16, 6, N'/images/products/artisan-zero-xl.png', N'Active', 1, DATEADD(DAY, -4, GETDATE())),

        (N'Elgato Stream Deck MK.2 Studio Controller',
         N'15 customizable LCD keys for instant OBS, Discord, Spotify, and macro triggers with detachable USB-C cable and stand.',
         3990000, 3690000, 13, 6, N'/images/products/elgato-stream-deck-mk2.png', N'Active', 1, DATEADD(DAY, -3, GETDATE())),

        (N'Keychron Coiled Aviator USB-C Custom Cable',
         N'Double-sleeved braided coiled mechanical keyboard cable with detachable 5-pin aviator connector and USB-C to USB-A.',
         690000, 590000, 40, 6, N'/images/products/keychron-coiled-cable.png', N'Active', 1, DATEADD(DAY, -2, GETDATE())),

        (N'ASUS ROG Herculx Anti-Sag Graphics Card Holder',
         N'Tool-free adjustable height (72–128mm) heavy-duty GPU support bracket with magnetic spirit level and Aura Sync ARGB.',
         990000, 890000, 21, 6, N'/images/products/asus-rog-herculx.png', N'Active', 1, DATEADD(DAY, -1, GETDATE()));

    COMMIT TRANSACTION;
    PRINT N'Seeded 6 categories and 24 products successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH
GO