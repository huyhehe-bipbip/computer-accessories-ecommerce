"use strict";

// ==================== FORMAT PRICE ====================

function formatPrice(price) {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(price) || 0);
}

// ==================== CATEGORY HELPERS ====================

function getCategoryType(category) {
    const name = String(category || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");

    if (name.includes("ban phim") || name.includes("keyboard")) {
        return "keyboard";
    }

    if (name.includes("chuot") || name.includes("mouse")) {
        return "mouse";
    }

    if (
        name.includes("tai nghe") ||
        name.includes("headset") ||
        name.includes("headphone")
    ) {
        return "headset";
    }

    return "accessory";
}

function getCategoryLabel(category) {
    const labels = {
        keyboard: "Keyboards",
        mouse: "Mice",
        headset: "Headsets",
        accessory: "Accessories"
    };

    const type = getCategoryType(category);

    return type === "accessory"
        ? category || labels.accessory
        : labels[type];
}

// ==================== PRODUCT FALLBACK ICON ====================

function getProductIcon(category) {
    const icons = {
        keyboard: `
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01"/>
            <path d="M6 13h.01M10 13h.01M14 13h.01M18 13h.01"/>
            <path d="M8 16h8"/>
        `,

        mouse: `
            <rect x="6" y="2" width="12" height="20" rx="6"/>
            <path d="M12 6v4"/>
        `,

        headset: `
            <path d="M3 14v-3a9 9 0 0 1 18 0v3"/>
            <rect x="3" y="12" width="5" height="9" rx="2"/>
            <rect x="16" y="12" width="5" height="9" rx="2"/>
        `,

        accessory: `
            <path d="M9 3v5M15 3v5"/>
            <path d="M7 8h10v4a5 5 0 0 1-10 0z"/>
            <path d="M12 17v4"/>
        `
    };

    return `
        <svg width="72" height="72"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            ${icons[getCategoryType(category)]}
        </svg>
    `;
}

// ==================== PRODUCT CARD ====================

function createProductCard(product, categoryName) {
    const card = document.createElement("article");

    card.className = "product-card home-product-card";

    const inStock = Number(product.stock) > 0;

    const detailsUrl =
        `product-details.html?id=${encodeURIComponent(product.id)}&source=api`;

    // Product image

    const imageBox = document.createElement("a");

    imageBox.className = "product-image";
    imageBox.href = detailsUrl;
    imageBox.setAttribute("aria-label", product.name);

    function showIcon() {
        imageBox.classList.add("product-placeholder");

        imageBox.innerHTML = getProductIcon(categoryName);
    }

    if (product.image && /^https?:\/\//i.test(product.image)) {
        const image = document.createElement("img");

        image.alt = product.name;
        image.loading = "lazy";

        image.addEventListener("error", showIcon, {
            once: true
        });

        imageBox.appendChild(image);

        image.src = product.image;
    } else {
        showIcon();
    }

    // Stock status

    const stockBadge = document.createElement("span");

    stockBadge.className = inStock
        ? "stock-badge in-stock"
        : "stock-badge out-of-stock";

    stockBadge.textContent = inStock
        ? "In Stock"
        : "Out of Stock";

    // Product information

    const info = document.createElement("div");

    info.className = "product-info";

    const category = document.createElement("p");

    category.className = "product-category";
    category.textContent = getCategoryLabel(categoryName);

    const name = document.createElement("h3");

    name.className = "product-name";
    name.textContent = product.name;

    const priceLabel = document.createElement("span");

    priceLabel.className = "product-price-label";
    priceLabel.textContent = "Price";

    const price = document.createElement("p");

    price.className = "product-price";
    price.textContent = formatPrice(product.displayPrice);

    const button = document.createElement("a");

    button.className = "product-button";
    button.textContent = "View Details";
    button.href = detailsUrl;

    info.append(
        category,
        name,
        priceLabel,
        price,
        button
    );

    card.append(imageBox, stockBadge, info);

    return card;
}

// ==================== PRODUCT STATUS ====================

function setProductStatus(message, type = "loading") {
    const status = document.getElementById("product-status");

    if (!status) return;

    status.className = `home-product-status status-${type}`;

    status.textContent = message;

    status.hidden = !message;
}

// ==================== LOADING SKELETON ====================

function showProductSkeleton(container) {
    container.replaceChildren();

    for (let i = 0; i < 4; i++) {
        const skeleton = document.createElement("div");

        skeleton.className = "product-skeleton";

        skeleton.setAttribute("aria-hidden", "true");

        skeleton.innerHTML = `
            <div class="skeleton-image"></div>

            <div class="skeleton-content">
                <div class="skeleton-line short"></div>
                <div class="skeleton-line"></div>
                <div class="skeleton-line medium"></div>
                <div class="skeleton-button"></div>
            </div>
        `;

        container.appendChild(skeleton);
    }
}

// ==================== LOAD PRODUCTS ====================

async function loadFeaturedProducts() {
    const container = document.getElementById("featured-products");

    const status = document.getElementById("product-status");

    if (!container || !status) return;

    container.setAttribute("aria-busy", "true");

    setProductStatus("Loading products...", "loading");

    showProductSkeleton(container);

    try {
        const [products, categories] = await Promise.all([
            TechGearAPI.getProducts(),
            TechGearAPI.getCategories()
        ]);

        const categoryMap = new Map(
    categories.map(category => [
        String(category.category_id ?? category.id),
        category.category_name ?? category.name
    ])
);

        container.replaceChildren();

        if (products.length === 0) {
            setProductStatus(
                "No products available at the moment.",
                "empty"
            );

            return;
        }

        products.slice(0, 4).forEach(product => {
            const categoryName =
                categoryMap.get(String(product.categoryId))
                || "Accessories";

            container.appendChild(
                createProductCard(product, categoryName)
            );
        });

        setProductStatus("");

    } catch (error) {
        console.error("Failed to load products:", error);

        container.replaceChildren();

        setProductStatus(
            "Products are temporarily unavailable. Please try again.",
            "error"
        );

        const retryButton = document.createElement("button");

        retryButton.type = "button";
        retryButton.className = "btn-outline retry-button";
        retryButton.textContent = "Try Again";

        retryButton.addEventListener(
            "click",
            loadFeaturedProducts
        );

        status.appendChild(retryButton);

    } finally {
        container.setAttribute("aria-busy", "false");
    }
}

// ==================== MOBILE MENU ====================

function initializeMobileMenu() {
    const menuToggle = document.getElementById("menu-toggle");

    const navMenu = document.getElementById("nav-menu");

    if (!menuToggle || !navMenu) return;

    menuToggle.addEventListener("click", function () {
        const isOpen = navMenu.classList.toggle("show");

        menuToggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    });

    navMenu.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", function () {
            navMenu.classList.remove("show");

            menuToggle.setAttribute("aria-expanded", "false");
        });
    });
}

