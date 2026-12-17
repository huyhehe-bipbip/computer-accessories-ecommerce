using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Data;

[Route("api/[controller]")]
[ApiController]
public class OrdersController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly ILogger<OrdersController> _logger;

    private const decimal ShippingFee = 30000m;

    private static readonly string[] AllowedStatuses =
    {
        "Pending",
        "Processing",
        "Shipping",
        "Completed",
        "Cancelled"
    };

    private static readonly string[] AllowedPaymentStatuses =
    {
        "Pending",
        "Paid",
        "Cancelled",
        "Refunded"
    };

    private static readonly string[] AllowedPaymentMethods =
    {
        "COD",
        "BANK_TRANSFER"
    };

    public OrdersController(
        AppDbContext context,
        ILogger<OrdersController> logger)
    {
        _context = context;
        _logger = logger;
    }

    // ==========================================
    // 1. TAO DON HANG
    // GIU CHUC NANG CHECKOUT HIEN TAI
    // POST: api/orders
    // ==========================================

    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> CreateOrder(
        [FromBody] CreateOrderRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.customer_name) ||
            string.IsNullOrWhiteSpace(request.phone_number) ||
            string.IsNullOrWhiteSpace(request.shipping_address))
        {
            return BadRequest(new
            {
                message = "Vui long nhap day du thong tin giao hang."
            });
        }

        if (request.customer_name.Trim().Length > 100 ||
            request.phone_number.Trim().Length > 20 ||
            request.shipping_address.Trim().Length > 500)
        {
            return BadRequest(new
            {
                message = "Thong tin giao hang vuot qua do dai cho phep."
            });
        }

        if (!System.Text.RegularExpressions.Regex.IsMatch(
            request.phone_number.Trim(),
            @"^0[0-9]{9}$"))
        {
            return BadRequest(new
            {
                message = "So dien thoai khong hop le."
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
                message = "Don hang co san pham bi trung lap."
            });
        }

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            decimal subtotal = 0;

            var orderItems = new List<OrderItem>();

            foreach (var item in request.items
                .OrderBy(i => i.product_id))
            {
                var product = await _context.products
                    .FirstOrDefaultAsync(p =>
                        p.product_id == item.product_id);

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

                // Giu gia Guest cua checkout hien tai.
                decimal unitPrice = product.guest_price;

                if (unitPrice < 0)
                {
                    return BadRequest(new
                    {
                        message = "Gia san pham khong hop le."
                    });
                }

                subtotal += unitPrice * item.quantity;

                orderItems.Add(new OrderItem
                {
                    product_id = product.product_id,
                    quantity = item.quantity,
                    unit_price = unitPrice
                });

                product.stock_quantity -= item.quantity;
            }

            var order = new Order
            {
                customer_name = request.customer_name.Trim(),
                phone_number = request.phone_number.Trim(),
                shipping_address = request.shipping_address.Trim(),

                user_id = null,

                shipping_fee = ShippingFee,
                discount_amount = 0,
                coupon_code = null,

                total_amount = subtotal + ShippingFee,

                order_status = "Pending",

                payment_method = "COD",
                payment_status = "Pending",

                created_at = DateTime.Now
            };

            _context.orders.Add(order);

            await _context.SaveChangesAsync();

            foreach (var item in orderItems)
            {
                item.order_id = order.order_id;
            }

            _context.order_items.AddRange(orderItems);

            await _context.SaveChangesAsync();

            await transaction.CommitAsync();

            return Ok(new
            {
                message = "Tao don hang thanh cong.",

                order_id = order.order_id,
                customer_name = order.customer_name,
                phone_number = order.phone_number,
                shipping_address = order.shipping_address,

                subtotal,
                shipping_fee = order.shipping_fee,
                discount_amount = order.discount_amount,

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

            return StatusCode(500, new
            {
                message = "Khong the tao don hang."
            });
        }
    }

    // ==========================================
    // 2. ADMIN XEM DANH SACH DON HANG
    // GET: api/orders
    // ==========================================

    [HttpGet]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetOrders(
        [FromQuery] string? search = null,
        [FromQuery] string? status = null,
        [FromQuery] string? payment_status = null,
        [FromQuery] string? payment_method = null,
        [FromQuery] string? customer_type = null)
    {
        var query = _context.orders
            .AsNoTracking()
            .AsQueryable();

        // Tim kiem theo ID, ten, so dien thoai.
        if (!string.IsNullOrWhiteSpace(search))
        {
            var keyword = search.Trim();

            bool isOrderId = int.TryParse(
                keyword,
                out int orderId);

            query = query.Where(o =>
                o.customer_name.Contains(keyword) ||
                o.phone_number.Contains(keyword) ||
                (isOrderId && o.order_id == orderId));
        }

        // Loc trang thai don hang.
        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalizedStatus =
                NormalizeValue(status, AllowedStatuses);

            if (normalizedStatus == null)
            {
                return BadRequest(new
                {
                    message = "Trang thai don hang khong hop le."
                });
            }

            query = query.Where(o =>
                (o.order_status ?? "Pending") == normalizedStatus);
        }

        // Loc trang thai thanh toan.
        if (!string.IsNullOrWhiteSpace(payment_status))
        {
            var normalizedPaymentStatus =
                NormalizeValue(
                    payment_status,
                    AllowedPaymentStatuses);

            if (normalizedPaymentStatus == null)
            {
                return BadRequest(new
                {
                    message = "Trang thai thanh toan khong hop le."
                });
            }

            query = query.Where(o =>
                o.payment_status == normalizedPaymentStatus);
        }

        // Loc phuong thuc thanh toan.
        if (!string.IsNullOrWhiteSpace(payment_method))
        {
            var normalizedPaymentMethod =
                NormalizeValue(
                    payment_method,
                    AllowedPaymentMethods);

            if (normalizedPaymentMethod == null)
            {
                return BadRequest(new
                {
                    message = "Phuong thuc thanh toan khong hop le."
                });
            }

            query = query.Where(o =>
                o.payment_method == normalizedPaymentMethod);
        }

        // Loc Guest hoac Member.
        if (!string.IsNullOrWhiteSpace(customer_type))
        {
            var type = customer_type.Trim().ToLowerInvariant();

            if (type == "guest")
            {
                query = query.Where(o => o.user_id == null);
            }
            else if (type == "member")
            {
                query = query.Where(o => o.user_id != null);
            }
            else
            {
                return BadRequest(new
                {
                    message = "Loai khach hang khong hop le."
                });
            }
        }

        var orders = await query
            .OrderByDescending(o => o.created_at)
            .ThenByDescending(o => o.order_id)
            .Select(o => new
            {
                order_id = o.order_id,
                user_id = o.user_id,

                customer_type = o.user_id == null
                    ? "Guest"
                    : "Member",

                customer_name = o.customer_name,
                phone_number = o.phone_number,
                shipping_address = o.shipping_address,

                subtotal = o.total_amount
                    + o.discount_amount
                    - o.shipping_fee,

                discount_amount = o.discount_amount,
                coupon_code = o.coupon_code,
                shipping_fee = o.shipping_fee,

                total_amount = o.total_amount,

                order_status = o.order_status ?? "Pending",

                payment_method = o.payment_method,
                payment_status = o.payment_status,

                created_at = o.created_at
            })
            .ToListAsync();

        return Ok(orders);
    }

    // ==========================================
    // 3. ADMIN XEM CHI TIET DON HANG
    // GET: api/orders/{id}
    // ==========================================

    [HttpGet("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetOrderById(int id)
    {
        var order = await _context.orders
            .AsNoTracking()
            .Where(o => o.order_id == id)
            .Select(o => new
            {
                order_id = o.order_id,
                user_id = o.user_id,

                customer_type = o.user_id == null
                    ? "Guest"
                    : "Member",

                customer_name = o.customer_name,
                phone_number = o.phone_number,
                shipping_address = o.shipping_address,

                subtotal = o.total_amount
                    + o.discount_amount
                    - o.shipping_fee,

                discount_amount = o.discount_amount,
                coupon_code = o.coupon_code,
                shipping_fee = o.shipping_fee,
                total_amount = o.total_amount,

                order_status = o.order_status ?? "Pending",

                payment_method = o.payment_method,
                payment_status = o.payment_status,

                created_at = o.created_at,

                order_items = _context.order_items
                    .Where(oi => oi.order_id == o.order_id)
                    .Select(oi => new
                    {
                        order_item_id = oi.order_item_id,

                        product_id = oi.product_id,

                        product_name = _context.products
                            .Where(p =>
                                p.product_id == oi.product_id)
                            .Select(p => p.product_name)
                            .FirstOrDefault(),

                        quantity = oi.quantity,
                        unit_price = oi.unit_price,

                        line_total =
                            oi.quantity * oi.unit_price
                    })
                    .ToList()
            })
            .FirstOrDefaultAsync();

        if (order == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay don hang."
            });
        }

        return Ok(order);
    }

    // ==========================================
    // 4. ADMIN CAP NHAT TRANG THAI DON HANG
    // PUT: api/orders/{id}/status
    // ==========================================

    [HttpPut("{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateOrderStatus(
        int id,
        [FromBody] UpdateOrderStatusRequest request)
    {
        var newStatus = NormalizeValue(
            request.order_status,
            AllowedStatuses);

        if (newStatus == null)
        {
            return BadRequest(new
            {
                message = "Trang thai don hang khong hop le.",
                allowed_statuses = AllowedStatuses
            });
        }

        if (request.refund_confirmed &&
            newStatus != "Cancelled")
        {
            return BadRequest(new
            {
                message =
                    "Chi xac nhan hoan tien khi huy don hang."
            });
        }

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var order = await _context.orders
                .FirstOrDefaultAsync(o => o.order_id == id);

            if (order == null)
            {
                return NotFound(new
                {
                    message = "Khong tim thay don hang."
                });
            }

            var currentStatus = NormalizeValue(
                order.order_status ?? "Pending",
                AllowedStatuses);

            var paymentStatus = NormalizeValue(
                order.payment_status,
                AllowedPaymentStatuses);

            var paymentMethod = NormalizeValue(
                order.payment_method,
                AllowedPaymentMethods);

            if (currentStatus == null ||
                paymentStatus == null ||
                paymentMethod == null)
            {
                return Conflict(new
                {
                    message = "Du lieu trang thai don hang khong hop le."
                });
            }

            // Trang thai khong thay doi.
            // Tranh huy don va hoan kho lan thu hai.
            if (currentStatus == newStatus)
            {
                return Ok(new
                {
                    message = "Don hang da o trang thai nay.",
                    order_id = order.order_id,
                    order_status = order.order_status,
                    payment_status = order.payment_status
                });
            }

            // Kiem tra trinh tu xu ly don hang.
            if (!CanChangeStatus(currentStatus, newStatus))
            {
                return BadRequest(new
                {
                    message =
                        $"Khong the chuyen tu {currentStatus} sang {newStatus}."
                });
            }

            // ==================================
            // HUY DON VA HOAN LAI TON KHO
            // ==================================

            if (newStatus == "Cancelled")
            {
                // Don da thanh toan phai hoan tien truoc.
                if (paymentStatus == "Paid" &&
                    !request.refund_confirmed)
                {
                    return Conflict(new
                    {
                        message =
                            "Don hang da thanh toan. Can hoan tien va xac nhan truoc khi huy."
                    });
                }

                if (request.refund_confirmed &&
                    paymentStatus != "Paid")
                {
                    return BadRequest(new
                    {
                        message =
                            "Don hang khong o trang thai da thanh toan."
                    });
                }

                var orderItems = await _context.order_items
                    .Where(oi => oi.order_id == id)
                    .OrderBy(oi => oi.product_id)
                    .ToListAsync();

                if (orderItems.Count == 0)
                {
                    return BadRequest(new
                    {
                        message =
                            "Don hang khong co chi tiet san pham."
                    });
                }

                foreach (var item in orderItems)
                {
                    if (item.product_id == null ||
                        item.quantity <= 0)
                    {
                        return BadRequest(new
                        {
                            message =
                                "Chi tiet san pham khong hop le."
                        });
                    }

                    var product = await _context.products
                        .FirstOrDefaultAsync(p =>
                            p.product_id ==
                            item.product_id.Value);

                    if (product == null)
                    {
                        return Conflict(new
                        {
                            message =
                                $"Khong tim thay san pham ID {item.product_id} de hoan kho."
                        });
                    }

                    checked
                    {
                        product.stock_quantity += item.quantity;
                    }
                }
// Hoàn lại một lượt sử dụng mã giảm giá khi hủy đơn
if (!string.IsNullOrWhiteSpace(order.coupon_code))
{
    var code = order.coupon_code;

    var restored = await _context.coupons
        .Where(c => c.coupon_code == code
                 && c.used_count > 0)
        .ExecuteUpdateAsync(update => update.SetProperty(
            c => c.used_count,
            c => c.used_count - 1));

    if (restored != 1)
    {
        return Conflict(new
        {
            message = "Cannot restore coupon usage. Check the coupon record before cancelling."
        });
    }
}
                order.payment_status =
                    paymentStatus == "Paid" ||
                    paymentStatus == "Refunded"
                        ? "Refunded"
                        : "Cancelled";
            }
            else
            {
                // Don da huy thanh toan hoac hoan tien
                // khong duoc tiep tuc xu ly.
                if (paymentStatus == "Cancelled" ||
                    paymentStatus == "Refunded")
                {
                    return Conflict(new
                    {
                        message =
                            "Trang thai thanh toan khong cho phep xu ly don hang."
                    });
                }

                // Don chuyen khoan phai duoc xac nhan
                // thanh toan truoc khi xu ly.
                if (paymentMethod == "BANK_TRANSFER" &&
                    paymentStatus != "Paid")
                {
                    return Conflict(new
                    {
                        message =
                            "Don hang chua duoc xac nhan thanh toan."
                    });
                }

                // COD: hoan thanh dong nghia Admin
                // da xac nhan giao hang va thu tien.
                if (paymentMethod == "COD" &&
                    newStatus == "Completed")
                {
                    order.payment_status = "Paid";
                }
            }

            order.order_status = newStatus;

            await _context.SaveChangesAsync();

            await transaction.CommitAsync();

            return Ok(new
            {
                message = newStatus == "Cancelled"
                    ? "Huy don hang va hoan kho thanh cong."
                    : "Cap nhat trang thai don hang thanh cong.",

                order_id = order.order_id,
                order_status = order.order_status,

                payment_method = order.payment_method,
                payment_status = order.payment_status
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to update order {OrderId}.",
                id);

            return StatusCode(500, new
            {
                message = "Co loi khi cap nhat don hang."
            });
        }
    }

    // ==========================================
    // 5. ADMIN XAC NHAN THANH TOAN
    // PUT: api/orders/{id}/payment-status
    // ==========================================

    [HttpPut("{id:int}/payment-status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdatePaymentStatus(
        int id,
        [FromBody] UpdateOrderPaymentRequest request)
    {
        if (!string.Equals(
            request.payment_status?.Trim(),
            "Paid",
            StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new
            {
                message =
                    "API nay chi dung de xac nhan da nhan thanh toan."
            });
        }

        if (!request.received_amount.HasValue ||
            request.received_amount.Value < 0)
        {
            return BadRequest(new
            {
                message = "So tien da nhan khong hop le."
            });
        }

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var order = await _context.orders
                .FirstOrDefaultAsync(o => o.order_id == id);

            if (order == null)
            {
                return NotFound(new
                {
                    message = "Khong tim thay don hang."
                });
            }

            var status = NormalizeValue(
                order.order_status ?? "Pending",
                AllowedStatuses);

            var paymentStatus = NormalizeValue(
                order.payment_status,
                AllowedPaymentStatuses);

            var paymentMethod = NormalizeValue(
                order.payment_method,
                AllowedPaymentMethods);

            if (status == null ||
                paymentStatus == null ||
                paymentMethod == null)
            {
                return Conflict(new
                {
                    message = "Du lieu don hang khong hop le."
                });
            }

            if (status == "Cancelled" ||
                paymentStatus == "Cancelled" ||
                paymentStatus == "Refunded")
            {
                return BadRequest(new
                {
                    message =
                        "Don hang da huy hoac hoan tien."
                });
            }

            // So tien Admin xac nhan phai bang tong don.
            if (request.received_amount.Value !=
                order.total_amount)
            {
                return BadRequest(new
                {
                    message =
                        "So tien da nhan khong khop voi tong don hang.",

                    expected_amount = order.total_amount
                });
            }

            // COD chi xac nhan thanh toan khi da giao.
            if (paymentMethod == "COD" &&
                status != "Completed")
            {
                return Conflict(new
                {
                    message =
                        "Don hang COD chua hoan thanh giao hang."
                });
            }

            if (paymentStatus == "Paid")
            {
                return Ok(new
                {
                    message =
                        "Don hang da duoc xac nhan thanh toan.",

                    order_id = order.order_id,
                    payment_status = order.payment_status
                });
            }

            order.payment_status = "Paid";

            await _context.SaveChangesAsync();

            await transaction.CommitAsync();

            return Ok(new
            {
                message =
                    "Xac nhan thanh toan thanh cong.",

                order_id = order.order_id,
                total_amount = order.total_amount,

                payment_method = order.payment_method,
                payment_status = order.payment_status
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to confirm payment for order {OrderId}.",
                id);

            return StatusCode(500, new
            {
                message =
                    "Co loi khi xac nhan thanh toan."
            });
        }
    }

    // ==========================================
    // 6. KIEM TRA CHUYEN TRANG THAI
    // ==========================================

    private static bool CanChangeStatus(
        string currentStatus,
        string newStatus)
    {
        return currentStatus switch
        {
            "Pending" =>
                newStatus == "Processing" ||
                newStatus == "Cancelled",

            "Processing" =>
                newStatus == "Shipping" ||
                newStatus == "Cancelled",

            "Shipping" =>
                newStatus == "Completed" ||
                newStatus == "Cancelled",

            _ => false
        };
    }

    // ==========================================
    // 7. CHUAN HOA TRANG THAI
    // ==========================================

    private static string? NormalizeValue(
        string? value,
        string[] allowedValues)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        return allowedValues.FirstOrDefault(v =>
            string.Equals(
                v,
                value.Trim(),
                StringComparison.OrdinalIgnoreCase));
    }
}

// ==========================================
// REQUEST TAO DON HANG
// ==========================================

public class CreateOrderRequest
{
    [Required]
    public string customer_name { get; set; } = string.Empty;

    [Required]
    public string phone_number { get; set; } = string.Empty;

    [Required]
    public string shipping_address { get; set; } = string.Empty;

    [Required]
    public List<CreateOrderItemRequest> items { get; set; } = new();
}

public class CreateOrderItemRequest
{
    [Range(1, int.MaxValue)]
    public int product_id { get; set; }

    [Range(1, int.MaxValue)]
    public int quantity { get; set; }
}

// ==========================================
// REQUEST CAP NHAT TRANG THAI DON HANG
// ==========================================

public class UpdateOrderStatusRequest
{
    [Required]
    public string order_status { get; set; } = string.Empty;

    public bool refund_confirmed { get; set; } = false;
}

// ==========================================
// REQUEST XAC NHAN THANH TOAN
// ==========================================

public class UpdateOrderPaymentRequest
{
    [Required]
    public string payment_status { get; set; } = string.Empty;

    [Required]
    public decimal? received_amount { get; set; }
}