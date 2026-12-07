
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/[controller]")]
[ApiController]
public class CategoriesController : ControllerBase
{
    private readonly AppDbContext _context;

    public CategoriesController(AppDbContext context)
    {
        _context = context;
    }

    // ==========================================
    // 1. GET ALL CATEGORIES
    // GET: api/categories
    // ==========================================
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

    // ==========================================
    // 2. GET CATEGORY BY ID
    // GET: api/categories/{id}
    // ==========================================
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
                message = "Category not found."
            });
        }

        return Ok(category);
    }

    // ==========================================
    // 3. CREATE CATEGORY - ADMIN
    // POST: api/categories
    // ==========================================
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateCategory(
        [FromBody] Category category)
    {
        if (category == null ||
            string.IsNullOrWhiteSpace(category.category_name))
        {
            return BadRequest(new
            {
                message = "Category name is required."
            });
        }

        string categoryName = category.category_name.Trim();
        string normalizedName = categoryName.ToLower();

        // Prevent duplicate category names.
        bool categoryExists = await _context.categories
            .AnyAsync(c =>
                c.category_name.Trim().ToLower() == normalizedName);

        if (categoryExists)
        {
            return Conflict(new
            {
                message = "Category name already exists."
            });
        }

        category.category_id = 0;
        category.category_name = categoryName;

        _context.categories.Add(category);

        await _context.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetCategory),
            new { id = category.category_id },
            category
        );
    }

    // ==========================================
    // 4. UPDATE CATEGORY - ADMIN
    // PUT: api/categories/{id}
    // ==========================================
    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateCategory(
        int id,
        [FromBody] Category updatedCategory)
    {
        if (updatedCategory == null ||
            string.IsNullOrWhiteSpace(
                updatedCategory.category_name))
        {
            return BadRequest(new
            {
                message = "Category name is required."
            });
        }

        var category = await _context.categories
            .FindAsync(id);

        if (category == null)
        {
            return NotFound(new
            {
                message = "Category not found."
            });
        }

        string categoryName =
            updatedCategory.category_name.Trim();

        string normalizedName = categoryName.ToLower();

        // Exclude the current category from duplicate checking.
        bool categoryExists = await _context.categories
            .AnyAsync(c =>
                c.category_id != id &&
                c.category_name.Trim().ToLower() == normalizedName);

        if (categoryExists)
        {
            return Conflict(new
            {
                message = "Category name already exists."
            });
        }

        category.category_name = categoryName;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Category updated successfully.",
            category
        });
    }

    // ==========================================
    // 5. DELETE CATEGORY - ADMIN
    // DELETE: api/categories/{id}
    // ==========================================
    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var category = await _context.categories
            .FindAsync(id);

        if (category == null)
        {
            return NotFound(new
            {
                message = "Category not found."
            });
        }

        // Prevent deletion of categories containing products.
        bool hasProducts = await _context.products
            .AnyAsync(p => p.category_id == id);

        if (hasProducts)
        {
            return BadRequest(new
            {
                message = "Cannot delete a category that contains products."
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
                message = "The category cannot be deleted because it is currently in use."
            });
        }

        return Ok(new
        {
            message = "Category deleted successfully.",
            category_id = id
        });
    }
}
