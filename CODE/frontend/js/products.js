const API_BASE = "http://localhost:5262/api";
const BACKEND_ORIGIN = "http://localhost:5262";
const ITEMS_PER_PAGE = 9;

const CATEGORY_ORDER = [
    "keyboards",
    "gaming mice",
    "headsets",
    "monitors",
    "controllers",
    "accessories"
];

let allCategories = [];
let allProducts = [];
let filteredProducts = [];
let currentPage = 1;
let searchTimer = null;

const $ = id => document.getElementById(id);

function escapeHTML(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[ch]);
}

function normalizeText(str) {
    return String(str ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString("en-US") + " VND";
}

function createInlineSvgPlaceholder(label) {
    const safeText = encodeURIComponent(String(label || "TECHGEAR").slice(0, 22));
    return `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='640' height='480' viewBox='0 0 640 480'><rect width='640' height='480' fill='%230f172a'/><rect width='640' height='8' fill='%23dc2626'/><text x='50%25' y='52%25' dominant-baseline='middle' text-anchor='middle' fill='%23ffffff' font-family='Arial,sans-serif' font-size='26' font-weight='bold'>${safeText}</text></svg>`;
}

function resolveImageUrl(imageUrl, fallbackLabel) {
    if (!imageUrl) return createInlineSvgPlaceholder(fallbackLabel);
    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("data:")) {
        return imageUrl;
    }
    return BACKEND_ORIGIN + (imageUrl.startsWith("/") ? "" : "/") + imageUrl;
}

function showToast(message) {
    const toast = $("toastMsg");
    if (!toast) return;
    toast.textContent = message;
    toast.style.display = "block";
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 2600);
}

function isMemberView() {
    return Boolean(window.Auth && Auth.isLoggedIn() && !Auth.isAdmin());
}

async function updateCartBadge() {
    const badge = $("navCartCount");
    const api = window.TechGearAPI;
    if (!badge) return;
    const hasCart = localStorage.getItem("techgear_token") || localStorage.getItem("techgear_cart_session");
    if (!api || !hasCart) {
        badge.textContent = 0;
        return;
    }
    try {
        const cart = await api.getCart();
        badge.textContent = Number(cart.total_items) || 0;
    } catch (_) {
        /* keep the previous value when the API is unreachable */
    }
}

function updateAuthNavbar() {
    const authArea = $("authNavArea");
    const adminLink = $("adminNavLink");
    const auth = window.Auth;
    const loggedIn = Boolean(auth && auth.isLoggedIn());

    if (adminLink) adminLink.hidden = !(auth && loggedIn && auth.isAdmin());
    if (!authArea) return;

    if (loggedIn) {
        const user = auth.getUser() || {};
        authArea.innerHTML = `
            <a href="account.html" class="nav-user">Hi, <strong>${escapeHTML(user.full_name || "My Account")}</strong></a>
            <button type="button" class="btn btn-outline-light" onclick="logoutUser()">Logout</button>
        `;
    } else {
        authArea.innerHTML = `<a href="account.html" class="btn btn-outline-light">Login</a>`;
    }
}

