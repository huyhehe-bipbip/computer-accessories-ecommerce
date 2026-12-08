using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Linq;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin")]
public class AdminController : ControllerBase
{
    private readonly AppDbContext _context;

    public AdminController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("statistics")]
    public async Task<IActionResult> GetStatistics()
    {
        var cancelledStatus = "Cancelled";

        var totalRevenue = await _context.orders
            .Where(o => o.order_status != cancelledStatus)
            .SumAsync(o => (decimal?)o.total_amount) ?? 0;

        var completedRevenue = await _context.orders
            .Where(o => o.order_status == "Completed")
            .SumAsync(o => (decimal?)o.total_amount) ?? 0;

        var totalOrders = await _context.orders.CountAsync();
        var completedOrders = await _context.orders.CountAsync(o => o.order_status == "Completed");
        var pendingOrders = await _context.orders.CountAsync(o => o.order_status == "Pending");

        var totalProducts = await _context.products.CountAsync();

        var lowStockProducts = await _context.products
            .CountAsync(p => p.stock_quantity < 5);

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
            products_by_category = productsByCategory
        });
    }
}