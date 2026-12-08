using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;
using System.ComponentModel.DataAnnotations;
using System.Data;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin")]
public class CouponsController : ControllerBase
{
    private readonly AppDbContext _context;

    private const decimal ShippingFee = 30000m;

    public CouponsController(AppDbContext context)
    {
        _context = context;
    }

    // ==========================================
    // 1. ADMIN XEM DANH SACH COUPON
    // GET: api/coupons
    // ==========================================

    [HttpGet]
    public async Task<IActionResult> GetCoupons()
    {
        var coupons = await _context.coupons
            .AsNoTracking()
            .OrderByDescending(c => c.coupon_id)
            .ToListAsync();

        return Ok(coupons);
    }

    // ==========================================
    // 2. ADMIN XEM CHI TIET COUPON
    // GET: api/coupons/1
    // ==========================================

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetCoupon(int id)
    {
        var coupon = await _context.coupons
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.coupon_id == id);

        if (coupon == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay ma giam gia."
            });
        }

        return Ok(coupon);
    }

    // ==========================================
    // 3. ADMIN TAO COUPON
    // POST: api/coupons
    // ==========================================

    [HttpPost]
    public async Task<IActionResult> CreateCoupon(
        [FromBody] SaveCouponRequest request)
    {
        var error = ValidateCouponRequest(request);

        if (error != null)
        {
            return BadRequest(new { message = error });
        }

        var code = request.coupon_code
            .Trim()
            .ToUpperInvariant();

        if (await _context.coupons.AnyAsync(
            c => c.coupon_code == code))
        {
            return Conflict(new
            {
                message = "Ma giam gia da ton tai."
            });
        }

        var coupon = new Coupon
        {
            coupon_code = code,

            discount_type =
                NormalizeDiscountType(request.discount_type),

            discount_value = request.discount_value,
            min_order_amount = request.min_order_amount,
            max_discount_amount = request.max_discount_amount,
            usage_limit = request.usage_limit,
            used_count = 0,
            start_date = request.start_date,
            end_date = request.end_date,
            is_active = request.is_active,
            created_at = DateTime.Now
        };

        _context.coupons.Add(coupon);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException sqlException &&
            (sqlException.Number == 2601 ||
             sqlException.Number == 2627))
        {
            return Conflict(new
            {
                message = "Ma giam gia da ton tai."
            });
        }

        return CreatedAtAction(
            nameof(GetCoupon),
            new { id = coupon.coupon_id },
            coupon
        );
    }

    // ==========================================
    // 4. ADMIN CAP NHAT COUPON
    // PUT: api/coupons/1
    // ==========================================

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateCoupon(
        int id,
        [FromBody] SaveCouponRequest request)
    {
        var error = ValidateCouponRequest(request);

        if (error != null)
        {
            return BadRequest(new { message = error });
        }

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        var coupon = await _context.coupons
            .FirstOrDefaultAsync(c => c.coupon_id == id);

        if (coupon == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay ma giam gia."
            });
        }

        var code = request.coupon_code
            .Trim()
            .ToUpperInvariant();

        // Khong thay doi ma de bao toan lich su don hang.
        if (!string.Equals(
            coupon.coupon_code,
            code,
            StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new
            {
                message = "Khong duoc thay doi coupon_code."
            });
        }

        if (request.usage_limit.HasValue &&
            request.usage_limit.Value < coupon.used_count)
        {
            return BadRequest(new
            {
                message =
                    "Gioi han su dung khong duoc nho hon so lan da su dung."
            });
        }

        coupon.discount_type =
            NormalizeDiscountType(request.discount_type);

        coupon.discount_value = request.discount_value;
        coupon.min_order_amount = request.min_order_amount;
        coupon.max_discount_amount = request.max_discount_amount;
        coupon.usage_limit = request.usage_limit;
        coupon.start_date = request.start_date;
        coupon.end_date = request.end_date;
        coupon.is_active = request.is_active;

        await _context.SaveChangesAsync();

        await transaction.CommitAsync();

        return Ok(new
        {
            message = "Cap nhat ma giam gia thanh cong.",
            coupon
        });
    }

    // ==========================================
    // 5. ADMIN BAT / TAT COUPON
    // PUT: api/coupons/1/status
    // ==========================================

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(
        int id,
        [FromBody] UpdateCouponStatusRequest request)
    {
        if (!request.is_active.HasValue)
        {
            return BadRequest(new
            {
                message = "Vui long cung cap is_active."
            });
        }

        var coupon = await _context.coupons
            .FirstOrDefaultAsync(c => c.coupon_id == id);

        if (coupon == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay ma giam gia."
            });
        }

        coupon.is_active = request.is_active.Value;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = coupon.is_active
                ? "Kich hoat ma giam gia thanh cong."
                : "Vo hieu hoa ma giam gia thanh cong.",

            coupon_id = coupon.coupon_id,
            coupon_code = coupon.coupon_code,
            is_active = coupon.is_active
        });
    }

    // ==========================================
    // 6. GUEST / MEMBER KIEM TRA COUPON
    // POST: api/coupons/validate
    // ==========================================

    [HttpPost("validate")]
    [AllowAnonymous]
    public async Task<IActionResult> ValidateCoupon(
        [FromBody] ValidateCouponRequest request)
    {
        // Neu gui Token nhung Token khong hop le.
        if (Request.Headers.ContainsKey("Authorization") &&
            User.Identity?.IsAuthenticated != true)
        {
            return Unauthorized(new
            {
                message = "Token khong hop le."
            });
        }

        if (string.IsNullOrWhiteSpace(request.coupon_code))
        {
            return BadRequest(new
            {
                message = "Vui long nhap ma giam gia."
            });
        }

        if (request.items == null ||
            request.items.Count == 0 ||
            request.items.Count > 100)
        {
            return BadRequest(new
            {
                message = "Gio hang khong hop le."
            });
        }

        if (request.items.Any(i =>
            i == null ||
            i.product_id <= 0 ||
            i.quantity <= 0))
        {
            return BadRequest(new
            {
                message = "San pham hoac so luong khong hop le."
            });
        }

        if (request.items
            .GroupBy(i => i.product_id)
            .Any(g => g.Count() > 1))
        {
            return BadRequest(new
            {
                message = "San pham bi trung lap."
            });
        }

        var code = request.coupon_code
            .Trim()
            .ToUpperInvariant();

        var coupon = await _context.coupons
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.coupon_code == code);

        if (coupon == null)
        {
            return NotFound(new
            {
                message = "Ma giam gia khong ton tai."
            });
        }

        var productIds = request.items
            .Select(i => i.product_id)
            .ToList();

        var products = await _context.products
            .AsNoTracking()
            .Where(p => productIds.Contains(p.product_id))
            .ToListAsync();

        bool isMember = User.IsInRole("Member");

        decimal subtotal = 0;

        foreach (var item in request.items)
        {
            var product = products.FirstOrDefault(
                p => p.product_id == item.product_id);

            if (product == null)
            {
                return NotFound(new
                {
                    message =
                        $"Khong tim thay san pham ID {item.product_id}."
                });
            }

            if (!product.is_active)
            {
                return Conflict(new
                {
                    message = "San pham da ngung kinh doanh."
                });
            }

            if (product.stock_quantity < item.quantity)
            {
                return Conflict(new
                {
                    message =
                        $"{product.product_name} khong du ton kho."
                });
            }

            decimal unitPrice = isMember
                ? product.member_price
                : product.guest_price;

            if (unitPrice < 0)
            {
                return BadRequest(new
                {
                    message = "Gia san pham khong hop le."
                });
            }

            subtotal += unitPrice * item.quantity;
        }

        if (!CouponCalculator.TryCalculate(
            coupon,
            subtotal,
            DateTime.Now,
            out decimal discount,
            out string message))
        {
            return BadRequest(new
            {
                message
            });
        }

        return Ok(new
        {
            message = "Ma giam gia hop le.",
            coupon_code = coupon.coupon_code,
            discount_type = coupon.discount_type,

            pricing_type = isMember
                ? "Member"
                : "Guest",

            subtotal,
            discount_amount = discount,
            shipping_fee = ShippingFee,
            total_amount = subtotal - discount + ShippingFee
        });
    }

    // ==========================================
    // 7. KIEM TRA DU LIEU COUPON
    // ==========================================

    private static string NormalizeDiscountType(string type)
    {
        return string.Equals(
            type.Trim(),
            "Percent",
            StringComparison.OrdinalIgnoreCase)
            ? "Percent"
            : "Fixed";
    }

    private static string? ValidateCouponRequest(
        SaveCouponRequest request)
    {
        const decimal MaxAmount = 9999999999999999.99m;

        if (request == null ||
            string.IsNullOrWhiteSpace(request.coupon_code))
        {
            return "Vui long nhap ma giam gia.";
        }

        if (!System.Text.RegularExpressions.Regex.IsMatch(
            request.coupon_code.Trim(),
            @"^[A-Za-z0-9_-]{1,50}$"))
        {
            return "Ma giam gia khong hop le.";
        }

        if (string.IsNullOrWhiteSpace(request.discount_type))
        {
            return "Vui long nhap loai giam gia.";
        }

        var type = request.discount_type
            .Trim()
            .ToLowerInvariant();

        if (type != "percent" && type != "fixed")
        {
            return "Loai giam gia phai la Percent hoac Fixed.";
        }

        if (request.discount_value <= 0 ||
            request.discount_value > MaxAmount)
        {
            return "Gia tri giam gia khong hop le.";
        }

        if (type == "percent" &&
            request.discount_value > 100)
        {
            return "Phan tram giam gia khong duoc vuot qua 100.";
        }

        if (request.min_order_amount < 0 ||
            request.min_order_amount > MaxAmount)
        {
            return "Gia tri don hang toi thieu khong hop le.";
        }

        if (request.max_discount_amount.HasValue &&
            (request.max_discount_amount.Value <= 0 ||
             request.max_discount_amount.Value > MaxAmount))
        {
            return "So tien giam toi da khong hop le.";
        }

        if (request.usage_limit.HasValue &&
            request.usage_limit.Value <= 0)
        {
            return "Gioi han su dung phai lon hon 0.";
        }

        if (request.start_date.HasValue &&
            request.end_date.HasValue &&
            request.end_date.Value <= request.start_date.Value)
        {
            return "Ngay ket thuc phai sau ngay bat dau.";
        }

        return null;
    }
}

