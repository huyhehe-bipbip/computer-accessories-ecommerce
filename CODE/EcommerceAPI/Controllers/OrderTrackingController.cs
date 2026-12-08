using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

// =====================================================================
// BE04 - Order History & Tracking
// Author: Duy Khang
//
// Endpoints:
//   GET  api/order-tracking/my-orders                 Member: order history
//   GET  api/order-tracking/my-orders/{id}            Member: order detail
//   GET  api/order-tracking/my-orders/{id}/tracking   Member: status tracking
//   POST api/order-tracking/guest/lookup              Guest: order detail
//   POST api/order-tracking/guest/tracking            Guest: status tracking
//
// This controller is read-only. It never changes orders or stock.
// =====================================================================

[Route("api/order-tracking")]
[ApiController]
public class OrderTrackingController : ControllerBase
{
    private readonly AppDbContext _context;

    // Order statuses managed by OrdersController (Admin).
    private static readonly string[] AllStatuses =
    {
        "Pending",
        "Processing",
        "Shipping",
        "Completed",
        "Cancelled"
    };

    // Normal fulfilment flow, in order.
    private static readonly string[] FlowSteps =
    {
        "Pending",
        "Processing",
        "Shipping",
        "Completed"
    };

    private static readonly Regex PhoneRegex =
        new(@"^0[0-9]{9}$", RegexOptions.Compiled);

    private const int DefaultPageSize = 10;
    private const int MaxPageSize = 50;

    // Guest lookup throttling: max failed attempts per IP in a window.
    private const int MaxFailedLookups = 5;
    private static readonly TimeSpan LookupWindow =
        TimeSpan.FromMinutes(15);

    private static readonly ConcurrentDictionary<string, List<DateTime>>
        FailedLookups = new();

    public OrderTrackingController(AppDbContext context)
    {
        _context = context;
    }

    // ==========================================
    // 1. MEMBER: ORDER HISTORY
    // GET: api/order-tracking/my-orders?status=&page=&page_size=
    // ==========================================

    [HttpGet("my-orders")]
    [Authorize(Roles = "Member")]
    public async Task<IActionResult> GetMyOrders(
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int page_size = DefaultPageSize)
    {
        int? userId = GetCurrentUserId();

        if (userId == null)
        {
            return Unauthorized(new
            {
                message = "Phien dang nhap khong hop le."
            });
        }

        if (page < 1)
        {
            return BadRequest(new
            {
                message = "page phai lon hon hoac bang 1."
            });
        }

        if (page_size < 1 || page_size > MaxPageSize)
        {
            return BadRequest(new
            {
                message = $"page_size phai tu 1 den {MaxPageSize}."
            });
        }

        // Only the logged-in Member's own orders are ever queried.
        var query = _context.orders
            .AsNoTracking()
            .Where(o => o.user_id == userId.Value);

        if (!string.IsNullOrWhiteSpace(status))
        {
            string? normalized = NormalizeStatus(status);

            if (normalized == null)
            {
                return BadRequest(new
                {
                    message = "Trang thai don hang khong hop le.",
                    allowed_statuses = AllStatuses
                });
            }

            query = query.Where(o =>
                (o.order_status ?? "Pending") == normalized);
        }

        int totalItems = await query.CountAsync();

        var orders = await query
            .OrderByDescending(o => o.created_at)
            .ThenByDescending(o => o.order_id)
            .Skip((page - 1) * page_size)
            .Take(page_size)
            .Select(o => new
            {
                order_id = o.order_id,
                total_amount = o.total_amount,
                order_status = o.order_status ?? "Pending",
                payment_method = o.payment_method,
                payment_status = o.payment_status,
                created_at = o.created_at,
                item_count = _context.order_items
                    .Where(oi => oi.order_id == o.order_id)
                    .Sum(oi => (int?)oi.quantity) ?? 0
            })
            .ToListAsync();

        return Ok(new
        {
            page,
            page_size,
            total_items = totalItems,
            total_pages = (int)Math.Ceiling(
                totalItems / (double)page_size),
            orders
        });
    }

    // ==========================================
    // 2. MEMBER: ORDER DETAIL
    // GET: api/order-tracking/my-orders/{id}
    // ==========================================

