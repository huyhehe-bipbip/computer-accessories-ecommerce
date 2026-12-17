using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace EcommerceAPI.Services;

// ==========================================
// NGUOI THAO TAC THANH TOAN QR
// Member (UserId) | Admin | Guest (xac minh bang so dien thoai)
// ==========================================

public sealed record QrActor(int? UserId, bool IsAdmin)
{
    public bool IsGuest => !UserId.HasValue && !IsAdmin;
}

// ==========================================
// SERVICE THANH TOAN QR MO PHONG (TASK-10)
// - Tao thong tin thanh toan + noi dung QR mo phong.
// - Xac nhan thanh toan mo phong, cap nhat payment_status.
// - Khong tich hop ngan hang that, khong doi schema.
// ==========================================

public class QrPaymentService
{
    // Thong tin ngan hang MO PHONG hien thi tren trang thanh toan.
    public const string BankName = "TechGear Demo Bank";
    public const string AccountNumber = "0123 4567 89";
    public const string AccountName = "TECHGEAR DEMO";

    private const string BankTransfer = "BANK_TRANSFER";

    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly ILogger _logger;

    public QrPaymentService(
        AppDbContext context,
        IConfiguration configuration,
        ILogger logger)
    {
        _context = context;
        _configuration = configuration;
        _logger = logger;
    }

    // Mac dinh bat. Dat Payments:QrSimulation:Enabled=false de tat
    // chuc nang xac nhan thanh toan mo phong (vi du khi dung that).
    public bool SimulationEnabled =>
        !bool.TryParse(
            _configuration["Payments:QrSimulation:Enabled"],
            out bool enabled) || enabled;

    public static string TransferContent(int orderId)
    {
        return $"TECHGEAR{orderId}";
    }

    // ==========================================
    // 1. XAC DINH NGUOI THAO TAC
    // ==========================================

    public (QrActor? Actor, ServiceResult? Error) ResolveActor(
        ClaimsPrincipal user,
        IHeaderDictionary headers)
    {
        if (user.Identity?.IsAuthenticated == true)
        {
            if (user.IsInRole("Admin"))
            {
                return (new QrActor(null, true), null);
            }

            if (!user.IsInRole("Member"))
            {
                return (null, ServiceResult.Fail(
                    403,
                    "Tai khoan khong co quyen thanh toan don hang."));
            }

            var claim = user
                .FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(claim, out int userId) || userId <= 0)
            {
                return (null, ServiceResult.Fail(
                    401,
                    "Token khong hop le."));
            }

            return (new QrActor(userId, false), null);
        }

        // Gui Token nhung Token sai thi khong coi la Guest.
        if (headers.ContainsKey("Authorization"))
        {
            return (null, ServiceResult.Fail(
                401,
                "Token khong hop le."));
        }

