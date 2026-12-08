
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin")]
public class CustomersController : ControllerBase
{
    private readonly AppDbContext _context;

    public CustomersController(AppDbContext context)
    {
        _context = context;
    }

    // ==========================================
    // 1. DANH SACH VA TIM KIEM KHACH HANG
    // GET: api/customers
    // GET: api/customers?search=Nguyen
    // ==========================================

    [HttpGet]
    public async Task<IActionResult> GetCustomers(
        [FromQuery] string? search)
    {
        var query = _context.users
            .AsNoTracking()
            .Where(u => u.role == "Member");

        if (!string.IsNullOrWhiteSpace(search))
        {
            var keyword = search.Trim();

            query = query.Where(u =>
                u.full_name.Contains(keyword) ||
                u.email.Contains(keyword) ||
                (u.phone_number != null &&
                 u.phone_number.Contains(keyword)));
        }

        var customers = await query
            .OrderByDescending(u => u.created_at)
            .Select(u => new
            {
                user_id = u.user_id,
                full_name = u.full_name,
                email = u.email,
                phone_number = u.phone_number,
                address = u.address,
                role = u.role,
                is_active = u.is_active,
                created_at = u.created_at
            })
            .ToListAsync();

        return Ok(customers);
    }

    // ==========================================
    // 2. XEM CHI TIET KHACH HANG
    // GET: api/customers/{id}
    // ==========================================

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetCustomerById(int id)
    {
        var customer = await _context.users
            .AsNoTracking()
            .Where(u =>
                u.user_id == id &&
                u.role == "Member")
            .Select(u => new
            {
                user_id = u.user_id,
                full_name = u.full_name,
                email = u.email,
                phone_number = u.phone_number,
                address = u.address,
                role = u.role,
                is_active = u.is_active,
                created_at = u.created_at
            })
            .FirstOrDefaultAsync();

        if (customer == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay khach hang."
            });
        }

        return Ok(customer);
    }

    // ==========================================
    // 3. KHOA / MO KHOA TAI KHOAN
    // PUT: api/customers/{id}/status
    // ==========================================

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> UpdateCustomerStatus(
        int id,
        [FromBody] UpdateCustomerStatusRequest request)
    {
        if (request == null || request.is_active == null)
        {
            return BadRequest(new
            {
                message = "Vui long cung cap trang thai tai khoan."
            });
        }

        var customer = await _context.users
            .FirstOrDefaultAsync(u =>
                u.user_id == id &&
                u.role == "Member");

        if (customer == null)
        {
            return NotFound(new
            {
                message = "Khong tim thay khach hang."
            });
        }

        customer.is_active = request.is_active.Value;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = customer.is_active
                ? "Mo khoa tai khoan thanh cong."
                : "Khoa tai khoan thanh cong.",

            user_id = customer.user_id,
            full_name = customer.full_name,
            email = customer.email,
            is_active = customer.is_active
        });
    }
}

// ==========================================
// REQUEST CAP NHAT TRANG THAI
// ==========================================

public class UpdateCustomerStatusRequest
{
    [Required]
    public bool? is_active { get; set; }
}
