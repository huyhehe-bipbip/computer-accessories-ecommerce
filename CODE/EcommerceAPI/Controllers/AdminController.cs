using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Linq;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin")]
public class AdminController : ControllerBase
{
    private const string StatusPending = "Pending";
    private const string StatusProcessing = "Processing";
    private const string StatusShipping = "Shipping";
    private const string StatusCompleted = "Completed";
    private const string StatusCancelled = "Cancelled";

    private const string RoleMember = "Member";

    private readonly AppDbContext _context;

    public AdminController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("statistics")]
    public async Task<IActionResult> GetStatistics()
    {
        var totalRevenue = await _context.orders
            .Where(o => o.order_status != StatusCancelled)
            .SumAsync(o => (decimal?)o.total_amount) ?? 0;

        var completedRevenue = await _context.orders
            .Where(o => o.order_status == StatusCompleted)
            .SumAsync(o => (decimal?)o.total_amount) ?? 0;

        var totalOrders = await _context.orders.CountAsync();
        var completedOrders = await _context.orders.CountAsync(o => o.order_status == StatusCompleted);
        var pendingOrders = await _context.orders.CountAsync(o => o.order_status == StatusPending);

        var totalProducts = await _context.products.CountAsync();

        var lowStockProducts = await _context.products
            .CountAsync(p => p.stock_quantity < 5);

        var totalUsers = await _context.users.CountAsync();

        var totalCustomers = await _context.users
            .CountAsync(u => u.role == RoleMember);

        var activeCustomers = await _context.users
            .CountAsync(u => u.role == RoleMember && u.is_active);

        var productsByCategory = await _context.categories
            .Select(c => new
            {
                category_id = c.category_id,
                category_name = c.category_name,
                product_count = _context.products.Count(p => p.category_id == c.category_id)
            })
            .ToListAsync();

        return Ok(new
        {
            total_revenue = totalRevenue,
            completed_revenue = completedRevenue,
            total_orders = totalOrders,
            completed_orders = completedOrders,
            pending_orders = pendingOrders,
            total_products = totalProducts,
            low_stock_products = lowStockProducts,
            total_users = totalUsers,
            total_customers = totalCustomers,
            active_customers = activeCustomers,
            products_by_category = productsByCategory
        });
    }

    [HttpGet("sales-report")]
    public async Task<IActionResult> GetSalesReport(
        [FromQuery] string? period,
        [FromQuery] DateTime? startDate,
        [FromQuery] DateTime? endDate)
    {
        string normalizedPeriod = string.IsNullOrWhiteSpace(period)
            ? "day"
            : period.Trim().ToLower();

        if (normalizedPeriod != "day" &&
            normalizedPeriod != "week" &&
            normalizedPeriod != "month")
        {
            return BadRequest(new
            {
                message = "Tham số period không hợp lệ. Chỉ chấp nhận: day, week hoặc month."
            });
        }

        if (startDate.HasValue && endDate.HasValue &&
            startDate.Value.Date > endDate.Value.Date)
        {
            return BadRequest(new
            {
                message = "Ngày bắt đầu không được lớn hơn ngày kết thúc."
            });
        }

        var query = _context.orders
            .AsNoTracking()
            .Where(o => o.created_at != null);

        if (startDate.HasValue)
        {
            DateTime fromDate = startDate.Value.Date;
            query = query.Where(o => o.created_at >= fromDate);
        }

        if (endDate.HasValue)
        {
            DateTime toDateExclusive = endDate.Value.Date.AddDays(1);
            query = query.Where(o => o.created_at < toDateExclusive);
        }

        var rawOrders = await query
            .Select(o => new
            {
                created_at = (DateTime)o.created_at!,
                order_status = o.order_status,
                total_amount = o.total_amount
            })
            .ToListAsync();

        var orders = rawOrders
            .Select(o => new
            {
                o.created_at,
                status = string.IsNullOrWhiteSpace(o.order_status) ? StatusPending : o.order_status,
                o.total_amount
            })
            .ToList();

        decimal validRevenue = orders
            .Where(o => o.status != StatusCancelled)
            .Sum(o => o.total_amount);

        decimal completedRevenue = orders
            .Where(o => o.status == StatusCompleted)
            .Sum(o => o.total_amount);

        var breakdown = orders
            .GroupBy(o => GetBucketStart(o.created_at, normalizedPeriod))
            .OrderBy(g => g.Key)
            .Select(g => new
            {
                label = BuildLabel(g.Key, normalizedPeriod),
                order_count = g.Count(),
                valid_revenue = g
                    .Where(o => o.status != StatusCancelled)
                    .Sum(o => o.total_amount),
                completed_revenue = g
                    .Where(o => o.status == StatusCompleted)
                    .Sum(o => o.total_amount)
            })
            .ToList();

        return Ok(new
        {
            period = normalizedPeriod,
            start_date = startDate.HasValue
                ? startDate.Value.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
                : null,
            end_date = endDate.HasValue
                ? endDate.Value.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
                : null,
            valid_revenue = validRevenue,
            completed_revenue = completedRevenue,
            total_orders = orders.Count,
            completed_orders = orders.Count(o => o.status == StatusCompleted),
            pending_orders = orders.Count(o => o.status == StatusPending),
            processing_orders = orders.Count(o => o.status == StatusProcessing),
            shipping_orders = orders.Count(o => o.status == StatusShipping),
            cancelled_orders = orders.Count(o => o.status == StatusCancelled),
            breakdown
        });
    }

    private static DateTime GetBucketStart(DateTime date, string period)
    {
        DateTime day = date.Date;

        if (period == "week")
        {
            int daysSinceMonday = ((int)day.DayOfWeek + 6) % 7;
            return day.AddDays(-daysSinceMonday);
        }

        if (period == "month")
        {
            return new DateTime(day.Year, day.Month, 1);
        }

        return day;
    }

    private static string BuildLabel(DateTime bucketStart, string period)
    {
        if (period == "week")
        {
            DateTime bucketEnd = bucketStart.AddDays(6);
            return bucketStart.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)
                + " - "
                + bucketEnd.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
        }

        if (period == "month")
        {
            return bucketStart.ToString("MM/yyyy", CultureInfo.InvariantCulture);
        }

        return bucketStart.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
    }
}