// ==========================================
// BO TINH GIAM GIA DUNG CHUNG CHO CHECKOUT
// ==========================================

public static class CouponCalculator
{
    public static bool TryCalculate(
        Coupon coupon,
        decimal subtotal,
        DateTime now,
        out decimal discount,
        out string message)
    {
        discount = 0;
        message = string.Empty;

        if (!coupon.is_active)
        {
            message = "Ma giam gia da bi vo hieu hoa.";
            return false;
        }

        if (coupon.start_date.HasValue &&
            now < coupon.start_date.Value)
        {
            message = "Ma giam gia chua den thoi gian su dung.";
            return false;
        }

        if (coupon.end_date.HasValue &&
            now >= coupon.end_date.Value)
        {
            message = "Ma giam gia da het han.";
            return false;
        }

        if (coupon.usage_limit.HasValue &&
            coupon.used_count >= coupon.usage_limit.Value)
        {
            message = "Ma giam gia da het luot su dung.";
            return false;
        }

        if (subtotal < 0 ||
            subtotal < coupon.min_order_amount)
        {
            message = "Don hang chua dat gia tri toi thieu.";
            return false;
        }

        if (coupon.discount_value <= 0)
        {
            message = "Gia tri ma giam gia khong hop le.";
            return false;
        }

        if (string.Equals(
            coupon.discount_type,
            "Percent",
            StringComparison.OrdinalIgnoreCase))
        {
            if (coupon.discount_value > 100)
            {
                message = "Phan tram giam gia khong hop le.";
                return false;
            }

            discount =
                subtotal * coupon.discount_value / 100m;
        }
        else if (string.Equals(
            coupon.discount_type,
            "Fixed",
            StringComparison.OrdinalIgnoreCase))
        {
            discount = coupon.discount_value;
        }
        else
        {
            message = "Loai giam gia khong hop le.";
            return false;
        }

        if (coupon.max_discount_amount.HasValue)
        {
            if (coupon.max_discount_amount.Value <= 0)
            {
                message = "Gioi han giam gia khong hop le.";
                return false;
            }

            discount = Math.Min(
                discount,
                coupon.max_discount_amount.Value);
        }

        // Khong cho giam qua gia tri san pham.
        discount = Math.Min(discount, subtotal);

        discount = Math.Round(
            discount,
            2,
            MidpointRounding.AwayFromZero);

        return true;
    }
}

// ==========================================
// REQUEST TAO / CAP NHAT COUPON
// ==========================================

public class SaveCouponRequest
{
    [Required]
    [MaxLength(50)]
    public string coupon_code { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string discount_type { get; set; } = "Percent";

    public decimal discount_value { get; set; }

    public decimal min_order_amount { get; set; } = 0;

    public decimal? max_discount_amount { get; set; }

    public int? usage_limit { get; set; }

    public DateTime? start_date { get; set; }

    public DateTime? end_date { get; set; }

    public bool is_active { get; set; } = true;
}

// ==========================================
// REQUEST BAT / TAT COUPON
// ==========================================

public class UpdateCouponStatusRequest
{
    [Required]
    public bool? is_active { get; set; }
}

// ==========================================
// REQUEST KIEM TRA COUPON
// ==========================================

public class ValidateCouponRequest
{
    [Required]
    [MaxLength(50)]
    public string coupon_code { get; set; } = string.Empty;

    [Required]
    public List<CouponItemRequest> items { get; set; } = new();
}

public class CouponItemRequest
{
    [Range(1, int.MaxValue)]
    public int product_id { get; set; }

    [Range(1, int.MaxValue)]
    public int quantity { get; set; }
}