function logoutUser() {
    if (window.Auth) {
        Auth.logout();
    } else {
        localStorage.removeItem("techgear_token");
        localStorage.removeItem("techgear_user");
        window.location.href = "account.html";
    }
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

function readUrlParamsToControls() {
    const params = new URLSearchParams(window.location.search);
    const catParam = params.get("category");
    const searchParam = params.get("search");
    const sortParam = params.get("sort");
    const pageParam = Number(params.get("page") || 1);

    if (searchParam && $("searchInput")) {
        $("searchInput").value = searchParam;
    }

    if (sortParam && $("sortSelect")) {
        const validSorts = ["newest", "price-asc", "price-desc", "name-asc"];
        if (validSorts.includes(sortParam)) {
            $("sortSelect").value = sortParam;
        }
    }

    if (catParam && $("categorySelect")) {
        const matched = allCategories.find(c =>
            String(c.category_id ?? c.id) === String(catParam) ||
            normalizeText(c.category_name ?? c.name) === normalizeText(catParam)
        );
        $("categorySelect").value = matched
            ? String(matched.category_id ?? matched.id)
            : "all";
    }

    currentPage = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
}

function syncUrlWithState() {
    const params = new URLSearchParams();
    const catVal = $("categorySelect").value;
    const searchVal = $("searchInput").value.trim();
    const sortVal = $("sortSelect").value;

    if (catVal && catVal !== "all") params.set("category", catVal);
    if (searchVal) params.set("search", searchVal);
    if (sortVal && sortVal !== "newest") params.set("sort", sortVal);
    if (currentPage > 1) params.set("page", String(currentPage));

    const queryString = params.toString();
    const newUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
    window.history.replaceState({}, "", newUrl);
}

function populateCategoryControls() {
    const select = $("categorySelect");
    const pills = $("categoryPills");
    const sorted = sortCategoriesStandard(allCategories);

    select.innerHTML = `<option value="all">All Categories (${allProducts.length})</option>`;
    sorted.forEach(cat => {
        const id = Number(cat.category_id ?? cat.id);
        const name = cat.category_name ?? cat.name;
        const count = allProducts.filter(p => Number(p.category_id) === id).length;

        const opt = document.createElement("option");
        opt.value = String(id);
        opt.textContent = `${name} (${count})`;
        select.appendChild(opt);
    });

    const activeCat = select.value || "all";
    const pillButtons = [
        `<button type="button" class="cat-pill ${activeCat === "all" ? "active" : ""}" onclick="selectCategoryFilter('all')">All (${allProducts.length})</button>`
    ];

    sorted.forEach(cat => {
        const id = String(cat.category_id ?? cat.id);
        const name = cat.category_name ?? cat.name;
        const count = allProducts.filter(p => String(p.category_id) === id).length;
        pillButtons.push(`
            <button type="button" class="cat-pill ${activeCat === id ? "active" : ""}" onclick="selectCategoryFilter('${id}')">
                ${escapeHTML(name)} (${count})
            </button>
        `);
    });

    pills.innerHTML = pillButtons.join("");
}

function selectCategoryFilter(categoryId) {
    $("categorySelect").value = String(categoryId);
    applyFilters(true);
}

function applyPricePreset(minVal, maxVal) {
    $("minPriceInput").value = minVal !== null ? minVal : "";
    $("maxPriceInput").value = maxVal !== null ? maxVal : "";
    applyFilters(true);
}

function resetAllFilters() {
    $("searchInput").value = "";
    $("categorySelect").value = "all";
    $("minPriceInput").value = "";
    $("maxPriceInput").value = "";
    $("inStockOnly").checked = false;
    $("sortSelect").value = "newest";
    applyFilters(true);
}

function updateHeaderBanner(selectedCategoryId) {
    const titleEl = $("catalogTitle");
    const subEl = $("catalogSubtitle");

    if (!selectedCategoryId || selectedCategoryId === "all") {
        titleEl.textContent = "All Gaming Gear & Accessories";
        subEl.textContent = `Browse all ${allProducts.length} products across ${allCategories.length} categories`;
        return;
    }

    const cat = allCategories.find(c => String(c.category_id ?? c.id) === String(selectedCategoryId));
    if (cat) {
        const name = cat.category_name ?? cat.name;
        titleEl.textContent = name;
        subEl.textContent = cat.description || `Showing gear in ${name}`;
    }
}

function applyFilters(resetPage = false) {
    if (resetPage) currentPage = 1;

    const keyword = normalizeText($("searchInput").value);
    const selectedCat = $("categorySelect").value;
    const priceTier = $("priceTierSelect").value;
    const minPriceRaw = $("minPriceInput").value.trim();
    const maxPriceRaw = $("maxPriceInput").value.trim();
    const minPrice = minPriceRaw !== "" ? Number(minPriceRaw) : null;
    const maxPrice = maxPriceRaw !== "" ? Number(maxPriceRaw) : null;
    const inStockOnly = $("inStockOnly").checked;
    const sortBy = $("sortSelect").value;

    const getEffectivePrice = p =>
        priceTier === "guest" ? Number(p.guest_price || 0) : Number(p.member_price || 0);

    filteredProducts = allProducts.filter(product => {
        if (selectedCat !== "all" && String(product.category_id) !== String(selectedCat)) {
            return false;
        }

        if (inStockOnly && Number(product.stock_quantity || 0) <= 0) {
            return false;
        }

        const price = getEffectivePrice(product);
        if (minPrice !== null && !Number.isNaN(minPrice) && price < minPrice) {
            return false;
        }
        if (maxPrice !== null && !Number.isNaN(maxPrice) && price > maxPrice) {
            return false;
        }

        if (keyword) {
            const cat = allCategories.find(c => Number(c.category_id ?? c.id) === Number(product.category_id));
            const searchable = normalizeText(
                `${product.product_name} ${product.description || ""} ${cat?.category_name || ""}`
            );
            if (!searchable.includes(keyword)) {
                return false;
            }
        }

        return true;
    });

    filteredProducts.sort((a, b) => {
        if (sortBy === "price-asc") {
            return getEffectivePrice(a) - getEffectivePrice(b);
        }
        if (sortBy === "price-desc") {
            return getEffectivePrice(b) - getEffectivePrice(a);
        }
        if (sortBy === "name-asc") {
            return String(a.product_name || "").localeCompare(String(b.product_name || ""));
        }
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA !== timeB) return timeB - timeA;
        return Number(b.product_id) - Number(a.product_id);
    });

    populateCategoryControls();
    $("categorySelect").value = selectedCat;
    updateHeaderBanner(selectedCat);
    syncUrlWithState();
    renderPaginatedProducts();
}

