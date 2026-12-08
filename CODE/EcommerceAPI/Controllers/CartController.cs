using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using System.Security.Cryptography;

[Route("api/[controller]")]
[ApiController]
public class CartController : ControllerBase
{
    private readonly AppDbContext _context;

    public CartController(AppDbContext context)
    {
        _context = context;
    }

    // ==========================================
    // REQUEST MODELS
    // ==========================================

    public class AddCartRequest
    {
        [Range(1, int.MaxValue)]
        public int product_id { get; set; }

        [Range(1, int.MaxValue)]
        public int quantity { get; set; }
    }

    public class UpdateCartRequest
    {
        [Range(1, int.MaxValue)]
        public int quantity { get; set; }
    }

    // ==========================================
    // CART OWNERSHIP
    // ==========================================

    private record CartOwner(
        int? UserId,
        string? SessionId
    );

    private static bool IsValidSession(string? session)
    {
        return session != null
            && session.Length == 64
            && session.All(Uri.IsHexDigit);
    }

    private async Task<CartOwner?> GetCartOwnerAsync()
    {
        // Authenticated Member
        if (User.Identity?.IsAuthenticated == true)
        {
            if (!User.IsInRole("Member"))
                return null;

            var claim = User.FindFirstValue(
                ClaimTypes.NameIdentifier
            );

            if (!int.TryParse(claim, out int userId))
                return null;

            bool exists = await _context.users.AnyAsync(
                u => u.user_id == userId
                && u.role == "Member"
            );

            if (!exists)
                return null;

            return new CartOwner(userId, null);
        }

        // Do not treat an invalid JWT as a Guest
        if (Request.Headers.ContainsKey("Authorization"))
            return null;

        // Guest session
        string session = Request.Headers[
            "X-Cart-Session"
        ].ToString();

        if (!IsValidSession(session))
            return null;

        return new CartOwner(
            null,
            session.ToLowerInvariant()
        );
    }

    private IQueryable<CartItem> GetOwnedCart(
        CartOwner owner)
    {
        if (owner.UserId.HasValue)
        {
            return _context.cart_items.Where(
                c => c.user_id == owner.UserId
                && c.session_id == null
            );
        }

        return _context.cart_items.Where(
            c => c.session_id == owner.SessionId
            && c.user_id == null
        );
    }

    // ==========================================
    // CREATE GUEST SESSION
    // POST: api/cart/session
    // ==========================================

    [HttpPost("session")]
    [AllowAnonymous]
    public IActionResult CreateGuestSession()
    {
        string sessionId = Convert.ToHexString(
            RandomNumberGenerator.GetBytes(32)
        ).ToLowerInvariant();

        return Ok(new
        {
            session_id = sessionId
        });
    }

    // ==========================================
    // B2. VIEW SHOPPING CART
    // GET: api/cart
    // ==========================================

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetCart()
    {
        var owner = await GetCartOwnerAsync();

        if (owner == null)
            return Unauthorized(new
            {
                message = "Invalid cart session or account."
            });

        bool isMember = owner.UserId.HasValue;

        var items = await (
            from cart in GetOwnedCart(owner)
            join product in _context.products
            on cart.product_id equals product.product_id
            orderby cart.cart_id
            select new
            {
                cart_id = cart.cart_id,
                product_id = product.product_id,
                product_name = product.product_name,
                image_url = product.image_url,

                quantity = cart.quantity,

                unit_price = isMember
                    ? product.member_price
                    : product.guest_price,

                subtotal = cart.quantity * (
                    isMember
                    ? product.member_price
                    : product.guest_price
                ),

                stock_quantity = product.stock_quantity,
                is_active = product.is_active,

                is_available = product.is_active
                    && product.stock_quantity >= cart.quantity
            }
        ).ToListAsync();

        return Ok(new
        {
            customer_type = isMember ? "Member" : "Guest",
            items = items,

            total_items = items.Sum(i => (long)i.quantity),

            subtotal = items.Sum(i => i.subtotal),

            can_checkout = items.Count > 0
                && items.All(i => i.is_available)
        });
    }

    // ==========================================
    // B1. ADD PRODUCT TO CART
    // POST: api/cart/items
    // ==========================================

    [HttpPost("items")]
    [AllowAnonymous]
    public async Task<IActionResult> AddToCart(
        AddCartRequest request)
    {
        var owner = await GetCartOwnerAsync();

        if (owner == null)
            return Unauthorized(new
            {
                message = "Invalid cart session or account."
            });

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable
            );

