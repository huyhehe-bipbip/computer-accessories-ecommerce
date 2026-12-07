
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.ComponentModel.DataAnnotations;
using System.Text;

[Route("api/[controller]")]
[ApiController]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;

    private readonly PasswordHasher<User> _passwordHasher = new();

    public UsersController(
        AppDbContext context,
        IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    // ==========================================
    // 1. REGISTER MEMBER
    // POST: api/users/register
    // ==========================================

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register(
        [FromBody] RegisterRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.full_name) ||
            string.IsNullOrWhiteSpace(request.email) ||
            string.IsNullOrWhiteSpace(request.password))
        {
            return BadRequest(new
            {
                message = "Vui long nhap day du thong tin."
            });
        }

        var fullName = request.full_name.Trim();
        var email = request.email.Trim().ToLowerInvariant();
        var phoneNumber = request.phone_number?.Trim();

        if (fullName.Length > 100 ||
            email.Length > 150 ||
            (phoneNumber != null && phoneNumber.Length > 20))
        {
            return BadRequest(new
            {
                message = "Thong tin vuot qua do dai cho phep."
            });
        }

        if (!new EmailAddressAttribute().IsValid(email))
        {
            return BadRequest(new
            {
                message = "Email khong hop le."
            });
        }

        if (request.password.Length < 8 ||
            request.password.Length > 128)
        {
            return BadRequest(new
            {
                message = "Mat khau phai tu 8 den 128 ky tu."
            });
        }

        bool existingUser = await _context.users
            .AnyAsync(u => u.email == email);

        if (existingUser)
        {
            return BadRequest(new
            {
                message = "Email da duoc su dung."
            });
        }

        var user = new User
        {
            full_name = fullName,
            email = email,
            phone_number = phoneNumber,
            address = null,
            created_at = DateTime.Now,
            role = "Member",
            is_active = true
        };

        user.password_hash = _passwordHasher.HashPassword(
            user,
            request.password
        );

        _context.users.Add(user);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is Microsoft.Data.SqlClient.SqlException sql &&
            (sql.Number == 2601 || sql.Number == 2627))
        {
            return Conflict(new
            {
                message = "Thong tin dang ky bi trung lap."
            });
        }

        return Ok(new
        {
            message = "Dang ky tai khoan thanh cong.",
            user_id = user.user_id,
            full_name = user.full_name,
            email = user.email,
            role = user.role
        });
    }

    // ==========================================
    // 2. LOGIN - GENERATE JWT
    // POST: api/users/login
    // ==========================================

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.email) ||
            string.IsNullOrWhiteSpace(request.password))
        {
            return BadRequest(new
            {
                message = "Vui long nhap email va mat khau."
            });
        }

        var email = request.email.Trim().ToLowerInvariant();

        var user = await _context.users
            .FirstOrDefaultAsync(u => u.email == email);

        if (user == null)
        {
            return Unauthorized(new
            {
                message = "Email hoac mat khau khong chinh xac."
            });
        }

        bool passwordValid = false;

        // Kiem tra mat khau SHA256 cu
        if (user.password_hash.Length == 64 &&
            user.password_hash.All(Uri.IsHexDigit))
        {
            var oldHash = SHA256.HashData(
                Encoding.UTF8.GetBytes(request.password)
            );

            var storedHash = Convert.FromHexString(
                user.password_hash
            );

            passwordValid =
                CryptographicOperations.FixedTimeEquals(
                    oldHash,
                    storedHash
                );

            // Nang cap mat khau cu sang PasswordHasher
            if (passwordValid)
            {
                user.password_hash = _passwordHasher.HashPassword(
                    user,
                    request.password
                );
            }
        }
        else
        {
            try
            {
                var result = _passwordHasher.VerifyHashedPassword(
                    user,
                    user.password_hash,
                    request.password
                );

                passwordValid =
                    result != PasswordVerificationResult.Failed;

                if (result ==
                    PasswordVerificationResult.SuccessRehashNeeded)
                {
                    user.password_hash = _passwordHasher.HashPassword(
                        user,
                        request.password
                    );
                }
            }
            catch (FormatException)
            {
                passwordValid = false;
            }
        }

        if (!passwordValid)
        {
            return Unauthorized(new
            {
                message = "Email hoac mat khau khong chinh xac."
            });
        }

        // Kiem tra trang thai tai khoan
        if (!user.is_active)
        {
            return StatusCode(403, new
            {
                message = "Tai khoan cua ban da bi khoa. Vui long lien he Admin."
            });
        }

        await _context.SaveChangesAsync();

        var token = GenerateJwtToken(user);

        return Ok(new
        {
            message = "Dang nhap thanh cong.",
            user_id = user.user_id,
            full_name = user.full_name,
            email = user.email,
            role = user.role,
            token = token
        });
    }

    // ==========================================
    // 3. GET PROFILE
    // GET: api/users/profile
    // ==========================================

    [HttpGet("profile")]
    [Authorize]
    public async Task<IActionResult> GetProfile()
    {
        var userIdClaim = User.FindFirstValue(
            ClaimTypes.NameIdentifier
        );

        if (!int.TryParse(userIdClaim, out int userId))
        {
            return Unauthorized(new
            {
                message = "Token khong hop le."
            });
        }

        var user = await _context.users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.user_id == userId);

        if (user == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay tai khoan."
            });
        }

        if (!user.is_active)
        {
            return StatusCode(403, new
            {
                message = "Tai khoan da bi khoa."
            });
        }

        return Ok(new
        {
            user_id = user.user_id,
            full_name = user.full_name,
            email = user.email,
            phone_number = user.phone_number,
            address = user.address,
            role = user.role,
            is_active = user.is_active,
            created_at = user.created_at
        });
    }

    // ==========================================
    // 4. UPDATE PROFILE
    // PUT: api/users/profile
    // ==========================================

    [HttpPut("profile")]
    [Authorize]
    public async Task<IActionResult> UpdateProfile(
        [FromBody] UpdateProfileRequest request)
    {
        if (request == null)
        {
            return BadRequest(new
            {
                message = "Du lieu cap nhat khong hop le."
            });
        }

        var userIdClaim = User.FindFirstValue(
            ClaimTypes.NameIdentifier
        );

        if (!int.TryParse(userIdClaim, out int userId))
        {
            return Unauthorized(new
            {
                message = "Token khong hop le."
            });
        }

        var user = await _context.users
            .FirstOrDefaultAsync(u => u.user_id == userId);

        if (user == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay tai khoan."
            });
        }

        if (!user.is_active)
        {
            return StatusCode(403, new
            {
                message = "Tai khoan da bi khoa."
            });
        }

        var fullName = request.full_name?.Trim();
        var phoneNumber = request.phone_number?.Trim();
        var address = request.address?.Trim();

        // Giu email cu neu khong gui email moi
        var email = request.email == null
            ? user.email
            : request.email.Trim().ToLowerInvariant();

        // Kiem tra ho ten
        if (string.IsNullOrWhiteSpace(fullName))
        {
            return BadRequest(new
            {
                message = "Ho ten khong duoc de trong."
            });
        }

        // Kiem tra email
        if (string.IsNullOrWhiteSpace(email) ||
            email.Length > 150 ||
            !new EmailAddressAttribute().IsValid(email))
        {
            return BadRequest(new
            {
                message = "Email khong hop le."
            });
        }

        // Kiem tra do dai thong tin
        if (fullName.Length > 100 ||
            (phoneNumber != null && phoneNumber.Length > 20) ||
            (address != null && address.Length > 500))
        {
            return BadRequest(new
            {
                message = "Thong tin vuot qua do dai cho phep."
            });
        }

        // Kiem tra email trung voi tai khoan khac
        bool emailExists = await _context.users.AnyAsync(u =>
            u.email == email &&
            u.user_id != userId
        );

        if (emailExists)
        {
            return BadRequest(new
            {
                message = "Email da duoc su dung."
            });
        }

        // Cap nhat thong tin ca nhan
        user.full_name = fullName;
        user.email = email;

        user.phone_number =
            string.IsNullOrWhiteSpace(phoneNumber)
                ? null
                : phoneNumber;

        user.address =
            string.IsNullOrWhiteSpace(address)
                ? null
                : address;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is Microsoft.Data.SqlClient.SqlException sql &&
            (sql.Number == 2601 || sql.Number == 2627))
        {
            return Conflict(new
            {
                message = "Thong tin cap nhat bi trung lap."
            });
        }

        return Ok(new
        {
            message = "Cap nhat thong tin thanh cong.",
            user_id = user.user_id,
            full_name = user.full_name,
            email = user.email,
            phone_number = user.phone_number,
            address = user.address,
            role = user.role,
            is_active = user.is_active
        });
    }

    // ==========================================
    // 5. GENERATE JWT TOKEN
    // ==========================================

    private string GenerateJwtToken(User user)
    {
        var key = _configuration["Jwt:Key"]
            ?? throw new InvalidOperationException(
                "Thieu cau hinh Jwt:Key."
            );

        var issuer = _configuration["Jwt:Issuer"];
        var audience = _configuration["Jwt:Audience"];

        if (Encoding.UTF8.GetByteCount(key) < 32)
        {
            throw new InvalidOperationException(
                "Jwt:Key phai co it nhat 32 byte."
            );
        }

        var claims = new[]
        {
            new Claim(
                ClaimTypes.NameIdentifier,
                user.user_id.ToString()
            ),

            new Claim(
                ClaimTypes.Name,
                user.full_name
            ),

            new Claim(
                ClaimTypes.Email,
                user.email
            ),

            new Claim(
                ClaimTypes.Role,
                user.role
            )
        };

        var securityKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(key)
        );

        var credentials = new SigningCredentials(
            securityKey,
            SecurityAlgorithms.HmacSha256
        );

        var expiresInMinutes =
            _configuration.GetValue<int>(
                "Jwt:ExpiresInMinutes", 60
            );

        if (expiresInMinutes <= 0)
        {
            expiresInMinutes = 60;
        }

        var expires = DateTime.UtcNow.AddMinutes(
            expiresInMinutes
        );

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: expires,
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler()
            .WriteToken(token);
    }
}

// ==========================================
// REGISTER REQUEST
// ==========================================

public class RegisterRequest
{
    public string full_name { get; set; } = string.Empty;

    public string email { get; set; } = string.Empty;

    public string password { get; set; } = string.Empty;

    public string? phone_number { get; set; }
}

// ==========================================
// LOGIN REQUEST
// ==========================================

public class LoginRequest
{
    public string email { get; set; } = string.Empty;

    public string password { get; set; } = string.Empty;
}

// ==========================================
// UPDATE PROFILE REQUEST
// ==========================================

public class UpdateProfileRequest
{
    public string full_name { get; set; } = string.Empty;

    public string? email { get; set; }

    public string? phone_number { get; set; }

    public string? address { get; set; }
}
