USE EcommerceDB;
GO

IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'admin@techgear.vn')
BEGIN
    INSERT INTO users (full_name, email, password_hash, phone_number, role)
    VALUES (
        N'Admin TechGear',
        'admin@techgear.vn',
        LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', 'Admin@123'), 2)),
        '0900000000',
        'Admin'
    );
END

IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'nguyenvana@gmail.com')
BEGIN
    INSERT INTO users (full_name, email, password_hash, phone_number, role)
    VALUES (
        N'Nguyễn Văn A',
        'nguyenvana@gmail.com',
        LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', '123456'), 2)),
        '0901234567',
        'Member'
    );
END

IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'tranthib@gmail.com')
BEGIN
    INSERT INTO users (full_name, email, password_hash, phone_number, role)
    VALUES (
        N'Trần Thị B',
        'tranthib@gmail.com',
        LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', '123456'), 2)),
        '0902345678',
        'Member'
    );
END

IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'levanc@gmail.com')
BEGIN
    INSERT INTO users (full_name, email, password_hash, phone_number, role)
    VALUES (
        N'Lê Văn C',
        'levanc@gmail.com',
        LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', '123456'), 2)),
        '0903456789',
        'Member'
    );
END
GO