        try
        {
            var product = await _context.products
                .FindAsync(request.product_id);

            if (product == null)
                return NotFound(new
                {
                    message = "Product not found."
                });

            if (!product.is_active)
                return BadRequest(new
                {
                    message = "Product is inactive."
                });

            var existingItem = await GetOwnedCart(owner)
                .FirstOrDefaultAsync(
                    c => c.product_id == request.product_id
                );

            long newQuantity =
                (long)(existingItem?.quantity ?? 0)
                + request.quantity;

            if (newQuantity > product.stock_quantity)
                return BadRequest(new
                {
                    message = "Insufficient stock.",
                    available_stock = product.stock_quantity
                });

            if (existingItem != null)
            {
                existingItem.quantity = (int)newQuantity;
            }
            else
            {
                existingItem = new CartItem
                {
                    session_id = owner.SessionId,
                    user_id = owner.UserId,
                    product_id = request.product_id,
                    quantity = request.quantity
                };

                _context.cart_items.Add(existingItem);
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new
            {
                message = "Product added to cart successfully.",
                cart_id = existingItem.cart_id,
                product_id = existingItem.product_id,
                quantity = existingItem.quantity
            });
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();

            return Conflict(new
            {
                message = "Unable to update cart. Please retry."
            });
        }
    }

    // ==========================================
    // B3. UPDATE PRODUCT QUANTITY
    // PUT: api/cart/items/{id}
    // ==========================================

    [HttpPut("items/{id:int}")]
    [AllowAnonymous]
    public async Task<IActionResult> UpdateQuantity(
        int id,
        UpdateCartRequest request)
    {
        var owner = await GetCartOwnerAsync();

        if (owner == null)
            return Unauthorized(new
            {
                message = "Invalid cart session or account."
            });

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable
            );

        try
        {
            var item = await GetOwnedCart(owner)
                .FirstOrDefaultAsync(c => c.cart_id == id);

            if (item == null)
                return NotFound(new
                {
                    message = "Cart item not found."
                });

            var product = await _context.products
                .FindAsync(item.product_id);

            if (product == null || !product.is_active)
                return BadRequest(new
                {
                    message = "Product is unavailable."
                });

            if (request.quantity > product.stock_quantity)
                return BadRequest(new
                {
                    message = "Insufficient stock.",
                    available_stock = product.stock_quantity
                });

            item.quantity = request.quantity;

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new
            {
                message = "Cart quantity updated successfully.",
                cart_id = item.cart_id,
                quantity = item.quantity
            });
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();

            return Conflict(new
            {
                message = "Unable to update cart. Please retry."
            });
        }
    }

    // ==========================================
    // B4. REMOVE PRODUCT FROM CART
    // DELETE: api/cart/items/{id}
    // ==========================================

    [HttpDelete("items/{id:int}")]
    [AllowAnonymous]
    public async Task<IActionResult> RemoveFromCart(int id)
    {
        var owner = await GetCartOwnerAsync();

        if (owner == null)
            return Unauthorized(new
            {
                message = "Invalid cart session or account."
            });

        var item = await GetOwnedCart(owner)
            .FirstOrDefaultAsync(c => c.cart_id == id);

        if (item == null)
            return NotFound(new
            {
                message = "Cart item not found."
            });

        try
        {
            _context.cart_items.Remove(item);

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Product removed from cart successfully."
            });
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message = "Unable to remove item. Please retry."
            });
        }
    }

    // ==========================================
    // B7. MERGE GUEST CART INTO MEMBER CART
    // POST: api/cart/merge
    // ==========================================

    [HttpPost("merge")]
    [Authorize(Roles = "Member")]
    public async Task<IActionResult> MergeCart()
    {
        var owner = await GetCartOwnerAsync();

        if (owner == null || !owner.UserId.HasValue)
            return Unauthorized();

        string guestSession = Request.Headers[
            "X-Cart-Session"
        ].ToString();

        if (!IsValidSession(guestSession))
            return BadRequest(new
            {
                message = "Invalid Guest cart session."
            });

        guestSession = guestSession.ToLowerInvariant();

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable
            );

        try
        {
            var guestItems = await _context.cart_items
                .Where(c =>
                    c.session_id == guestSession
                    && c.user_id == null
                )
                .ToListAsync();

            if (guestItems.Count == 0)
                return Ok(new
                {
                    message = "Guest cart is empty.",
                    merged_items = 0
                });

            var memberItems = await GetOwnedCart(owner)
                .ToListAsync();

            var conflicts = new List<object>();

            // Validate the entire merge first
            foreach (var guestItem in guestItems)
            {
                var product = await _context.products
                    .FindAsync(guestItem.product_id);

                var memberItem = memberItems.FirstOrDefault(
                    c => c.product_id == guestItem.product_id
                );

                long combinedQuantity =
                    (long)guestItem.quantity
                    + (memberItem?.quantity ?? 0);

                if (product == null
                    || !product.is_active
                    || combinedQuantity > product.stock_quantity)
                {
                    conflicts.Add(new
                    {
                        product_id = guestItem.product_id,
                        requested_quantity = combinedQuantity,
                        available_stock = product?.stock_quantity ?? 0,
                        is_active = product?.is_active ?? false
                    });
                }
            }

            // Do not lose items when stock is insufficient
            if (conflicts.Count > 0)
                return Conflict(new
                {
                    message = "Cart merge failed. Please review unavailable products or quantities.",
                    conflicts = conflicts
                });

            // Merge only after all products pass validation
            foreach (var guestItem in guestItems)
            {
                var memberItem = memberItems.FirstOrDefault(
                    c => c.product_id == guestItem.product_id
                );

                if (memberItem != null)
                {
                    memberItem.quantity += guestItem.quantity;

                    _context.cart_items.Remove(guestItem);
                }
                else
                {
                    guestItem.user_id = owner.UserId;
                    guestItem.session_id = null;
                }
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new
            {
                message = "Guest cart merged successfully.",
                merged_items = guestItems.Count
            });
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();

            return Conflict(new
            {
                message = "Unable to merge carts. Please retry."
            });
        }
    }
}