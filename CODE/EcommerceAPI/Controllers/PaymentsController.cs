using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

[Route("api/[controller]")]
[ApiController]
public class PaymentsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IWebHostEnvironment _environment;
    private readonly IConfiguration _configuration;
    private readonly ILogger<PaymentsController> _logger;

    public PaymentsController(
        AppDbContext context,
        IWebHostEnvironment environment,
        IConfiguration configuration,
        ILogger<PaymentsController> logger)
    {
        _context = context;
        _environment = environment;
        _configuration = configuration;
        _logger = logger;
    }

    // ==========================================
    // 1. CAC PHUONG THUC THANH TOAN
    // GET: api/payments/options
    // ==========================================

    [HttpGet("options")]
    [AllowAnonymous]
    [ResponseCache(
        NoStore = true,
        Location = ResponseCacheLocation.None)]
    public IActionResult GetPaymentOptions()
    {
        bool qrExists =
            BankTransferService.HasQrImage(_environment);

        return Ok(new
        {
            cod_available = true,

            bank_transfer_available =
                BankTransferService.IsAvailable(
                    _configuration,
                    _environment),

            qr_uploaded = qrExists,

            qr_image_url = qrExists
                ? BankTransferService.QrImageUrl
                : null
        });
    }

    // ==========================================
    // 2. ADMIN UPLOAD / UPDATE ANH QR
    // PUT: api/payments/bank-transfer/qr
    // ==========================================

    [HttpPut("bank-transfer/qr")]
    [Authorize(Roles = "Admin")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(3 * 1024 * 1024)]
    [RequestFormLimits(
        MultipartBodyLengthLimit = 3 * 1024 * 1024)]
    public async Task<IActionResult> UpdateQrImage(
        IFormFile? file)
    {
        if (file == null || file.Length == 0)
        {
            return BadRequest(new
            {
                message = "Vui long chon anh QR."
            });
        }

        if (file.Length > BankTransferService.MaxImageBytes)
        {
            return BadRequest(new
            {
                message = "Anh QR khong duoc vuot qua 2 MB."
            });
        }

        using var memory = new MemoryStream();

        await file.CopyToAsync(memory);

        byte[] imageBytes = memory.ToArray();

        if (imageBytes.Length >
            BankTransferService.MaxImageBytes)
        {
            return BadRequest(new
            {
                message = "Anh QR khong duoc vuot qua 2 MB."
            });
        }

        var contentType =
            BankTransferService.GetImageContentType(
                imageBytes);

        if (contentType == null)
        {
            return BadRequest(new
            {
                message =
                    "Chi chap nhan anh PNG hoac JPG/JPEG hop le."
            });
        }

        string finalPath =
            BankTransferService.GetQrFilePath(
                _environment);

        string folder =
            Path.GetDirectoryName(finalPath)!;

        string temporaryPath = Path.Combine(
            folder,
            $"qr-{Guid.NewGuid():N}.tmp");

        try
        {
            Directory.CreateDirectory(folder);

            // Luu anh tam truoc khi thay the anh cu.
            await System.IO.File.WriteAllBytesAsync(
                temporaryPath,
                imageBytes);

            // Thay the anh cu bang anh moi.
            System.IO.File.Move(
                temporaryPath,
                finalPath,
                overwrite: true);

            return Ok(new
            {
                message = "Cap nhat anh QR thanh cong.",

                qr_image_url =
                    BankTransferService.QrImageUrl,

                qr_uploaded = true
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to update QR image.");

            return StatusCode(500, new
            {
                message = "Khong the luu anh QR."
            });
        }
        finally
        {
            if (System.IO.File.Exists(temporaryPath))
            {
                try
                {
                    System.IO.File.Delete(temporaryPath);
                }
                catch (IOException)
                {
                    _logger.LogWarning(
                        "Unable to delete temporary QR file.");
                }
            }
        }
    }

    // ==========================================
    // 3. XEM ANH QR
    // GET: api/payments/bank-transfer/qr
    // GUEST / MEMBER / ADMIN
    // ==========================================

    [HttpGet("bank-transfer/qr")]
    [AllowAnonymous]
    [ResponseCache(
        NoStore = true,
        Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> GetQrImage()
    {
        string filePath =
            BankTransferService.GetQrFilePath(
                _environment);

        if (!System.IO.File.Exists(filePath))
        {
            return NotFound(new
            {
                message = "Chua co anh QR thanh toan."
            });
        }

        try
        {
            await using var stream = new FileStream(
                filePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.Read | FileShare.Delete);

            if (stream.Length >
                BankTransferService.MaxImageBytes)
            {
                return StatusCode(500);
            }

            using var memory = new MemoryStream();

            await stream.CopyToAsync(memory);

            byte[] imageBytes = memory.ToArray();

            var contentType =
                BankTransferService.GetImageContentType(
                    imageBytes);

            if (contentType == null)
            {
                return StatusCode(500, new
                {
                    message = "Anh QR khong hop le."
                });
            }

            Response.Headers["X-Content-Type-Options"] =
                "nosniff";

            return File(imageBytes, contentType);
        }
        catch (FileNotFoundException)
        {
            return NotFound();
        }
        catch (IOException ex)
        {
            _logger.LogError(ex, "Unable to read QR image.");

            return StatusCode(503, new
            {
                message = "Chua the doc anh QR."
            });
        }
    }

    // ==========================================
    // 4. THONG TIN THANH TOAN CUA DON HANG
    // GET: api/payments/{id}/bank-transfer
    // ==========================================

    [HttpGet("{id:int}/bank-transfer")]
    [Authorize(Roles = "Admin,Member")]
    [ResponseCache(
        NoStore = true,
        Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> GetBankTransfer(
        int id)
    {
        var query = _context.orders
            .AsNoTracking()
            .Where(o => o.order_id == id);

        // Member chi duoc xem don hang cua minh.
        if (!User.IsInRole("Admin"))
        {
            var claim = User.FindFirst(
                ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(claim, out int userId))
            {
                return Unauthorized();
            }

            query = query.Where(
                o => o.user_id == userId);
        }

        var order = await query.FirstOrDefaultAsync();

        if (order == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay don hang."
            });
        }

        if (!BankTransferService.IsAvailable(
            _configuration,
            _environment))
        {
            return StatusCode(503, new
            {
                message =
                    "Thanh toan chuyen khoan chua duoc kich hoat."
            });
        }

        if (!BankTransferService.TryCreate(
            order,
            _configuration,
            _environment,
            out var paymentInfo,
            out string error))
        {
            return Conflict(new
            {
                message = error
            });
        }

        return Ok(paymentInfo);
    }
}

// ==========================================
// SERVICE THANH TOAN BANK TRANSFER
// ==========================================

public static class BankTransferService
{
    public const int MaxImageBytes = 2 * 1024 * 1024;

    public const string QrImageUrl =
        "/api/payments/bank-transfer/qr";

    private static readonly byte[] PngSignature =
    {
        137, 80, 78, 71, 13, 10, 26, 10
    };

    // ==========================================
    // DUONG DAN LUU ANH QR
    // ==========================================

    public static string GetQrFilePath(
        IWebHostEnvironment environment)
    {
        return Path.Combine(
            environment.ContentRootPath,
            "App_Data",
            "payment",
            "bank-transfer-qr");
    }

    public static bool HasQrImage(
        IWebHostEnvironment environment)
    {
        return System.IO.File.Exists(
            GetQrFilePath(environment));
    }

    // ==========================================
    // KIEM TRA DINH DANG ANH
    // ==========================================

    public static string? GetImageContentType(
        byte[] data)
    {
        // Kiem tra chu ky file PNG.
        if (data.Length >= 33 &&
            data.AsSpan(0, 8)
                .SequenceEqual(PngSignature) &&
            data[12] == 73 &&
            data[13] == 72 &&
            data[14] == 68 &&
            data[15] == 82)
        {
            return "image/png";
        }

        // Kiem tra chu ky file JPEG.
        if (data.Length >= 4 &&
            data[0] == 0xFF &&
            data[1] == 0xD8 &&
            data[2] == 0xFF &&
            data[^2] == 0xFF &&
            data[^1] == 0xD9)
        {
            return "image/jpeg";
        }

        return null;
    }

    // ==========================================
    // KIEM TRA BANK TRANSFER DA KICH HOAT
    // ==========================================

    public static bool IsAvailable(
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        bool enabled = bool.TryParse(
            configuration["Payments:BankTransfer:Enabled"],
            out bool value) && value;

        return enabled && HasQrImage(environment);
    }

    // ==========================================
    // TAO THONG TIN CHUYEN KHOAN
    // ==========================================

    public static bool TryCreate(
        Order order,
        IConfiguration configuration,
        IWebHostEnvironment environment,
        out BankTransferInfo? paymentInfo,
        out string error)
    {
        paymentInfo = null;
        error = string.Empty;

        if (!IsAvailable(
            configuration,
            environment))
        {
            error = "Thanh toan chuyen khoan chua san sang.";
            return false;
        }

        if (!string.Equals(
            order.payment_method,
            "BANK_TRANSFER",
            StringComparison.OrdinalIgnoreCase))
        {
            error = "Don hang khong su dung chuyen khoan.";
            return false;
        }

        if (!string.Equals(
            order.payment_status,
            "Pending",
            StringComparison.OrdinalIgnoreCase))
        {
            error = "Don hang khong cho thanh toan.";
            return false;
        }

        if (!string.Equals(
            order.order_status ?? "Pending",
            "Pending",
            StringComparison.OrdinalIgnoreCase))
        {
            error = "Trang thai don hang khong hop le.";
            return false;
        }

        if (order.order_id <= 0 ||
            order.total_amount <= 0 ||
            order.total_amount !=
                decimal.Truncate(order.total_amount))
        {
            error = "Thong tin thanh toan khong hop le.";
            return false;
        }

        paymentInfo = new BankTransferInfo(
            order.order_id,

            order.total_amount,

            $"TECHGEAR{order.order_id}",

            QrImageUrl,

            "Pending"
        );

        return true;
    }
}

// ==========================================
// RESPONSE THONG TIN CHUYEN KHOAN
// ==========================================

public record BankTransferInfo(
    int order_id,
    decimal amount,
    string transfer_content,
    string qr_image_url,
    string payment_status
);