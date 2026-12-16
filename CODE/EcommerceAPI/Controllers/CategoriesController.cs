using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/[controller]")]
[ApiController]
public class CategoriesController : ControllerBase
{
    private const int MaxCategoryNameLength = 100;

    private readonly AppDbContext _context;

    public CategoriesController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetCategories()
    {
        var categories = await _context.categories
            .AsNoTracking()
            .OrderBy(c => c.category_name)
            .ThenBy(c => c.category_id)
            .ToListAsync();

        return Ok(categories);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetCategory(int id)
    {
        var category = await _context.categories
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.category_id == id);

        if (category == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy danh mục."
            });
        }

        return Ok(category);
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateCategory([FromBody] Category category)
    {
        if (category == null || string.IsNullOrWhiteSpace(category.category_name))
        {
            return BadRequest(new
            {
                message = "Tên danh mục không được để trống."
            });
        }

        string categoryName = category.category_name.Trim();

        if (categoryName.Length > MaxCategoryNameLength)
        {
            return BadRequest(new
            {
                message = $"Tên danh mục không được vượt quá {MaxCategoryNameLength} ký tự."
            });
        }

        string normalizedName = categoryName.ToLower();

        bool categoryExists = await _context.categories
            .AnyAsync(c => c.category_name.Trim().ToLower() == normalizedName);

        if (categoryExists)
        {
            return BadRequest(new
            {
                message = $"Danh mục \"{categoryName}\" đã tồn tại. Vui lòng nhập tên khác."
            });
        }

        category.category_id = 0;
        category.category_name = categoryName;
        category.description = string.IsNullOrWhiteSpace(category.description) ? null : category.description.Trim();
        category.image_url = string.IsNullOrWhiteSpace(category.image_url) ? null : category.image_url.Trim();

        _context.categories.Add(category);

        await _context.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetCategory),
            new { id = category.category_id },
            category
        );
    }

    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateCategory(int id, [FromBody] Category updatedCategory)
    {
        if (updatedCategory == null || string.IsNullOrWhiteSpace(updatedCategory.category_name))
        {
            return BadRequest(new
            {
                message = "Tên danh mục không được để trống."
            });
        }

        var category = await _context.categories.FindAsync(id);

        if (category == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy danh mục."
            });
        }

        string categoryName = updatedCategory.category_name.Trim();

        if (categoryName.Length > MaxCategoryNameLength)
        {
            return BadRequest(new
            {
                message = $"Tên danh mục không được vượt quá {MaxCategoryNameLength} ký tự."
            });
        }

        string normalizedName = categoryName.ToLower();

        bool categoryExists = await _context.categories
            .AnyAsync(c =>
                c.category_id != id &&
                c.category_name.Trim().ToLower() == normalizedName);

        if (categoryExists)
        {
            return BadRequest(new
            {
                message = $"Danh mục \"{categoryName}\" đã tồn tại. Vui lòng nhập tên khác."
            });
        }

        category.category_name = categoryName;
        category.description = string.IsNullOrWhiteSpace(updatedCategory.description) ? null : updatedCategory.description.Trim();
        if (updatedCategory.image_url != null)
        {
            category.image_url = string.IsNullOrWhiteSpace(updatedCategory.image_url) ? null : updatedCategory.image_url.Trim();
        }

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Cập nhật danh mục thành công.",
            category
        });
    }

    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var category = await _context.categories.FindAsync(id);

        if (category == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy danh mục."
            });
        }

        int productCount = await _context.products
            .CountAsync(p => p.category_id == id);

        if (productCount > 0)
        {
            return BadRequest(new
            {
                message = $"Không thể xóa danh mục \"{category.category_name}\" vì đang có {productCount} sản phẩm thuộc danh mục này.",
                product_count = productCount
            });
        }

        _context.categories.Remove(category);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return BadRequest(new
            {
                message = "Không thể xóa danh mục vì đang được sử dụng ở dữ liệu khác."
            });
        }

        return Ok(new
        {
            message = "Xóa danh mục thành công.",
            category_id = id
        });
    }
}
