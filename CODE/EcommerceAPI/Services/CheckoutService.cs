using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Text.RegularExpressions;

namespace EcommerceAPI.Services;

// ==========================================
// KET QUA TRA VE CHO CONTROLLER
// ==========================================

public class ServiceResult
{
    public int StatusCode { get; init; }

    public object Body { get; init; } = new { };

    public static ServiceResult Ok(int statusCode, object body)
    {
        return new ServiceResult
        {
            StatusCode = statusCode,
            Body = body
        };
    }

    public static ServiceResult Fail(int statusCode, string message)
    {
        return new ServiceResult
        {
            StatusCode = statusCode,
            Body = new { message }
        };
    }
}

// Nguoi dang thao tac: Member (UserId) hoac Guest (SessionId co the null)
public sealed record CheckoutActor(int? UserId, string? SessionId)
{
    public bool IsMember => UserId.HasValue;
}

// ==========================================
// SERVICE CHECKOUT & ORDER PROCESSING (BE03)
// ==========================================

public class CheckoutService
{
    public const decimal ShippingFee = 30000m;

    private static readonly string[] PaymentMethods =
    {
        "COD",
        "BANK_TRANSFER"
    };

    private static readonly Regex PhoneRegex =
        new(@"^0[0-9]{9}$", RegexOptions.Compiled);

    private static readonly Regex CouponRegex =
        new(@"^[A-Za-z0-9_-]{1,50}$", RegexOptions.Compiled);

    private readonly AppDbContext _context;
    private readonly ILogger _logger;

    public CheckoutService(AppDbContext context, ILogger logger)
    {
        _context = context;
        _logger = logger;
    }

    private sealed record RequestedLine(int ProductId, int Quantity);

    private sealed class QuoteLine
    {
        public Product Product { get; init; } = null!;
        public int Quantity { get; init; }
        public decimal UnitPrice { get; init; }
    }

    private sealed class Quote
    {
        public List<QuoteLine> Lines { get; } = new();
        public List<int> CartIds { get; } = new();
        public bool FromCart { get; set; }
        public Coupon? Coupon { get; set; }
        public decimal Subtotal { get; set; }
        public decimal Discount { get; set; }
        public decimal ShippingFee { get; set; }
        public decimal Total { get; set; }
    }

    // ==========================================
    // 1. XAC DINH GUEST / MEMBER
    // ==========================================

    private static bool IsValidSession(string? session)
    {
        return session != null
            && session.Length == 64
            && session.All(Uri.IsHexDigit);
    }

    public (CheckoutActor? Actor, ServiceResult? Error) ResolveActor(
        ClaimsPrincipal user,
        IHeaderDictionary headers)
    {
        if (user.Identity?.IsAuthenticated == true)
        {
            if (!user.IsInRole("Member"))
            {
                return (null, ServiceResult.Fail(
                    403,
                    "Chi Guest hoac Member moi duoc dat hang."));
            }

            var claim = user
                .FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(claim, out int userId) || userId <= 0)
            {
                return (null, ServiceResult.Fail(
                    401,
                    "Token khong hop le."));
            }

            return (new CheckoutActor(userId, null), null);
        }

        // Co gui Token nhung Token sai thi khong coi la Guest.
        if (headers.ContainsKey("Authorization"))
        {
            return (null, ServiceResult.Fail(
                401,
                "Token khong hop le."));
        }

        string session = headers["X-Cart-Session"].ToString();

        if (IsValidSession(session))
        {
            return (new CheckoutActor(
                null,
                session.ToLowerInvariant()), null);
        }

