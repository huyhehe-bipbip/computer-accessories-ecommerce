using EcommerceAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;

[Route("api/checkout")]
[ApiController]
public class CheckoutController : ControllerBase
{
    private readonly CheckoutService _service;

    public CheckoutController(
        AppDbContext context,
        ILogger<CheckoutController> logger)
    {
        _service = new CheckoutService(context, logger);
    }

    // ==========================================
    // BE03.1 - TINH THU DON HANG
    // POST: api/checkout/preview
    // ==========================================

    [AllowAnonymous]
    [HttpPost("preview")]
    public async Task<IActionResult> Preview(
        [FromBody] PreviewRequest request)
    {
        var (actor, error) = _service.ResolveActor(User, Request.Headers);

        if (error != null)
        {
            return StatusCode(error.StatusCode, error.Body);
        }

        var result = await _service.PreviewAsync(
            actor!,
            request.items,
            request.coupon_code);

        return StatusCode(result.StatusCode, result.Body);
    }

    // ==========================================
    // BE03.2 - DAT HANG (GUEST / MEMBER)
    // POST: api/checkout
    // ==========================================

    [AllowAnonymous]
    [HttpPost]
    public async Task<IActionResult> CreateOrder(
        [FromBody] CheckoutRequest request)
    {
        var (actor, error) = _service.ResolveActor(User, Request.Headers);

        if (error != null)
        {
            return StatusCode(error.StatusCode, error.Body);
        }

        var result = await _service.CreateOrderAsync(actor!, request);

        return StatusCode(result.StatusCode, result.Body);
    }

    // ==========================================
    // BE03.3 - KHACH HUY DON VA HOAN KHO
    // POST: api/checkout/{id}/cancel
    // ==========================================

    [AllowAnonymous]
    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> CancelOrder(
        int id,
        [FromBody] CancelRequest? request = null)
    {
        var (actor, error) = _service.ResolveActor(User, Request.Headers);

        if (error != null)
        {
            return StatusCode(error.StatusCode, error.Body);
        }

        var result = await _service.CancelOrderAsync(
            actor!,
            id,
            request?.phone_number);

        return StatusCode(result.StatusCode, result.Body);
    }

    // ==========================================
    // REQUEST MODELS (long trong controller de tranh trung ten)
    // ==========================================

    public class PreviewRequest
    {
        [MaxLength(50)]
        public string? coupon_code { get; set; }

        [MaxLength(100)]
        public List<CheckoutItemRequest>? items { get; set; }
    }

    public class CancelRequest
    {
        // Guest dung de xac minh chu don. Member khong can.
        [MaxLength(20)]
        public string? phone_number { get; set; }
    }
}

// Giu nguyen ten class cu de frontend/Swagger khong bi anh huong.
public class CheckoutRequest
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string customer_name { get; set; } = string.Empty;

    [Required]
    [RegularExpression(@"^0[0-9]{9}$")]
    public string phone_number { get; set; } = string.Empty;

    [Required]
    [StringLength(500, MinimumLength = 5)]
    public string shipping_address { get; set; } = string.Empty;

    // COD (mac dinh) hoac BANK_TRANSFER (chi Member)
    [MaxLength(20)]
    public string? payment_method { get; set; }

    [MaxLength(50)]
    public string? coupon_code { get; set; }

    // Khong bat buoc: neu bo trong, Server doc gio hang cua
    // Member (JWT) hoac Guest (header X-Cart-Session).
    [MaxLength(100)]
    public List<CheckoutItemRequest>? items { get; set; }
}

public class CheckoutItemRequest
{
    [Range(1, int.MaxValue)]
    public int product_id { get; set; }

    [Range(1, int.MaxValue)]
    public int quantity { get; set; }
}
