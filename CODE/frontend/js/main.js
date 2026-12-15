const API_BASE = "http://localhost:5262/api";
const BACKEND_ORIGIN = "http://localhost:5262";

const STANDARD_CATEGORIES_FALLBACK = [
    {
        category_id: 1,
        category_name: "Keyboards",
        description: "Custom mechanical, optical, and wireless gaming keyboards",
        image_url: "/images/categories/keyboards.png"
    },
    {
        category_id: 2,
        category_name: "Gaming Mice",
        description: "Ultra-lightweight wireless and wired esports gaming mice",
        image_url: "/images/categories/gaming-mice.png"
    },
    {
        category_id: 3,
        category_name: "Headsets",
        description: "Low-latency wireless headsets and studio gaming audio gear",
        image_url: "/images/categories/headsets.png"
    },
    {
        category_id: 4,
        category_name: "Monitors",
        description: "High-refresh-rate OLED and IPS esports gaming monitors",
        image_url: "/images/categories/monitors.png"
    },
    {
        category_id: 5,
        category_name: "Controllers",
        description: "Pro wireless gamepads for PC, PlayStation, and Xbox",
        image_url: "/images/categories/controllers.png"
    },
    {
        category_id: 6,
        category_name: "Accessories",
        description: "Esports mousepads, Stream Decks, coiled cables, and GPU brackets",
        image_url: "/images/categories/accessories.png"
    }
];

const CATEGORY_ORDER = [
    "keyboards",
    "gaming mice",
    "headsets",
    "monitors",
    "controllers",
    "accessories"
];

let allProductsCache = [];

function escapeHTML(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[ch]);
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString("en-US") + " VND";
}

function resolveImageUrl(imageUrl, fallbackLabel = "TECHGEAR") {
    if (!imageUrl) {
        return createInlineSvgPlaceholder(fallbackLabel);
    }
    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("data:")) {
        return imageUrl;
    }
    return BACKEND_ORIGIN + (imageUrl.startsWith("/") ? "" : "/") + imageUrl;
}

function createInlineSvgPlaceholder(label) {
    const safeText = encodeURIComponent(String(label || "TECHGEAR").slice(0, 22));
    return `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400' viewBox='0 0 600 400'><rect width='600' height='400' fill='%230f172a'/><rect width='600' height='8' fill='%23dc2626'/><text x='50%25' y='52%25' dominant-baseline='middle' text-anchor='middle' fill='%23ffffff' font-family='Arial,sans-serif' font-size='26' font-weight='bold'>${safeText}</text></svg>`;
}

function showToast(message) {
    const toast = document.getElementById("toastMsg");
    if (!toast) return;
    toast.textContent = message;
    toast.style.display = "block";
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 2600);
}