        return (new CheckoutActor(null, null), null);
    }

    // ==========================================
    // 2. LAY DANH SACH SAN PHAM (ITEMS HOAC GIO HANG)
    // ==========================================

    private async Task<(List<RequestedLine>? Lines,
        List<int> CartIds,
        bool FromCart,
        ServiceResult? Error)> ResolveLinesAsync(
        CheckoutActor actor,
        List<CheckoutItemRequest>? items)
    {
        var cartIds = new List<int>();

        // Client gui items truc tiep (giu tuong thich checkout cu).
        if (items != null && items.Count > 0)
        {
            if (items.Count > 100 ||
                items.Any(i => i == null ||
                    i.product_id <= 0 ||
                    i.quantity <= 0))
            {
                return (null, cartIds, false, ServiceResult.Fail(
                    400,
                    "San pham hoac so luong khong hop le."));
            }

            if (items
                .GroupBy(i => i.product_id)
                .Any(g => g.Count() > 1))
            {
                return (null, cartIds, false, ServiceResult.Fail(
                    400,
                    "Don hang co san pham bi trung lap."));
            }

            var direct = items
                .Select(i => new RequestedLine(
                    i.product_id,
                    i.quantity))
                .ToList();

            return (direct, cartIds, false, null);
        }

        // Khong gui items: doc gio hang tu Cart (JWT hoac X-Cart-Session).
        if (!actor.IsMember && actor.SessionId == null)
        {
            return (null, cartIds, true, ServiceResult.Fail(
                400,
                "Gio hang trong."));
        }

        var cartQuery = actor.IsMember
            ? _context.cart_items.Where(c =>
                c.user_id == actor.UserId &&
                c.session_id == null)
            : _context.cart_items.Where(c =>
                c.session_id == actor.SessionId &&
                c.user_id == null);

        var rows = await cartQuery
            .AsNoTracking()
            .ToListAsync();

        if (rows.Count == 0)
        {
            return (null, cartIds, true, ServiceResult.Fail(
                400,
                "Gio hang trong."));
        }

        cartIds.AddRange(rows.Select(r => r.cart_id));

        var grouped = rows
            .GroupBy(r => r.product_id)
            .Select(g => new
            {
                ProductId = g.Key,
                Quantity = g.Sum(r => (long)r.quantity)
            })
            .ToList();

        if (grouped.Count > 100 ||
            grouped.Any(g => g.Quantity <= 0 ||
                g.Quantity > int.MaxValue))
        {
            return (null, cartIds, true, ServiceResult.Fail(
                400,
                "Gio hang khong hop le."));
        }

        var lines = grouped
            .Select(g => new RequestedLine(
                g.ProductId,
                (int)g.Quantity))
            .ToList();

        return (lines, cartIds, true, null);
    }

    // ==========================================
    // 3. TINH GIA, KIEM TRA TON KHO, COUPON, PHI SHIP
    // ==========================================

    private async Task<(Quote? Quote, ServiceResult? Error)> BuildQuoteAsync(
        CheckoutActor actor,
        List<CheckoutItemRequest>? items,
        string? couponCode)
    {
        string? code = null;

        if (!string.IsNullOrWhiteSpace(couponCode))
        {
            code = couponCode.Trim().ToUpperInvariant();

            if (!CouponRegex.IsMatch(code))
            {
                return (null, ServiceResult.Fail(
                    400,
                    "Ma giam gia khong hop le."));
            }
        }

        var (lines, cartIds, fromCart, error) =
            await ResolveLinesAsync(actor, items);

        if (error != null)
        {
            return (null, error);
        }

        var productIds = lines!
            .Select(l => l.ProductId)
            .ToList();

        var products = await _context.products
            .AsNoTracking()
            .Where(p => productIds.Contains(p.product_id))
            .ToListAsync();

        var quote = new Quote
        {
            FromCart = fromCart,
            ShippingFee = ShippingFee
        };

        quote.CartIds.AddRange(cartIds);

        foreach (var line in lines!.OrderBy(l => l.ProductId))
        {
            var product = products.FirstOrDefault(
                p => p.product_id == line.ProductId);

            if (product == null)
            {
                return (null, ServiceResult.Fail(
                    404,
                    $"Khong tim thay san pham ID {line.ProductId}."));
            }

            if (!product.is_active)
            {
                return (null, ServiceResult.Fail(
                    409,
                    $"{product.product_name} da ngung kinh doanh."));
            }

            if (product.stock_quantity < line.Quantity)
            {
                return (null, ServiceResult.Fail(
                    409,
                    $"{product.product_name} khong du ton kho."));
            }

            // Gia do Server quyet dinh: Member dung member_price.
            decimal unitPrice = actor.IsMember
                ? product.member_price
                : product.guest_price;

            if (unitPrice < 0)
            {
                return (null, ServiceResult.Fail(
                    400,
                    "Gia san pham khong hop le."));
            }

            quote.Subtotal += unitPrice * line.Quantity;

            quote.Lines.Add(new QuoteLine
            {
                Product = product,
                Quantity = line.Quantity,
                UnitPrice = unitPrice
            });
        }

        if (code != null)
        {
            var coupon = await _context.coupons
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.coupon_code == code);

            if (coupon == null)
            {
                return (null, ServiceResult.Fail(
                    404,
                    "Ma giam gia khong ton tai."));
            }

            if (!CouponCalculator.TryCalculate(
                coupon,
                quote.Subtotal,
                DateTime.Now,
                out decimal discount,
                out string message))
            {
                return (null, ServiceResult.Fail(400, message));
            }

            quote.Coupon = coupon;

            // VND khong co don vi le: lam tron de tong tien la so nguyen.
            quote.Discount = Math.Round(
                discount,
                0,
                MidpointRounding.AwayFromZero);
        }

        quote.Total = quote.Subtotal - quote.Discount + quote.ShippingFee;

        return (quote, null);
    }

    private static object[] BuildItemsBody(Quote quote)
    {
        return quote.Lines
            .Select(l => (object)new
            {
                product_id = l.Product.product_id,
                product_name = l.Product.product_name,
                image_url = l.Product.image_url,
                quantity = l.Quantity,
                unit_price = l.UnitPrice,
                line_total = l.UnitPrice * l.Quantity
            })
            .ToArray();
    }

    // ==========================================
    // 4. TINH THU DON HANG (KHONG GHI DATABASE)
    // ==========================================

    public async Task<ServiceResult> PreviewAsync(
        CheckoutActor actor,
        List<CheckoutItemRequest>? items,
        string? couponCode)
    {
        try
        {
            var (quote, error) =
                await BuildQuoteAsync(actor, items, couponCode);

            if (error != null)
            {
                return error;
            }

            return ServiceResult.Ok(200, new
            {
                pricing_type = actor.IsMember ? "Member" : "Guest",
                items = BuildItemsBody(quote!),
                subtotal = quote!.Subtotal,
                coupon_code = quote.Coupon?.coupon_code,
                discount_amount = quote.Discount,
                shipping_fee = quote.ShippingFee,
                total_amount = quote.Total
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unable to preview checkout.");

            return ServiceResult.Fail(
                500,
                "Khong the tinh don hang.");
        }
    }

    // ==========================================
    // 5. DAT HANG (GUEST / MEMBER)
    // ==========================================

    public async Task<ServiceResult> CreateOrderAsync(
        CheckoutActor actor,
        CheckoutRequest request)
    {
        var customerName = request.customer_name?.Trim() ?? string.Empty;
        var phone = request.phone_number?.Trim() ?? string.Empty;
        var address = request.shipping_address?.Trim() ?? string.Empty;

        // Kiem tra thong tin nhan hang.
        if (customerName.Length < 2 || customerName.Length > 100)
        {
            return ServiceResult.Fail(
                400,
                "Ho ten nguoi nhan khong hop le.");
        }

        if (!PhoneRegex.IsMatch(phone))
        {
            return ServiceResult.Fail(
                400,
                "So dien thoai khong hop le.");
        }

        if (address.Length < 5 || address.Length > 500)
        {
            return ServiceResult.Fail(
                400,
                "Dia chi giao hang khong hop le.");
        }

        string paymentMethod = string.IsNullOrWhiteSpace(
            request.payment_method)
            ? "COD"
            : request.payment_method.Trim().ToUpperInvariant();

        if (!PaymentMethods.Contains(paymentMethod))
        {
            return ServiceResult.Fail(
                400,
                "Phuong thuc thanh toan phai la COD hoac BANK_TRANSFER.");
        }

        try
        {
            var (quote, error) = await BuildQuoteAsync(
                actor,
                request.items,
                request.coupon_code);

            if (error != null)
            {
                return error;
            }

            await using var transaction =
                await _context.Database.BeginTransactionAsync();

            // Tru ton kho nguyen tu: chi tru khi con du hang.
            foreach (var line in quote!.Lines)
            {
                int productId = line.Product.product_id;
                int quantity = line.Quantity;

                int affected = await _context.products
                    .Where(p =>
                        p.product_id == productId &&
                        p.is_active &&
                        p.stock_quantity >= quantity)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        p => p.stock_quantity,
                        p => p.stock_quantity - quantity));

                if (affected == 0)
                {
                    await transaction.RollbackAsync();

                    return ServiceResult.Fail(
                        409,
                        $"{line.Product.product_name} khong du ton kho.");
                }
            }

            // Tang luot dung coupon nguyen tu.
            if (quote.Coupon != null)
            {
                int couponId = quote.Coupon.coupon_id;
                DateTime now = DateTime.Now;

                int affected = await _context.coupons
                    .Where(c =>
                        c.coupon_id == couponId &&
                        c.is_active &&
                        (c.start_date == null || c.start_date <= now) &&
                        (c.end_date == null || c.end_date > now) &&
                        (c.usage_limit == null ||
                         c.used_count < c.usage_limit))
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        c => c.used_count,
                        c => c.used_count + 1));

                if (affected == 0)
                {
                    await transaction.RollbackAsync();

                    return ServiceResult.Fail(
                        409,
                        "Ma giam gia da het luot su dung.");
                }
            }

            var order = new Order
            {
                customer_name = customerName,
                phone_number = phone,
                shipping_address = address,

                // Member: gan user_id de hien trong lich su don hang.
                user_id = actor.UserId,

                shipping_fee = quote.ShippingFee,
                discount_amount = quote.Discount,
                coupon_code = quote.Coupon?.coupon_code,
                total_amount = quote.Total,

                order_status = "Pending",
                payment_method = paymentMethod,
                payment_status = "Pending",

                created_at = DateTime.Now
            };

            _context.orders.Add(order);

            await _context.SaveChangesAsync();

            _context.order_items.AddRange(quote.Lines.Select(l =>
                new OrderItem
                {
                    order_id = order.order_id,
                    product_id = l.Product.product_id,
                    quantity = l.Quantity,
                    unit_price = l.UnitPrice
                }));

            await _context.SaveChangesAsync();

            // Don hang tao tu gio hang: xoa dung cac dong da dat.
            if (quote.FromCart && quote.CartIds.Count > 0)
            {
                var cartIds = quote.CartIds;

                await _context.cart_items
                    .Where(c => cartIds.Contains(c.cart_id))
                    .ExecuteDeleteAsync();
            }

            await transaction.CommitAsync();

            return ServiceResult.Ok(201, new
            {
                message = "Dat hang thanh cong.",

                order_id = order.order_id,
                customer_name = order.customer_name,
                phone_number = order.phone_number,
                shipping_address = order.shipping_address,

                pricing_type = actor.IsMember ? "Member" : "Guest",
                items = BuildItemsBody(quote),

                subtotal = quote.Subtotal,
                coupon_code = order.coupon_code,
                discount_amount = order.discount_amount,
                shipping_fee = order.shipping_fee,
                total_amount = order.total_amount,

                order_status = order.order_status,
                payment_method = order.payment_method,
                payment_status = order.payment_status,

                created_at = order.created_at
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unable to create order.");

            return ServiceResult.Fail(
                500,
                "Khong the tao don hang.");
        }
    }

    // ==========================================
    // 6. HUY DON VA HOAN TON KHO
    // ==========================================

    public async Task<ServiceResult> CancelOrderAsync(
        CheckoutActor actor,
        int orderId,
        string? phoneNumber)
    {
        string phone = phoneNumber?.Trim() ?? string.Empty;

        // Guest phai xac minh bang so dien thoai dat hang.
        if (!actor.IsMember && phone.Length == 0)
        {
            return ServiceResult.Fail(
                400,
                "Vui long nhap so dien thoai dat hang.");
        }

        try
        {
            await using var transaction =
                await _context.Database.BeginTransactionAsync();

            var order = await _context.orders
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.order_id == orderId);

            // Khong phai chu don: tra 404 de khong lo don co ton tai.
            bool isOwner = order != null && (
                actor.IsMember
                    ? order.user_id == actor.UserId
                    : order.user_id == null &&
                      order.phone_number == phone);

            if (order == null || !isOwner)
            {
                return ServiceResult.Fail(
                    404,
                    "Khong tim thay don hang.");
            }

            if (order.order_status != "Pending")
            {
                return ServiceResult.Fail(
                    409,
                    "Chi huy duoc don hang dang cho xu ly (Pending).");
            }

            if (order.payment_status != "Pending")
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang da thanh toan. Vui long lien he cua hang de duoc ho tro hoan tien.");
            }

            // Doi trang thai nguyen tu: tranh huy hai lan hoac
            // dung luc Admin doi trang thai.
            int changed = await _context.orders
                .Where(o =>
                    o.order_id == orderId &&
                    o.order_status == "Pending" &&
                    o.payment_status == "Pending")
                .ExecuteUpdateAsync(s => s
                    .SetProperty(o => o.order_status, "Cancelled")
                    .SetProperty(o => o.payment_status, "Cancelled"));

            if (changed == 0)
            {
                await transaction.RollbackAsync();

                return ServiceResult.Fail(
                    409,
                    "Don hang vua duoc thay doi trang thai. Vui long tai lai.");
            }

            var items = await _context.order_items
                .AsNoTracking()
                .Where(oi => oi.order_id == orderId)
                .ToListAsync();

            int restored = 0;

            foreach (var item in items)
            {
                if (item.product_id == null || item.quantity <= 0)
                {
                    continue;
                }

                int productId = item.product_id.Value;
                int quantity = item.quantity;

                await _context.products
                    .Where(p => p.product_id == productId)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        p => p.stock_quantity,
                        p => p.stock_quantity + quantity));

                restored++;
            }

            // Hoan luot dung coupon.
            if (!string.IsNullOrEmpty(order.coupon_code))
            {
                string couponCode = order.coupon_code;

                await _context.coupons
                    .Where(c =>
                        c.coupon_code == couponCode &&
                        c.used_count > 0)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        c => c.used_count,
                        c => c.used_count - 1));
            }

            await transaction.CommitAsync();

            return ServiceResult.Ok(200, new
            {
                message = "Huy don hang va hoan kho thanh cong.",
                order_id = orderId,
                order_status = "Cancelled",
                payment_status = "Cancelled",
                restored_products = restored
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to cancel order {OrderId}.",
                orderId);

            return ServiceResult.Fail(
                500,
                "Khong the huy don hang.");
        }
    }
}