    [HttpGet("my-orders/{id:int}")]
    [Authorize(Roles = "Member")]
    public async Task<IActionResult> GetMyOrderDetail(int id)
    {
        int? userId = GetCurrentUserId();

        if (userId == null)
        {
            return Unauthorized(new
            {
                message = "Phien dang nhap khong hop le."
            });
        }

        var order = await FindOrderAsync(
            o => o.order_id == id && o.user_id == userId.Value);

        // Same answer for "does not exist" and "belongs to someone else"
        // so order IDs cannot be probed.
        if (order == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay don hang."
            });
        }

        return Ok(await BuildOrderDetailAsync(order));
    }

    // ==========================================
    // 3. MEMBER: ORDER STATUS TRACKING
    // GET: api/order-tracking/my-orders/{id}/tracking
    // ==========================================

    [HttpGet("my-orders/{id:int}/tracking")]
    [Authorize(Roles = "Member")]
    public async Task<IActionResult> GetMyOrderTracking(int id)
    {
        int? userId = GetCurrentUserId();

        if (userId == null)
        {
            return Unauthorized(new
            {
                message = "Phien dang nhap khong hop le."
            });
        }

        var order = await FindOrderAsync(
            o => o.order_id == id && o.user_id == userId.Value);

        if (order == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay don hang."
            });
        }

        return Ok(BuildTracking(order));
    }

    // ==========================================
    // 4. GUEST: ORDER LOOKUP
    // POST: api/order-tracking/guest/lookup
    // Body: { "order_id": 12, "phone_number": "0901234567" }
    // POST is used so the phone number is not placed in the URL.
    // ==========================================

    [HttpPost("guest/lookup")]
    [AllowAnonymous]
    public async Task<IActionResult> GuestLookup(
        [FromBody] GuestOrderLookupRequest request)
    {
        var (order, error) = await ResolveGuestOrderAsync(request);

        if (error != null)
            return error;

        return Ok(await BuildOrderDetailAsync(order!));
    }

    // ==========================================
    // 5. GUEST: ORDER STATUS TRACKING
    // POST: api/order-tracking/guest/tracking
    // ==========================================

    [HttpPost("guest/tracking")]
    [AllowAnonymous]
    public async Task<IActionResult> GuestTracking(
        [FromBody] GuestOrderLookupRequest request)
    {
        var (order, error) = await ResolveGuestOrderAsync(request);

        if (error != null)
            return error;

        return Ok(BuildTracking(order!));
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private int? GetCurrentUserId()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);

        return int.TryParse(claim, out int userId) ? userId : null;
    }

    private static string? NormalizeStatus(string input)
    {
        return AllStatuses.FirstOrDefault(s =>
            string.Equals(
                s,
                input.Trim(),
                StringComparison.OrdinalIgnoreCase));
    }

    private Task<Order?> FindOrderAsync(
        System.Linq.Expressions.Expression<Func<Order, bool>> predicate)
    {
        return _context.orders
            .AsNoTracking()
            .FirstOrDefaultAsync(predicate);
    }

    /// <summary>
    /// Validates the request, applies throttling and verifies that the
    /// order is a Guest order whose phone number matches.
    /// </summary>
    private async Task<(Order? order, IActionResult? error)>
        ResolveGuestOrderAsync(GuestOrderLookupRequest? request)
    {
        if (request == null ||
            request.order_id < 1 ||
            string.IsNullOrWhiteSpace(request.phone_number))
        {
            return (null, BadRequest(new
            {
                message = "Vui long nhap ma don hang va so dien thoai."
            }));
        }

        string phone = request.phone_number.Trim();

        if (!PhoneRegex.IsMatch(phone))
        {
            return (null, BadRequest(new
            {
                message = "So dien thoai khong hop le."
            }));
        }

        string clientKey =
            HttpContext.Connection.RemoteIpAddress?.ToString()
            ?? "unknown";

        if (IsLookupBlocked(clientKey))
        {
            return (null, StatusCode(429, new
            {
                message =
                    "Ban da tra cuu sai qua nhieu lan. " +
                    "Vui long thu lai sau 15 phut."
            }));
        }

        // Only Guest orders (user_id == null) can be looked up this way.
        // Member orders must be viewed through the authenticated API.
        var order = await FindOrderAsync(o =>
            o.order_id == request.order_id &&
            o.user_id == null &&
            o.phone_number == phone);

        if (order == null)
        {
            RegisterFailedLookup(clientKey);

            // One generic message for every failure reason.
            return (null, NotFound(new
            {
                message =
                    "Khong tim thay don hang voi thong tin da nhap."
            }));
        }

        return (order, null);
    }

    private static bool IsLookupBlocked(string key)
    {
        if (!FailedLookups.TryGetValue(key, out var attempts))
            return false;

        lock (attempts)
        {
            attempts.RemoveAll(t =>
                DateTime.UtcNow - t > LookupWindow);

            return attempts.Count >= MaxFailedLookups;
        }
    }

    private static void RegisterFailedLookup(string key)
    {
        var attempts = FailedLookups.GetOrAdd(
            key,
            _ => new List<DateTime>());

        lock (attempts)
        {
            attempts.RemoveAll(t =>
                DateTime.UtcNow - t > LookupWindow);

            attempts.Add(DateTime.UtcNow);
        }
    }

    private async Task<object> BuildOrderDetailAsync(Order order)
    {
        var items = await (
            from oi in _context.order_items.AsNoTracking()
            join p in _context.products.AsNoTracking()
                on oi.product_id equals p.product_id
                into productGroup
            from p in productGroup.DefaultIfEmpty()
            where oi.order_id == order.order_id
            orderby oi.order_item_id
            select new
            {
                order_item_id = oi.order_item_id,
                product_id = oi.product_id,
                product_name = p != null ? p.product_name : null,
                image_url = p != null ? p.image_url : null,
                quantity = oi.quantity,
                unit_price = oi.unit_price,
                line_total = oi.unit_price * oi.quantity
            })
            .ToListAsync();

        decimal subtotal = items.Sum(i => i.line_total);

        return new
        {
            order_id = order.order_id,
            customer_name = order.customer_name,
            phone_number = order.phone_number,
            shipping_address = order.shipping_address,
            order_status = order.order_status ?? "Pending",
            payment_method = order.payment_method,
            payment_status = order.payment_status,
            created_at = order.created_at,
            subtotal,
            discount_amount = order.discount_amount,
            coupon_code = order.coupon_code,
            shipping_fee = order.shipping_fee,
            total_amount = order.total_amount,
            order_items = items,
            tracking = BuildTracking(order)
        };
    }

    /// <summary>
    /// Builds the progress view from the current order_status.
    /// The database keeps no per-status timestamps, so only the
    /// current step and the order creation time are known.
    /// </summary>
    private static OrderTrackingResult BuildTracking(Order order)
    {
        string status = order.order_status ?? "Pending";

        bool cancelled = string.Equals(
            status,
            "Cancelled",
            StringComparison.OrdinalIgnoreCase);

        int currentIndex = Array.FindIndex(
            FlowSteps,
            s => string.Equals(
                s,
                status,
                StringComparison.OrdinalIgnoreCase));

        var steps = FlowSteps
            .Select((step, index) => new TrackingStep
            {
                status = step,
                label = GetStatusLabel(step),
                is_completed = !cancelled && index < currentIndex,
                is_current = !cancelled && index == currentIndex
            })
            .ToList();

        // A completed order shows every step as done.
        if (!cancelled && currentIndex == FlowSteps.Length - 1)
        {
            foreach (var step in steps)
                step.is_completed = true;
        }

        return new OrderTrackingResult
        {
            order_id = order.order_id,
            order_status = status,
            status_label = GetStatusLabel(status),
            payment_status = order.payment_status,
            created_at = order.created_at,
            is_cancelled = cancelled,
            is_completed = !cancelled &&
                currentIndex == FlowSteps.Length - 1,
            steps = steps
        };
    }

    private static string GetStatusLabel(string status)
    {
        return status switch
        {
            "Pending" => "Cho xac nhan",
            "Processing" => "Dang xu ly",
            "Shipping" => "Dang giao hang",
            "Completed" => "Hoan thanh",
            "Cancelled" => "Da huy",
            _ => status
        };
    }
}

// ==========================================
// REQUEST / RESPONSE MODELS
// ==========================================

public class GuestOrderLookupRequest
{
    [Range(1, int.MaxValue)]
    public int order_id { get; set; }

    [Required]
    [MaxLength(20)]
    public string phone_number { get; set; } = string.Empty;
}

public class TrackingStep
{
    public string status { get; set; } = string.Empty;

    public string label { get; set; } = string.Empty;

    public bool is_completed { get; set; }

    public bool is_current { get; set; }
}

public class OrderTrackingResult
{
    public int order_id { get; set; }

    public string order_status { get; set; } = string.Empty;

    public string status_label { get; set; } = string.Empty;

    public string payment_status { get; set; } = string.Empty;

    public DateTime? created_at { get; set; }

    public bool is_cancelled { get; set; }

    public bool is_completed { get; set; }

    public List<TrackingStep> steps { get; set; } = new();
}