function getCart() {
    try {
        const raw = localStorage.getItem("cart") || localStorage.getItem("techgear_cart");
        const parsed = JSON.parse(raw || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function updateCartBadge() {
    const cart = getCart();
    const totalQty = cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0);
    const badge = document.getElementById("navCartCount");
    if (badge) badge.textContent = totalQty;
}

function updateAuthNavbar() {
    const token = localStorage.getItem("token") || localStorage.getItem("jwtToken");
    const authArea = document.getElementById("authNavArea");
    if (!authArea) return;

    if (token) {
        const userName = localStorage.getItem("full_name") || localStorage.getItem("userName") || "Member";
        authArea.innerHTML = `
            <span style="font-size:13px;color:#e2e8f0;margin-right:8px;">Hi, <strong>${escapeHTML(userName)}</strong></span>
            <button type="button" class="btn btn-outline-light" onclick="logoutUser()">Logout</button>
        `;
    }
}

function logoutUser() {
    localStorage.removeItem("token");
    localStorage.removeItem("jwtToken");
    localStorage.removeItem("role");
    localStorage.removeItem("full_name");
    window.location.reload();
}

function handleHeroSearch(event) {
    event.preventDefault();
    const keyword = document.getElementById("heroSearchInput")?.value.trim() || "";
    if (!keyword) {
        window.location.href = "products.html";
        return;
    }
    window.location.href = `products.html?search=${encodeURIComponent(keyword)}`;
}

function addToCart(productId) {
    const product = allProductsCache.find(p => Number(p.product_id) === Number(productId));
    if (!product) {
        showToast("Product not found.");
        return;
    }
    if (Number(product.stock_quantity || 0) <= 0) {
        showToast("This product is currently out of stock.");
        return;
    }

    const isLoggedIn = Boolean(localStorage.getItem("token") || localStorage.getItem("jwtToken"));
    const unitPrice = isLoggedIn ? Number(product.member_price) : Number(product.guest_price);

    const cart = getCart();
    const existing = cart.find(item => Number(item.product_id) === Number(productId));

    if (existing) {
        if (existing.quantity + 1 > Number(product.stock_quantity)) {
            showToast(`Only ${product.stock_quantity} unit(s) available in stock.`);
            return;
        }
        existing.quantity += 1;
    } else {
        cart.push({
            product_id: Number(product.product_id),
            product_name: product.product_name,
            guest_price: Number(product.guest_price),
            member_price: Number(product.member_price),
            price: unitPrice,
            image_url: product.image_url || "",
            quantity: 1
        });
    }

    localStorage.setItem("cart", JSON.stringify(cart));
    localStorage.setItem("techgear_cart", JSON.stringify(cart));
    updateCartBadge();
    showToast(`Added "${product.product_name}" to cart!`);
}

function sortCategoriesStandard(list) {
    return [...list].sort((a, b) => {
        const nameA = String(a.category_name ?? a.name ?? "").trim().toLowerCase();
        const nameB = String(b.category_name ?? b.name ?? "").trim().toLowerCase();
        const idxA = CATEGORY_ORDER.indexOf(nameA);
        const idxB = CATEGORY_ORDER.indexOf(nameB);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return Number(a.category_id ?? a.id) - Number(b.category_id ?? b.id);
    });
}

async function loadHomeData() {
    let categories = [];
    let products = [];

    try {
        const [catRes, prodRes] = await Promise.all([
            fetch(`${API_BASE}/categories`),
            fetch(`${API_BASE}/products`)
        ]);

        if (catRes.ok) {
            const catJson = await catRes.json();
            if (Array.isArray(catJson) && catJson.length > 0) {
                categories = catJson;
            }
        }

        if (prodRes.ok) {
            const prodJson = await prodRes.json();
            if (Array.isArray(prodJson)) {
                products = prodJson.filter(p =>
                    p.is_active !== false &&
                    String(p.status || "Active").toLowerCase() !== "inactive"
                );
            }
        }
    } catch (err) {
        console.warn("API connection warning, using fallback categories:", err);
    }

    if (!categories.length) {
        categories = STANDARD_CATEGORIES_FALLBACK;
    }

    allProductsCache = products;
    renderFeaturedCategories(sortCategoriesStandard(categories), products);
    renderFeaturedProducts(products, categories);
}

function renderFeaturedCategories(categories, products) {
    const grid = document.getElementById("featuredCategories");
    if (!grid) return;

    grid.innerHTML = categories.map(cat => {
        const id = Number(cat.category_id ?? cat.id);
        const name = cat.category_name ?? cat.name ?? "Category";
        const fallback = STANDARD_CATEGORIES_FALLBACK.find(
            f => f.category_name.toLowerCase() === name.toLowerCase()
        );
        const desc = cat.description || fallback?.description || "Explore top gaming gear";
        const imgPath = cat.image_url || fallback?.image_url || "";
        const imgSrc = resolveImageUrl(imgPath, name);
        const fallbackSrc = createInlineSvgPlaceholder(name);

        const itemCount = products.filter(p => Number(p.category_id) === id).length;

        return `
            <a href="products.html?category=${encodeURIComponent(id)}" class="category-card">
                <div class="category-thumb">
                    <img
                        src="${escapeHTML(imgSrc)}"
                        alt="${escapeHTML(name)}"
                        onerror="this.onerror=null;this.src='${fallbackSrc}'"
                    >
                </div>
                <div class="category-body">
                    <div>
                        <h3>${escapeHTML(name)}</h3>
                        <p>${escapeHTML(desc)}</p>
                    </div>
                    <div class="category-meta">
                        <span>${itemCount} products</span>
                        <span>Shop →</span>
                    </div>
                </div>
            </a>
        `;
    }).join("");
}

function renderFeaturedProducts(products, categories) {
    const grid = document.getElementById("featuredProducts");
    if (!grid) return;

    if (!products.length) {
        grid.innerHTML = `<p style="color:#64748b;">No products available. Start the backend API at <code>localhost:5262</code> and run <code>03_products.sql</code>.</p>`;
        return;
    }

    const featured = [...products]
        .sort((a, b) => Number(b.product_id) - Number(a.product_id))
        .slice(0, 8);

    grid.innerHTML = featured.map(product => {
        const id = Number(product.product_id);
        const cat = categories.find(c => Number(c.category_id ?? c.id) === Number(product.category_id));
        const catName = cat ? (cat.category_name ?? cat.name) : "Gear";
        const imgSrc = resolveImageUrl(product.image_url, product.product_name);
        const fallbackSrc = createInlineSvgPlaceholder(product.product_name);
        const inStock = Number(product.stock_quantity || 0) > 0;

        return `
            <article class="product-card">
                <a href="product-detail.html?id=${id}" class="product-img-box">
                    <span class="product-cat-badge">${escapeHTML(catName)}</span>
                    <img
                        src="${escapeHTML(imgSrc)}"
                        alt="${escapeHTML(product.product_name)}"
                        onerror="this.onerror=null;this.src='${fallbackSrc}'"
                    >
                </a>
                <div class="product-info">
                    <a href="product-detail.html?id=${id}" class="product-title">
                        ${escapeHTML(product.product_name)}
                    </a>
                    <div class="price-box">
                        <div class="member-price">
                            ${formatPrice(product.member_price)}
                            <span class="member-label">Member</span>
                        </div>
                        <div class="guest-price">
                            Guest: ${formatPrice(product.guest_price)}
                        </div>
                    </div>
                    <div class="product-actions">
                        <a href="product-detail.html?id=${id}" class="btn btn-dark">Details</a>
                        <button
                            type="button"
                            class="btn btn-primary"
                            ${inStock ? "" : "disabled"}
                            onclick="addToCart(${id})"
                        >
                            ${inStock ? "Add to Cart" : "Out of Stock"}
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join("");
}

document.addEventListener("DOMContentLoaded", () => {
    updateCartBadge();
    updateAuthNavbar();
    loadHomeData();
});