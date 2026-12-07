
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using System.Security.Claims;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// ==========================================
// 1. DANG KY CONTROLLER VA SWAGGER
// ==========================================

builder.Services.AddControllers();

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "EcommerceAPI",
        Version = "v1"
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Description = "Nhap JWT Token, khong can them chu Bearer.",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT"
    });

    options.AddSecurityRequirement(document =>
        new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer", document)] = []
        });
});

// ==========================================
// 2. CAU HINH CORS CHO FRONTEND
// ==========================================

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins(
            "http://127.0.0.1:5500",
            "http://localhost:5500"
        )
        .AllowAnyHeader()
        .AllowAnyMethod();
    });
});

// ==========================================
// 3. KET NOI SQL SERVER
// ==========================================

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        )
    )
);

// ==========================================
// 4. CAU HINH JWT
// ==========================================

var jwtKey = builder.Configuration["Jwt:Key"];

if (string.IsNullOrWhiteSpace(jwtKey) ||
    Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    throw new InvalidOperationException(
        "Jwt:Key phai co it nhat 32 byte."
    );
}

var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

if (string.IsNullOrWhiteSpace(jwtIssuer) ||
    string.IsNullOrWhiteSpace(jwtAudience))
{
    throw new InvalidOperationException(
        "Thieu cau hinh Jwt:Issuer hoac Jwt:Audience."
    );
}

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;

    options.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,

        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,

        IssuerSigningKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(jwtKey)
        ),

        ClockSkew = TimeSpan.Zero
    };

    // ==========================================
    // KIEM TRA JWT VA TRANG THAI TAI KHOAN
    // ==========================================

    options.Events = new JwtBearerEvents
    {
        OnAuthenticationFailed = context =>
        {
            if (builder.Environment.IsDevelopment())
            {
                Console.WriteLine(
                    "JWT AUTHENTICATION ERROR: " +
                    context.Exception.Message
                );
            }

            return Task.CompletedTask;
        },

        OnTokenValidated = async context =>
        {
            // Lay ID va Role tu JWT
            var userIdClaim = context.Principal?
                .FindFirst(ClaimTypes.NameIdentifier)?.Value;

            var roleClaim = context.Principal?
                .FindFirst(ClaimTypes.Role)?.Value;

            if (!int.TryParse(userIdClaim, out int userId))
            {
                context.Fail("Token khong hop le.");
                return;
            }

            // Ket noi Database
            var db = context.HttpContext.RequestServices
                .GetRequiredService<AppDbContext>();

            // Lay trang thai tai khoan hien tai
            var user = await db.users
                .AsNoTracking()
                .Where(u => u.user_id == userId)
                .Select(u => new
                {
                    u.user_id,
                    u.role,
                    u.is_active
                })
                .FirstOrDefaultAsync(
                    context.HttpContext.RequestAborted
                );

            // Khong cho tai khoan da bi xoa hoac bi khoa
            // su dung JWT cu de truy cap API duoc bao ve
            if (user == null || !user.is_active)
            {
                context.Fail(
                    "Tai khoan khong ton tai hoac da bi khoa."
                );

                return;
            }

            // Kiem tra quyen tai khoan
            if (user.role != roleClaim)
            {
                context.Fail(
                    "Quyen tai khoan da thay doi."
                );

                return;
            }

            if (builder.Environment.IsDevelopment())
            {
                Console.WriteLine(
                    "JWT TOKEN VALIDATED SUCCESSFULLY"
                );
            }
        }
    };
});

// ==========================================
// 5. PHAN QUYEN
// ==========================================

builder.Services.AddAuthorization();

// ==========================================
// 6. OPENAPI
// ==========================================

builder.Services.AddOpenApi();

// ==========================================
// 7. KHOI TAO UNG DUNG
// ==========================================

var app = builder.Build();

// ==========================================
// 8. SWAGGER VA OPENAPI
// ==========================================

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    app.UseSwagger();

    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint(
            "/swagger/v1/swagger.json",
            "EcommerceAPI v1"
        );

        options.RoutePrefix = "swagger";
    });
}

// ==========================================
// 9. MIDDLEWARE
// ==========================================

app.UseHttpsRedirection();

app.UseStaticFiles();

app.UseCors("FrontendPolicy");

app.UseAuthentication();

app.UseAuthorization();

// ==========================================
// 10. DINH TUYEN CONTROLLER
// ==========================================

app.MapControllers();

app.Run();