function renderPaginatedProducts() {
    const grid = $("productsGrid");
    const summary = $("resultsSummary");
    const pagination = $("paginationContainer");

    const totalItems = filteredProducts.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));

    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (totalItems === 0) {
        summary.innerHTML = `Showing <strong>0</strong> products`;
        grid.innerHTML = `
            <div class="empty-box">
                <h3 style="color:#0f172a;margin-bottom:6px;">No matching products found</h3>
                <p style="margin-bottom:14px;">Try adjusting your search keyword, category, or price range filter.</p>
                <button type="button" class="btn btn-primary" onclick="resetAllFilters()">Reset Filters</button>
            </div>
        `;
        pagination.innerHTML = "";
        return;
    }

    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIdx = Math.min(startIdx + ITEMS_PER_PAGE, totalItems);
    const pageItems = filteredProducts.slice(startIdx, endIdx);

    summary.innerHTML = `Showing <strong>${startIdx + 1}–${endIdx}</strong> of <strong>${totalItems}</strong> products`;

    grid.innerHTML = pageItems.map(product => {
        const id = Number(product.product_id);
        const cat = allCategories.find(c => Number(c.category_id ?? c.id) === Number(product.category_id));
        const catName = cat ? (cat.category_name ?? cat.name) : "Gear";
        const stock = Number(product.stock_quantity || 0);
        const inStock = stock > 0;
        const imgSrc = resolveImageUrl(product.image_url, product.product_name);
        const fallbackSrc = createInlineSvgPlaceholder(product.product_name);

        const stockTag = !inStock
            ? `<span class="stock-badge low">Out of stock</span>`
            : stock < 5
                ? `<span class="stock-badge low">Only ${stock} left</span>`
                : `<span class="stock-badge">In stock (${stock})</span>`;

        return `
            <article class="product-card">
                <a href="product-details.html?id=${id}" class="product-img-box">
                    <span class="product-cat-badge">${escapeHTML(catName)}</span>
                    ${stockTag}
                    <img
                        src="${escapeHTML(imgSrc)}"
                        alt="${escapeHTML(product.product_name)}"
                        onerror="this.onerror=null;this.src='${fallbackSrc}'"
                    >
                </a>
                <div class="product-info">
                    <a href="product-details.html?id=${id}" class="product-title">
                        ${escapeHTML(product.product_name)}
                    </a>
                    <p class="product-desc">${escapeHTML(product.description || "")}</p>
                    <div class="price-box">
                        ${priceBlockHTML(product)}
                    </div>
                    <div class="product-actions">
                        <a href="product-details.html?id=${id}" class="btn btn-dark">Details</a>
                        <button
                            type="button"
                            class="btn btn-primary"
                            ${inStock ? "" : "disabled"}
                            onclick="addToCart(${id})"
                        >
                            ${inStock ? "Add to Cart" : "Sold Out"}
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join("");

    renderPaginationControls(totalPages);
}

function priceBlockHTML(product) {
    if (isMemberView()) {
        return `
                        <div class="member-price">
                            ${formatPrice(product.member_price)}
                            <span class="member-label">Member</span>
                        </div>
                        <div class="guest-price">Guest: ${formatPrice(product.guest_price)}</div>`;
    }
    return `
                        <div class="member-price">${formatPrice(product.guest_price)}</div>
                        <div class="guest-price">Member: ${formatPrice(product.member_price)} &middot; <a href="account.html">Sign in</a></div>`;
}

function renderPaginationControls(totalPages) {
    const container = $("paginationContainer");
    if (totalPages <= 1) {
        container.innerHTML = "";
        return;
    }

    let html = `
        <button type="button" class="page-btn" ${currentPage === 1 ? "disabled" : ""} onclick="goToPage(${currentPage - 1})">
            Prev
        </button>
    `;

    for (let p = 1; p <= totalPages; p++) {
        html += `
            <button type="button" class="page-btn ${p === currentPage ? "active" : ""}" onclick="goToPage(${p})">
                ${p}
            </button>
        `;
    }

    html += `
        <button type="button" class="page-btn" ${currentPage === totalPages ? "disabled" : ""} onclick="goToPage(${currentPage + 1})">
            Next
        </button>
    `;

    container.innerHTML = html;
}

function goToPage(page) {
    currentPage = page;
    syncUrlWithState();
    renderPaginatedProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function addToCart(productId) {
    const product = allProducts.find(p => Number(p.product_id) === Number(productId));
    if (!product || Number(product.stock_quantity || 0) <= 0) {
        showToast("Product is unavailable.");
        return;
    }
    if (!window.TechGearAPI) {
        showToast("Cart service is unavailable. Please reload the page.");
        return;
    }

    try {
        await window.TechGearAPI.addCartItem(Number(product.product_id), 1);
        await updateCartBadge();
        showToast(`Added "${product.product_name}" to cart!`);
    } catch (error) {
        showToast(error.status === 401
            ? "Your session has expired. Please sign in again."
            : (error.message || "Could not add this product to the cart."));
    }
}

function syncPriceTierWithLogin() {
    const tier = $("priceTierSelect");
    if (tier) tier.value = isMemberView() ? "member" : "guest";
}

async function initCatalogPage() {
    updateCartBadge();
    updateAuthNavbar();
    syncPriceTierWithLogin();

    try {
        const [catRes, prodRes] = await Promise.all([
            fetch(`${API_BASE}/categories`),
            fetch(`${API_BASE}/products`)
        ]);

        if (!catRes.ok || !prodRes.ok) {
            throw new Error("Failed to fetch catalog data from API.");
        }

        const catJson = await catRes.json();
        const prodJson = await prodRes.json();

        allCategories = Array.isArray(catJson) ? catJson : [];
        allProducts = (Array.isArray(prodJson) ? prodJson : []).filter(p =>
            p.is_active !== false &&
            String(p.status || "Active").toLowerCase() !== "inactive"
        );

        populateCategoryControls();
        readUrlParamsToControls();
        applyFilters(false);
    } catch (error) {
        $("resultsSummary").textContent = "Unable to connect to backend API (localhost:5262).";
        $("productsGrid").innerHTML = `
            <div class="empty-box">
                <h3 style="color:#dc2626;margin-bottom:6px;">Backend API Offline</h3>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;
    }

    $("searchInput").addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => applyFilters(true), 220);
    });

    $("categorySelect").addEventListener("change", () => applyFilters(true));
    $("priceTierSelect").addEventListener("change", () => applyFilters(false));
    $("inStockOnly").addEventListener("change", () => applyFilters(true));
}

document.addEventListener("DOMContentLoaded", initCatalogPage);

window.addEventListener("cartChanged", updateCartBadge);
window.addEventListener("authChanged", () => {
    updateAuthNavbar();
    updateCartBadge();
    syncPriceTierWithLogin();
    if (allProducts.length) applyFilters(false);
});