        return (new QrActor(null, false), null);
    }

    // ==========================================
    // 2. LAY DON HANG + KIEM TRA QUYEN SO HUU
    // Member: dung user_id | Guest: ma don + so dien thoai
    // Khong dung chu don -> 404 de khong lo don co ton tai.
    // ==========================================

    private async Task<(Order? Order, ServiceResult? Error)> LoadOrderAsync(
        QrActor actor,
        int orderId,
        string? phoneNumber)
    {
        string phone = phoneNumber?.Trim() ?? string.Empty;

        if (orderId <= 0)
        {
            return (null, ServiceResult.Fail(
                404,
                "Khong tim thay don hang."));
        }

        if (actor.IsGuest && phone.Length == 0)
        {
            return (null, ServiceResult.Fail(
                400,
                "Vui long nhap so dien thoai dat hang."));
        }

        var order = await _context.orders
            .AsNoTracking()
            .FirstOrDefaultAsync(o => o.order_id == orderId);

        bool allowed = order != null && (
            actor.IsAdmin ||
            (actor.UserId.HasValue
                ? order.user_id == actor.UserId
                : order.user_id == null &&
                  order.phone_number == phone));

        if (order == null || !allowed)
        {
            return (null, ServiceResult.Fail(
                404,
                "Khong tim thay don hang."));
        }

        return (order, null);
    }

    private static bool IsBankTransfer(Order order)
    {
        return string.Equals(
            order.payment_method,
            BankTransfer,
            StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsCancelled(Order order)
    {
        return string.Equals(
                order.order_status,
                "Cancelled",
                StringComparison.OrdinalIgnoreCase) ||
            string.Equals(
                order.payment_status,
                "Cancelled",
                StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsPaid(Order order)
    {
        return string.Equals(
            order.payment_status,
            "Paid",
            StringComparison.OrdinalIgnoreCase);
    }

    // So tien chuyen khoan phai la so nguyen VND.
    private static bool HasPayableAmount(Order order)
    {
        return order.total_amount > 0 &&
            order.total_amount == decimal.Truncate(order.total_amount);
    }

    // ==========================================
    // 3. THONG TIN THANH TOAN QR CUA DON HANG
    // ==========================================

    public async Task<ServiceResult> GetPaymentInfoAsync(
        QrActor actor,
        int orderId,
        string? phoneNumber)
    {
        try
        {
            var (order, error) =
                await LoadOrderAsync(actor, orderId, phoneNumber);

            if (error != null)
            {
                return error;
            }

            var found = order!;

            if (!IsBankTransfer(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang khong su dung chuyen khoan QR.");
            }

            if (IsCancelled(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang da bi huy.");
            }

            if (!HasPayableAmount(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Thong tin thanh toan khong hop le.");
            }

            bool paid = IsPaid(found);
            string content = TransferContent(found.order_id);
            decimal amount = decimal.Truncate(found.total_amount);

            return ServiceResult.Ok(200, new
            {
                order_id = found.order_id,
                order_code = $"TG-{found.order_id}",
                amount,
                transfer_content = content,

                // Noi dung ma QR mo phong (frontend ve thanh anh QR).
                qr_payload =
                    $"TECHGEAR|SIMULATED|ORDER={found.order_id}" +
                    $"|AMOUNT={amount:0}|CONTENT={content}",

                bank = new
                {
                    bank_name = BankName,
                    account_number = AccountNumber,
                    account_name = AccountName
                },

                payment_method = found.payment_method,
                payment_status = found.payment_status,
                order_status = found.order_status,

                simulated = true,
                can_confirm = SimulationEnabled &&
                    !paid &&
                    string.Equals(
                        found.payment_status,
                        "Pending",
                        StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(
                        found.order_status ?? "Pending",
                        "Pending",
                        StringComparison.OrdinalIgnoreCase)
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to load QR payment info for order {OrderId}.",
                orderId);

            return ServiceResult.Fail(
                500,
                "Khong the tai thong tin thanh toan.");
        }
    }

    // ==========================================
    // 4. XAC NHAN THANH TOAN MO PHONG
    // - Kiem tra quyen (Member/Guest/Admin) tai Backend.
    // - Kiem tra so tien va noi dung chuyen khoan khop don hang.
    // - Doi payment_status Pending -> Paid nguyen tu.
    // - Lan xac nhan thu hai tra 409 (khong xu ly trung lap).
    // ==========================================

    public async Task<ServiceResult> ConfirmPaymentAsync(
        QrActor actor,
        int orderId,
        decimal? amount,
        string? transferContent,
        string? phoneNumber)
    {
        if (!SimulationEnabled)
        {
            return ServiceResult.Fail(
                503,
                "Chuc nang xac nhan thanh toan mo phong dang tat.");
        }

        try
        {
            var (order, error) =
                await LoadOrderAsync(actor, orderId, phoneNumber);

            if (error != null)
            {
                return error;
            }

            var found = order!;

            if (!IsBankTransfer(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang khong su dung chuyen khoan QR.");
            }

            if (IsCancelled(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang da bi huy.");
            }

            if (!HasPayableAmount(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Thong tin thanh toan khong hop le.");
            }

            if (!amount.HasValue || amount.Value != found.total_amount)
            {
                return ServiceResult.Fail(
                    400,
                    "So tien thanh toan khong khop voi don hang.");
            }

            if (!string.Equals(
                transferContent?.Trim(),
                TransferContent(found.order_id),
                StringComparison.OrdinalIgnoreCase))
            {
                return ServiceResult.Fail(
                    400,
                    "Noi dung chuyen khoan khong dung.");
            }

            if (IsPaid(found))
            {
                return ServiceResult.Fail(
                    409,
                    "Don hang da duoc thanh toan truoc do.");
            }

            decimal total = found.total_amount;

            // Chi doi trang thai khi don van Pending va so tien khong doi.
            int changed = await _context.orders
                .Where(o =>
                    o.order_id == orderId &&
                    o.payment_method == BankTransfer &&
                    o.payment_status == "Pending" &&
                    o.order_status == "Pending" &&
                    o.total_amount == total)
                .ExecuteUpdateAsync(s => s.SetProperty(
                    o => o.payment_status,
                    "Paid"));

            if (changed == 0)
            {
                // Co nguoi khac vua xac nhan, huy hoac doi trang thai don.
                var latest = await _context.orders
                    .AsNoTracking()
                    .Where(o => o.order_id == orderId)
                    .Select(o => o.payment_status)
                    .FirstOrDefaultAsync();

                return ServiceResult.Fail(
                    409,
                    string.Equals(
                        latest,
                        "Paid",
                        StringComparison.OrdinalIgnoreCase)
                        ? "Don hang da duoc thanh toan truoc do."
                        : "Don hang vua thay doi trang thai. Vui long tai lai.");
            }

            return ServiceResult.Ok(200, new
            {
                message = "Xac nhan thanh toan thanh cong.",
                order_id = found.order_id,
                order_code = $"TG-{found.order_id}",
                amount = decimal.Truncate(total),
                payment_method = found.payment_method,
                payment_status = "Paid",
                simulated = true,
                confirmed_at = DateTime.Now
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Unable to confirm QR payment for order {OrderId}.",
                orderId);

            return ServiceResult.Fail(
                500,
                "Khong the xac nhan thanh toan.");
        }
    }
}