// ==================== SEARCH ====================

function initializeSearch() {
    const searchForm = document.getElementById("search-form");

    const searchInput = document.getElementById("search-input");

    if (!searchForm || !searchInput) return;

    searchForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const keyword = searchInput.value.trim();

        if (keyword) {
            window.location.href =
                "products.html?search=" +
                encodeURIComponent(keyword);
        }
    });
}

// ==================== CART COUNTER ====================

function updateCartCount() {
    const cartCount = document.getElementById("cart-count");

    if (!cartCount) return;

    try {
        const cart = JSON.parse(
            localStorage.getItem("techgear_cart") || "[]"
        );

        const total = Array.isArray(cart)
            ? cart.reduce(
                (sum, item) =>
                    sum + (Number(item.quantity) || 0),
                0
            )
            : 0;

        cartCount.textContent = total;

    } catch {
        cartCount.textContent = "0";
    }
}

// ==================== FOOTER ====================

function updateFooterYear() {
    const currentYear = document.getElementById("current-year");

    if (currentYear) {
        currentYear.textContent = new Date().getFullYear();
    }
}

// ==================== INITIALIZATION ====================

function initializeHomepage() {
    initializeMobileMenu();

    initializeSearch();

    updateCartCount();

    updateFooterYear();

    loadFeaturedProducts();
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeHomepage
    );
} else {
    initializeHomepage();
}

window.addEventListener("pageshow", updateCartCount);

window.addEventListener("storage", updateCartCount);