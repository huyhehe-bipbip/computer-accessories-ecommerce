
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

[Route("api/[controller]")]
[ApiController]
public class ProductsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IWebHostEnvironment _environment;

    public ProductsController(
        AppDbContext context,
        IWebHostEnvironment environment)
    {
        _context = context;
        _environment = environment;
    }

    // ==========================================
    // 1. GET PRODUCTS
    // Search, filter, sort and availability
    // GET: api/products
    // ==========================================
    [HttpGet]
    public async Task<IActionResult> GetProducts(
        [FromQuery] string? search = null,
        [FromQuery] int? categoryId = null,
        [FromQuery] decimal? minPrice = null,
        [FromQuery] decimal? maxPrice = null,
        [FromQuery] string? sort = null,
        [FromQuery] bool? inStock = null)
    {
        bool isMember = User.IsInRole("Member");
        bool isAdmin = User.IsInRole("Admin");

        // Validate price filters.
        if (minPrice < 0 || maxPrice < 0)
        {
            return BadRequest(new
            {
                message = "Price filters cannot be negative."
            });
        }

        if (minPrice.HasValue &&
            maxPrice.HasValue &&
            minPrice.Value > maxPrice.Value)
        {
            return BadRequest(new
            {
                message = "Minimum price cannot exceed maximum price."
            });
        }

        if (categoryId.HasValue && categoryId.Value <= 0)
        {
            return BadRequest(new
            {
                message = "Invalid category ID."
            });
        }

        IQueryable<Product> query = _context.products
            .AsNoTracking();

        // Hide inactive products from customers.
        if (!isAdmin)
        {
            query = query.Where(p => p.is_active);
        }

        // Search by product name or description.
        if (!string.IsNullOrWhiteSpace(search))
        {
            string keyword = search.Trim();

            query = query.Where(p =>
                p.product_name.Contains(keyword) ||
                (p.description != null &&
                 p.description.Contains(keyword)));
        }

        // Filter by category.
        if (categoryId.HasValue)
        {
            query = query.Where(p =>
                p.category_id == categoryId.Value);
        }

        // Filter by minimum price.
        if (minPrice.HasValue)
        {
            query = query.Where(p =>
                (isMember
                    ? p.member_price
                    : p.guest_price) >= minPrice.Value);
        }

        // Filter by maximum price.
        if (maxPrice.HasValue)
        {
            query = query.Where(p =>
                (isMember
                    ? p.member_price
                    : p.guest_price) <= maxPrice.Value);
        }

        // Filter by stock availability.
        if (inStock.HasValue)
        {
            if (inStock.Value)
            {
                query = query.Where(p =>
                    p.is_active && p.stock_quantity > 0);
            }
            else
            {
                query = query.Where(p =>
                    p.is_active && p.stock_quantity <= 0);
            }
        }

        // Sort products.
        string sortOption = sort?
            .Trim()
            .ToLowerInvariant() ?? "default";

        switch (sortOption)
        {
            case "price_asc":
                query = query
                    .OrderBy(p => isMember
                        ? p.member_price
                        : p.guest_price)
                    .ThenBy(p => p.product_id);
                break;

            case "price_desc":
                query = query
                    .OrderByDescending(p => isMember
                        ? p.member_price
                        : p.guest_price)
                    .ThenBy(p => p.product_id);
                break;

            case "name_asc":
                query = query
                    .OrderBy(p => p.product_name)
                    .ThenBy(p => p.product_id);
                break;

            case "name_desc":
                query = query
                    .OrderByDescending(p => p.product_name)
                    .ThenBy(p => p.product_id);
                break;

            case "default":
                query = query.OrderBy(p => p.product_id);
                break;

            default:
                return BadRequest(new
                {
                    message = "Invalid sorting option."
                });
        }

        var products = await query
            .Select(p => new
            {
                product_id = p.product_id,
                product_name = p.product_name,
                description = p.description,
                image_url = p.image_url,

                guest_price = p.guest_price,
                member_price = p.member_price,

                display_price = isMember
                    ? p.member_price
                    : p.guest_price,

                stock_quantity = p.stock_quantity,
                category_id = p.category_id,
                is_active = p.is_active,

                product_status = !p.is_active
                    ? "Inactive"
                    : p.stock_quantity <= 0
                        ? "Out of Stock"
                        : "Active",

                is_available =
                    p.is_active && p.stock_quantity > 0
            })
            .ToListAsync();

        return Ok(products);
    }

    // ==========================================
    // 2. GET PRODUCT DETAILS
    // GET: api/products/{id}
    // ==========================================
    [HttpGet("{id}")]
    public async Task<IActionResult> GetProductById(int id)
    {
        bool isMember = User.IsInRole("Member");
        bool isAdmin = User.IsInRole("Admin");

        var product = await _context.products
            .AsNoTracking()
            .Where(p =>
                p.product_id == id &&
                (isAdmin || p.is_active))
            .Select(p => new
            {
                product_id = p.product_id,
                product_name = p.product_name,
                description = p.description,
                image_url = p.image_url,

                guest_price = p.guest_price,
                member_price = p.member_price,

                display_price = isMember
                    ? p.member_price
                    : p.guest_price,

                stock_quantity = p.stock_quantity,
                category_id = p.category_id,
                is_active = p.is_active,

                product_status = !p.is_active
                    ? "Inactive"
                    : p.stock_quantity <= 0
                        ? "Out of Stock"
                        : "Active",

                is_available =
                    p.is_active && p.stock_quantity > 0
            })
            .FirstOrDefaultAsync();

        if (product == null)
        {
            return NotFound(new
            {
                message = "Product not found."
            });
        }

        return Ok(product);
    }

    // ==========================================
    // 3. CREATE PRODUCT - ADMIN
    // POST: api/products
    // ==========================================
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateProduct(
        [FromBody] Product product)
    {
        if (product == null ||
            string.IsNullOrWhiteSpace(product.product_name))
        {
            return BadRequest(new
            {
                message = "Product name is required."
            });
        }

        if (product.guest_price < 0 ||
            product.member_price < 0 ||
            product.stock_quantity < 0)
        {
            return BadRequest(new
            {
                message = "Prices and stock quantity cannot be negative."
            });
        }

        if (product.member_price > product.guest_price)
        {
            return BadRequest(new
            {
                message = "Member price cannot exceed guest price."
            });
        }

        bool categoryExists = await _context.categories
            .AnyAsync(c =>
                c.category_id == product.category_id);

        if (!categoryExists)
        {
            return BadRequest(new
            {
                message = "Category does not exist."
            });
        }

        product.product_id = 0;
        product.product_name = product.product_name.Trim();

        _context.products.Add(product);

        await _context.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetProductById),
            new { id = product.product_id },
            new
            {
                message = "Product created successfully.",
                product_id = product.product_id
            });
    }

    // ==========================================
    // 4. UPDATE PRODUCT - ADMIN
    // PUT: api/products/{id}
    // ==========================================
    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateProduct(
        int id,
        [FromBody] Product request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.product_name))
        {
            return BadRequest(new
            {
                message = "Product name is required."
            });
        }

        if (request.guest_price < 0 ||
            request.member_price < 0 ||
            request.stock_quantity < 0)
        {
            return BadRequest(new
            {
                message = "Prices and stock quantity cannot be negative."
            });
        }

        if (request.member_price > request.guest_price)
        {
            return BadRequest(new
            {
                message = "Member price cannot exceed guest price."
            });
        }

        var product = await _context.products
            .FirstOrDefaultAsync(p => p.product_id == id);

        if (product == null)
        {
            return NotFound(new
            {
                message = "Product not found."
            });
        }

        bool categoryExists = await _context.categories
            .AnyAsync(c =>
                c.category_id == request.category_id);

        if (!categoryExists)
        {
            return BadRequest(new
            {
                message = "Category does not exist."
            });
        }

        product.product_name = request.product_name.Trim();
        product.description = request.description;

        // Preserve the current image if no new URL is provided.
        if (!string.IsNullOrWhiteSpace(request.image_url))
        {
            product.image_url = request.image_url;
        }

        product.guest_price = request.guest_price;
        product.member_price = request.member_price;
        product.stock_quantity = request.stock_quantity;
        product.category_id = request.category_id;

        // Product status is managed by the dedicated endpoint.

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Product updated successfully.",
            product_id = product.product_id
        });
    }

    // ==========================================
    // 5. UPDATE PRODUCT STATUS - ADMIN
    // PATCH: api/products/{id}/status
    // ==========================================
    [HttpPatch("{id}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateProductStatus(
        int id,
        [FromBody] ProductStatusRequest request)
    {
        var product = await _context.products
            .FirstOrDefaultAsync(p => p.product_id == id);

        if (product == null)
        {
            return NotFound(new
            {
                message = "Product not found."
            });
        }

        if (request == null || !request.is_active.HasValue)
        {
            return BadRequest(new
            {
                message = "Product status is required."
            });
        }

        product.is_active = request.is_active.Value;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Product status updated successfully.",
            product_id = product.product_id,
            is_active = product.is_active,

            product_status = !product.is_active
                ? "Inactive"
                : product.stock_quantity <= 0
                    ? "Out of Stock"
                    : "Active"
        });
    }

    // ==========================================
    // 6. UPLOAD PRODUCT IMAGE - ADMIN
    // POST: api/products/{id}/image
    // Form field: image
    // ==========================================
    [HttpPost("{id}/image")]
    [Authorize(Roles = "Admin")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadProductImage(
        int id,
        IFormFile image)
    {
        var product = await _context.products
            .FirstOrDefaultAsync(p => p.product_id == id);

        if (product == null)
        {
            return NotFound(new
            {
                message = "Product not found."
            });
        }

        if (image == null || image.Length == 0)
        {
            return BadRequest(new
            {
                message = "Please select an image."
            });
        }

        // Maximum image size: 5 MB.
        if (image.Length > 5 * 1024 * 1024)
        {
            return BadRequest(new
            {
                message = "Image size cannot exceed 5 MB."
            });
        }

        var allowedExtensions = new[]
        {
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        };

        string extension = Path
            .GetExtension(image.FileName)
            .ToLowerInvariant();

        if (!allowedExtensions.Contains(extension))
        {
            return BadRequest(new
            {
                message = "Only JPG, JPEG, PNG and WEBP images are allowed."
            });
        }

        // Validate the file signature.
        if (!await HasValidImageSignature(image, extension))
        {
            return BadRequest(new
            {
                message = "Invalid image file."
            });
        }

        string imageFolder = Path.Combine(
            _environment.WebRootPath ??
            Path.Combine(
                _environment.ContentRootPath,
                "wwwroot"),
            "images"
        );

        Directory.CreateDirectory(imageFolder);

        string fileName = $"{Guid.NewGuid()}{extension}";
        string filePath = Path.Combine(imageFolder, fileName);

        try
        {
            using (var stream = new FileStream(
                filePath,
                FileMode.CreateNew))
            {
                await image.CopyToAsync(stream);
            }

            product.image_url = $"/images/{fileName}";

            await _context.SaveChangesAsync();
        }
        catch
        {
            // Remove the new file if the operation fails.
            if (System.IO.File.Exists(filePath))
            {
                System.IO.File.Delete(filePath);
            }

            throw;
        }

        // Keep previous images to avoid deleting shared files.

        return Ok(new
        {
            message = "Product image uploaded successfully.",
            product_id = product.product_id,
            image_url = product.image_url
        });
    }

    // ==========================================
    // 7. DELETE PRODUCT - ADMIN
    // DELETE: api/products/{id}
    // ==========================================
    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteProduct(int id)
    {
        var product = await _context.products
            .FirstOrDefaultAsync(p => p.product_id == id);

        if (product == null)
        {
            return NotFound(new
            {
                message = "Product not found."
            });
        }

        // Protect existing order history.
        bool hasOrders = await _context.order_items
            .AnyAsync(item => item.product_id == id);

        if (hasOrders)
        {
            return BadRequest(new
            {
                message = "This product belongs to an existing order. Deactivate it instead."
            });
        }

        _context.products.Remove(product);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return BadRequest(new
            {
                message = "The product cannot be deleted because it is currently in use."
            });
        }

        return Ok(new
        {
            message = "Product deleted successfully.",
            product_id = id
        });
    }

    // ==========================================
    // 8. IMAGE SIGNATURE VALIDATION
    // ==========================================
    private static async Task<bool> HasValidImageSignature(
        IFormFile image,
        string extension)
    {
        byte[] header = new byte[12];

        using var stream = image.OpenReadStream();

        int bytesRead = 0;

        while (bytesRead < header.Length)
        {
            int count = await stream.ReadAsync(
                header.AsMemory(
                    bytesRead,
                    header.Length - bytesRead));

            if (count == 0)
                break;

            bytesRead += count;
        }

        if (extension == ".jpg" ||
            extension == ".jpeg")
        {
            return bytesRead >= 3 &&
                   header[0] == 0xFF &&
                   header[1] == 0xD8 &&
                   header[2] == 0xFF;
        }

        if (extension == ".png")
        {
            byte[] pngSignature =
            {
                0x89, 0x50, 0x4E, 0x47,
                0x0D, 0x0A, 0x1A, 0x0A
            };

            return bytesRead >= 8 &&
                   header.Take(8).SequenceEqual(pngSignature);
        }

        if (extension == ".webp")
        {
            return bytesRead >= 12 &&
                   header[0] == 0x52 &&
                   header[1] == 0x49 &&
                   header[2] == 0x46 &&
                   header[3] == 0x46 &&
                   header[8] == 0x57 &&
                   header[9] == 0x45 &&
                   header[10] == 0x42 &&
                   header[11] == 0x50;
        }

        return false;
    }
}

// ==========================================
// PRODUCT STATUS REQUEST DTO
// ==========================================
public class ProductStatusRequest
{
    public bool? is_active { get; set; }
}
