"use strict";

// =====================================================
// TECHGEAR - CRIMSON TECH PRODUCT CATALOG
// FE03: Product Listing, Search, Filter and Sorting
// =====================================================

const API_BASE_URL = "http://localhost:5262/api";

// =====================================================
// 1. APPLICATION STATE
// =====================================================

let products = [];
let categories = [];
let isLoading = false;
let loadFailed = false;
let requestVersion = 0;

const filters = {
    keyword: "",
    category: "all",
    minPrice: 0,
    maxPrice: Infinity,
    inStock: false,
    sort: "default"
};

// =====================================================
// 2. DOM ELEMENTS
// =====================================================

const productGrid = document.getElementById("productGrid");
const productCount = document.getElementById("productCount");
const dataStatus = document.getElementById("dataStatus");

const loadingState = document.getElementById("loadingState");
const emptyState = document.getElementById("emptyState");
const errorState = document.getElementById("errorState");

const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");

const categoryGroup = document.getElementById("categoryFilters");

const minPriceInput = document.getElementById("minPrice");
const maxPriceInput = document.getElementById("maxPrice");
const inStockOnly = document.getElementById("inStockOnly");

const sortProducts = document.getElementById("sortProducts");

const applyFiltersButton = document.getElementById("applyFilters");
const resetFiltersButton = document.getElementById("resetFilters");
const clearEmptyFiltersButton = document.getElementById("clearEmptyFilters");
const retryProductsButton = document.getElementById("retryProducts");

const filterError = document.getElementById("filterError");
const activeFilters = document.getElementById("activeFilters");

const menuToggle = document.getElementById("menuToggle");
const catalogNav = document.getElementById("catalogNav");

// =====================================================
// 3. UTILITY FUNCTIONS
// =====================================================

function createElement(tag, className = "", text = "") {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text) {
        element.textContent = text;
    }

    return element;
}

function formatPrice(price) {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(price);
}

function normalizeText(value) {
    return String(value ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\u0111/g, "d")
        .trim();
}

// =====================================================
// 4. AUTHENTICATION HELPERS
// =====================================================

function getCurrentUser() {
    return window.Auth?.getUser?.() || null;
}

function isAdminUser() {
    return Boolean(window.Auth?.isAdmin?.());
}

function isMemberUser() {
    const user = getCurrentUser();

    return Boolean(
        window.Auth?.isLoggedIn?.() &&
        String(user?.role || "").toLowerCase() === "member"
    );
}

function updateAccountName() {
    const accountName = document.getElementById(
        "catalogAccountName"
    );

    if (!accountName) return;

    const user = getCurrentUser();

    const name = window.Auth?.isLoggedIn?.()
        ? user?.full_name || user?.fullName || "My Account"
        : "Account";

    accountName.textContent = name;

    const accountLink = accountName.closest("a");

    if (accountLink) {
        accountLink.setAttribute("aria-label", name);
    }
}

// =====================================================
// 5. CATEGORY MAPPING
// =====================================================

function getCategoryKey(category) {
    const text = normalizeText(category);

    if (
        text.includes("ban phim") ||
        text.includes("keyboard")
    ) {
        return "keyboards";
    }

    if (
        text.includes("chuot") ||
        text.includes("mouse") ||
        text === "mice"
    ) {
        return "mice";
    }

    if (
        text.includes("tai nghe") ||
        text.includes("headset") ||
        text.includes("headphone")
    ) {
        return "headsets";
    }

    if (
        text.includes("phu kien") ||
        text.includes("accessor")
    ) {
        return "accessories";
    }

    return text;
}

function getCategoryLabel(category) {
    const labels = {
        keyboards: "Keyboards",
        mice: "Mice",
        headsets: "Headsets",
        accessories: "Accessories"
    };

    return labels[getCategoryKey(category)] ||
        category ||
        "Uncategorized";
}

function getSelectedCategoryLabel() {
    const category = categories.find(
        item => String(item.id) === filters.category
    );

    return getCategoryLabel(
        category?.name || filters.category
    );
}

// =====================================================
// 6. PRODUCT PLACEHOLDER SVG
// =====================================================

function createCategoryIcon(category) {
    const svgNS = "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(svgNS, "svg");

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.4");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const paths = {
        keyboards: [
            "M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
            "M6 9h1M10 9h1M14 9h1M18 9h1",
            "M6 12h1M10 12h1M14 12h1M18 12h1",
            "M7 16h10"
        ],

        mice: [
            "M12 2a7 7 0 0 0-7 7v6a7 7 0 0 0 14 0V9a7 7 0 0 0-7-7z",
            "M12 2v7",
            "M5 10h14"
        ],

        headsets: [
            "M3 14v-2a9 9 0 0 1 18 0v2",
            "M3 13h3a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
            "M21 13h-3a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2z"
        ],

        accessories: [
            "M9 2v6M15 2v6",
            "M7 8h10v3a5 5 0 0 1-10 0z",
            "M12 16v6"
        ],

        default: [
            "M3 7l9-5 9 5-9 5z",
            "M3 7v10l9 5 9-5V7",
            "M12 12v10"
        ]
    };

    const selectedPaths =
        paths[getCategoryKey(category)] || paths.default;

    selectedPaths.forEach(value => {
        const path = document.createElementNS(svgNS, "path");

        path.setAttribute("d", value);

        svg.appendChild(path);
    });

    return svg;
}

function showImagePlaceholder(imageBox, category) {
    imageBox.classList.add("is-placeholder");

    imageBox.replaceChildren(
        createCategoryIcon(category)
    );
}

function renderProductImage(imageBox, product) {
    imageBox.replaceChildren();
    imageBox.classList.remove("is-placeholder");

    if (!product.image) {
        showImagePlaceholder(imageBox, product.category);
        return;
    }

    const image = document.createElement("img");

    image.alt = product.name;
    image.loading = "lazy";

    image.addEventListener("error", () => {
        showImagePlaceholder(imageBox, product.category);
    }, { once: true });

    image.src = window.TechGearAPI.normalizeImageUrl(
        product.image
    );

    imageBox.appendChild(image);
}

// =====================================================
// 7. BUILD CATEGORY FILTERS
// =====================================================

function buildCategoryFilters() {
    categoryGroup.replaceChildren();

    const heading = createElement(
        "h3",
        "",
        "Categories"
    );

    categoryGroup.appendChild(heading);

    function addCategoryOption(value, name) {
        const label = document.createElement("label");
        const input = document.createElement("input");

        input.type = "radio";
        input.name = "category";
        input.value = String(value);

        input.checked =
            filters.category === String(value);

        label.append(
            input,
            document.createTextNode(name)
        );

        categoryGroup.appendChild(label);
    }

    addCategoryOption("all", "All Products");

    categories.forEach(category => {
        addCategoryOption(
            category.id,
            getCategoryLabel(category.name)
        );
    });

    const hasAccessories = categories.some(category =>
        getCategoryKey(category.name) === "accessories"
    );

    if (!hasAccessories) {
        addCategoryOption(
            "accessories",
            "Accessories"
        );
    }
}

// =====================================================
// 8. ADMIN IMAGE UPLOAD
// =====================================================

async function uploadProductImage(
    product,
    file,
    status,
    button,
    imageBox
) {
    function showStatus(message, success = false) {
        status.textContent = message;

        status.style.color = success
            ? "#15803d"
            : "#b91c1c";
    }

    if (!isAdminUser()) {
        showStatus("Administrator access is required.");
        return false;
    }

    const token = window.Auth?.getToken?.();

    if (!token) {
        showStatus("Please sign in as an administrator.");
        return false;
    }

    if (!file) {
        showStatus("Please select an image.");
        return false;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        showStatus("Only JPG, PNG and WEBP are supported.");
        return false;
    }

    if (file.size > 5 * 1024 * 1024) {
        showStatus("The image must not exceed 5 MB.");
        return false;
    }

    const formData = new FormData();

    formData.append("image", file);

    try {
        button.disabled = true;
        button.textContent = "Uploading...";
        status.textContent = "";

        const response = await fetch(
            `${API_BASE_URL}/products/${encodeURIComponent(product.id)}/image`,
            {
                method: "POST",

                headers: {
                    Authorization: `Bearer ${token}`
                },

                body: formData
            }
        );

        const result = await response.json()
            .catch(() => null);

        if (!response.ok) {
            throw new Error(
                result?.message ||
                result?.title ||
                `Upload failed: ${response.status}`
            );
        }

        const newImageUrl =
            result?.image_url ||
            result?.imageUrl ||
            result?.url;

        if (!newImageUrl) {
            throw new Error(
                "The server did not return an image URL."
            );
        }

        product.image = newImageUrl;

        renderProductImage(imageBox, product);

        showStatus(
            "Product image updated successfully.",
            true
        );

        return true;

    } catch (error) {
        console.error("Image upload failed:", error);

        showStatus(error.message);

        return false;

    } finally {
        button.disabled = false;
        button.textContent = "Upload Image";
    }
}

function createAdminImageEditor(product, imageBox) {
    const adminBox = createElement(
        "div",
        "admin-image-editor"
    );

    const label = createElement(
        "label",
        "",
        "Change Product Image"
    );

    const fileInput = document.createElement("input");

    fileInput.type = "file";
    fileInput.accept = "image/jpeg,image/png,image/webp";
    fileInput.className = "admin-image-input";
    fileInput.id = `product-image-${product.id}`;

    label.htmlFor = fileInput.id;

    const uploadButton = createElement(
        "button",
        "admin-upload-button",
        "Upload Image"
    );

    uploadButton.type = "button";

    const status = createElement(
        "p",
        "admin-upload-status"
    );

    status.setAttribute("aria-live", "polite");

    uploadButton.addEventListener("click", async () => {
        const success = await uploadProductImage(
            product,
            fileInput.files[0],
            status,
            uploadButton,
            imageBox
        );

        if (success) {
            fileInput.value = "";
        }
    });

    adminBox.append(
        label,
        fileInput,
        uploadButton,
        status
    );

    return adminBox;
}

// =====================================================
// 9. CREATE PRODUCT CARD
// =====================================================

function createProductCard(product) {
    const card = createElement(
        "article",
        "catalog-card"
    );

    const imageBox = createElement(
        "div",
        "catalog-card-image"
    );

    renderProductImage(imageBox, product);

    // Stock status

    const available =
        product.isActive && product.stock > 0;

    let stockText = "In Stock";
    let stockClass = "in-stock";

    if (!product.isActive) {
        stockText = "Inactive";
        stockClass = "inactive";

    } else if (!available) {
        stockText = "Out of Stock";
        stockClass = "out-of-stock";
    }

    const stockBadge = createElement(
        "span",
        `catalog-stock-badge ${stockClass}`,
        stockText
    );

    // Product information

    const body = createElement(
        "div",
        "catalog-card-body"
    );

    const category = createElement(
        "p",
        "catalog-card-category",
        getCategoryLabel(product.category)
    );

    const name = createElement(
        "h3",
        "catalog-card-name",
        product.name
    );

    // Product pricing

    const memberPricing =
        isMemberUser() &&
        product.memberPrice !== null &&
        product.price === product.memberPrice;

    const priceLabel = createElement(
        "span",
        "catalog-price-label",
        memberPricing ? "Member Price" : "Guest Price"
    );

    const price = createElement(
        "p",
        "catalog-card-price",
        formatPrice(product.price)
    );

    body.append(
        category,
        name,
        priceLabel
    );

    if (
        memberPricing &&
        product.guestPrice > product.price
    ) {
        const originalPrice = createElement(
            "p",
            "catalog-guest-price",
            formatPrice(product.guestPrice)
        );

        body.appendChild(originalPrice);
    }

    body.appendChild(price);

    if (
        memberPricing &&
        product.guestPrice > product.price
    ) {
        const saving =
            product.guestPrice - product.price;

        const savingText = createElement(
            "p",
            "catalog-member-saving",
            `You save ${formatPrice(saving)}`
        );

        body.appendChild(savingText);
    }

    // Stock quantity

    const stock = createElement(
        "p",
        "",
        !product.isActive
            ? "Currently unavailable"
            : available
                ? `${product.stock} available`
                : "Currently out of stock"
    );

    stock.style.fontSize = "12px";

    stock.style.color = available
        ? "#15803d"
        : "#b91c1c";

    body.appendChild(stock);

    // View details

    const detailsButton = createElement(
        "a",
        "catalog-card-btn",
        "View Details"
    );

    detailsButton.href =
        `product-details.html?id=${encodeURIComponent(product.id)}&source=api`;

    body.appendChild(detailsButton);

    // Preserve administrator image upload

    if (isAdminUser()) {
        body.appendChild(
            createAdminImageEditor(product, imageBox)
        );
    }

    card.append(
        imageBox,
        stockBadge,
        body
    );

    return card;
}

// =====================================================
// 10. RENDER PRODUCTS
// =====================================================

function renderProducts(productList) {
    productGrid.replaceChildren();

    const count = productList.length;

    productCount.textContent =
        `Showing ${count} ${count === 1 ? "product" : "products"}`;

    emptyState.hidden = count !== 0;
    errorState.hidden = true;
    loadingState.hidden = true;

    if (count === 0) {
        return;
    }

    const fragment = document.createDocumentFragment();

    productList.forEach(product => {
        fragment.appendChild(
            createProductCard(product)
        );
    });

    productGrid.appendChild(fragment);
}

// =====================================================
// 11. ACTIVE FILTER CHIPS
// =====================================================

function renderActiveFilters() {
    activeFilters.replaceChildren();

    function addChip(text, removeFilter) {
        const chip = createElement(
            "span",
            "filter-chip"
        );

        const label = createElement(
            "span",
            "",
            text
        );

        const removeButton = createElement(
            "button",
            "",
            "\u00D7"
        );

        removeButton.type = "button";

        removeButton.setAttribute(
            "aria-label",
            `Remove filter: ${text}`
        );

        removeButton.addEventListener("click", () => {
            removeFilter();
            filterProducts();
        });

        chip.append(label, removeButton);

        activeFilters.appendChild(chip);
    }

    if (filters.keyword) {
        addChip(`Search: ${filters.keyword}`, () => {
            filters.keyword = "";
            searchInput.value = "";
        });
    }

    if (filters.category !== "all") {
        addChip(getSelectedCategoryLabel(), () => {
            filters.category = "all";
            buildCategoryFilters();
        });
    }

    if (
        filters.minPrice > 0 ||
        filters.maxPrice !== Infinity
    ) {
        const minimum = formatPrice(filters.minPrice);

        const maximum =
            filters.maxPrice === Infinity
                ? "Any"
                : formatPrice(filters.maxPrice);

        addChip(`${minimum} - ${maximum}`, () => {
            filters.minPrice = 0;
            filters.maxPrice = Infinity;

            minPriceInput.value = "";
            maxPriceInput.value = "";
            filterError.textContent = "";
        });
    }

    if (filters.inStock) {
        addChip("In Stock", () => {
            filters.inStock = false;
            inStockOnly.checked = false;
        });
    }

    activeFilters.hidden =
        activeFilters.children.length === 0;
}

// =====================================================
// 12. UPDATE URL PARAMETERS
// =====================================================

function updateUrlParameters() {
    const params = new URLSearchParams();

    if (filters.keyword) {
        params.set("search", filters.keyword);
    }

    if (filters.category !== "all") {
        params.set("category", filters.category);
    }

    if (filters.minPrice > 0) {
        params.set("minPrice", filters.minPrice);
    }

    if (filters.maxPrice !== Infinity) {
        params.set("maxPrice", filters.maxPrice);
    }

    if (filters.inStock) {
        params.set("inStock", "true");
    }

    if (filters.sort !== "default") {
        params.set("sort", filters.sort);
    }

    const query = params.toString();

    const url =
        window.location.pathname +
        (query ? `?${query}` : "");

    history.replaceState(null, "", url);
}

// =====================================================
// 13. FILTER AND SORT PRODUCTS
// =====================================================

function filterProducts() {
    if (isLoading || loadFailed) return;

    const keyword = normalizeText(filters.keyword);

    let result = products.filter(product => {
        const searchableText = normalizeText(
            [
                product.name,
                product.description,
                product.category,
                getCategoryLabel(product.category)
            ].join(" ")
        );

        const matchesKeyword =
            searchableText.includes(keyword);

        const matchesCategory =
            filters.category === "all" ||
            String(product.categoryId) === filters.category ||
            getCategoryKey(product.category) === filters.category;

        const matchesPrice =
            product.price >= filters.minPrice &&
            product.price <= filters.maxPrice;

        const matchesStock =
            !filters.inStock ||
            (product.isActive && product.stock > 0);

        return (
            matchesKeyword &&
            matchesCategory &&
            matchesPrice &&
            matchesStock
        );
    });

    switch (filters.sort) {
        case "price-asc":
            result.sort((a, b) => a.price - b.price);
            break;

        case "price-desc":
            result.sort((a, b) => b.price - a.price);
            break;

        case "name-asc":
            result.sort((a, b) =>
                a.name.localeCompare(b.name, "vi")
            );
            break;

        case "name-desc":
            result.sort((a, b) =>
                b.name.localeCompare(a.name, "vi")
            );
            break;

        default:
            result.sort((a, b) => Number(a.id) - Number(b.id));
            break;
    }

    renderProducts(result);
    renderActiveFilters();
    updateUrlParameters();
}

// =====================================================
// 14. SEARCH PRODUCTS
// =====================================================

searchForm.addEventListener("submit", event => {
    event.preventDefault();

    filters.keyword = searchInput.value.trim();

    filterProducts();
});

searchInput.addEventListener("input", () => {
    filters.keyword = searchInput.value.trim();

    filterProducts();
});

// =====================================================
// 15. CATEGORY FILTER
// =====================================================

categoryGroup.addEventListener("change", event => {
    if (event.target.matches('input[name="category"]')) {
        filters.category = event.target.value;

        filterProducts();
    }
});

// =====================================================
// 16. PRICE FILTER
// =====================================================

function applyPriceFilter() {
    const min =
        minPriceInput.value === ""
            ? 0
            : Number(minPriceInput.value);

    const max =
        maxPriceInput.value === ""
            ? Infinity
            : Number(maxPriceInput.value);

    if (
        !minPriceInput.validity.valid ||
        !maxPriceInput.validity.valid ||
        !Number.isFinite(min) ||
        Number.isNaN(max) ||
        min < 0 ||
        max < 0
    ) {
        filterError.textContent =
            "Please enter valid non-negative prices.";

        return;
    }

    if (min > max) {
        filterError.textContent =
            "Minimum price cannot exceed maximum price.";

        return;
    }

    filterError.textContent = "";

    filters.minPrice = min;
    filters.maxPrice = max;
    filters.inStock = inStockOnly.checked;

    filterProducts();
}

applyFiltersButton.addEventListener(
    "click",
    applyPriceFilter
);

[minPriceInput, maxPriceInput].forEach(input => {
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();

            applyPriceFilter();
        }
    });
});

// =====================================================
// 17. AVAILABILITY FILTER
// =====================================================

inStockOnly.addEventListener("change", () => {
    filters.inStock = inStockOnly.checked;

    filterProducts();
});

// =====================================================
// 18. SORT PRODUCTS
// =====================================================

sortProducts.addEventListener("change", () => {
    filters.sort = sortProducts.value;

    filterProducts();
});

// =====================================================
// 19. RESET FILTERS
// =====================================================

function resetFilters() {
    filters.keyword = "";
    filters.category = "all";
    filters.minPrice = 0;
    filters.maxPrice = Infinity;
    filters.inStock = false;
    filters.sort = "default";

    searchInput.value = "";
    minPriceInput.value = "";
    maxPriceInput.value = "";

    inStockOnly.checked = false;
    sortProducts.value = "default";

    filterError.textContent = "";

    buildCategoryFilters();
    updateUrlParameters();
    renderActiveFilters();

    filterProducts();
}

resetFiltersButton.addEventListener(
    "click",
    resetFilters
);

clearEmptyFiltersButton.addEventListener(
    "click",
    resetFilters
);

// =====================================================
// 20. READ URL PARAMETERS
// =====================================================

function readUrlParameters() {
    const params = new URLSearchParams(
        window.location.search
    );

    const category = params.get("category");
    const keyword = params.get("search");

    filters.category = "all";

    if (category) {
        const matchedCategory = categories.find(item =>
            String(item.id) === category ||
            normalizeText(item.name) === normalizeText(category) ||
            getCategoryKey(item.name) === getCategoryKey(category)
        );

        if (matchedCategory) {
            filters.category = String(matchedCategory.id);

        } else {
            filters.category = getCategoryKey(category);
        }
    }

    filters.keyword = keyword?.trim() || "";

    const min = Number(params.get("minPrice") || 0);

    const max = params.has("maxPrice")
        ? Number(params.get("maxPrice"))
        : Infinity;

    filters.minPrice =
        Number.isFinite(min) && min >= 0 ? min : 0;

    filters.maxPrice =
        max >= filters.minPrice ? max : Infinity;

    filters.inStock =
        params.get("inStock") === "true";

    const validSorts = [
        "default",
        "price-asc",
        "price-desc",
        "name-asc",
        "name-desc"
    ];

    const sort = params.get("sort");

    filters.sort = validSorts.includes(sort)
        ? sort
        : "default";

    searchInput.value = filters.keyword;

    minPriceInput.value =
        filters.minPrice > 0 ? filters.minPrice : "";

    maxPriceInput.value =
        filters.maxPrice !== Infinity
            ? filters.maxPrice
            : "";

    inStockOnly.checked = filters.inStock;

    sortProducts.value = filters.sort;
}

// =====================================================
// 21. MOBILE NAVIGATION
// =====================================================

menuToggle.addEventListener("click", () => {
    const isOpen = catalogNav.classList.toggle(
        "is-open"
    );

    menuToggle.setAttribute(
        "aria-expanded",
        String(isOpen)
    );

    menuToggle.setAttribute(
        "aria-label",
        isOpen ? "Close navigation" : "Open navigation"
    );
});

catalogNav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
        catalogNav.classList.remove("is-open");

        menuToggle.setAttribute(
            "aria-expanded",
            "false"
        );
    });
});

// =====================================================
// 22. UPDATE CART COUNT
// =====================================================

function updateCartCount() {
    const cartCount = document.getElementById(
        "cartCount"
    );

    if (!cartCount) return;

    try {
        const cart = JSON.parse(
            localStorage.getItem("techgear_cart") || "[]"
        );

        const total = Array.isArray(cart)
            ? cart.reduce((sum, item) => {
                const quantity = Number(item.quantity);

                return sum + (
                    Number.isSafeInteger(quantity) &&
                    quantity > 0
                        ? quantity
                        : 0
                );
            }, 0)
            : 0;

        cartCount.textContent = String(total);

    } catch {
        cartCount.textContent = "0";
    }

    const cartLink = cartCount.closest("a");

    if (cartLink) {
        cartLink.setAttribute(
            "aria-label",
            `Shopping cart, ${cartCount.textContent} items`
        );
    }
}

// =====================================================
// 23. LOAD PRODUCTS FROM BACKEND API
// =====================================================

async function loadProducts() {
    const currentRequest = ++requestVersion;

    isLoading = true;
    loadFailed = false;

    productGrid.replaceChildren();

    productCount.textContent = "Loading products...";
    dataStatus.textContent = "";

    loadingState.hidden = false;
    emptyState.hidden = true;
    errorState.hidden = true;
    activeFilters.hidden = true;

    try {
        if (
            !window.TechGearAPI ||
            typeof window.TechGearAPI.getProducts !== "function" ||
            typeof window.TechGearAPI.getCategories !== "function"
        ) {
            throw new Error("TechGearAPI is not loaded.");
        }

        const [apiProducts, apiCategories] =
            await Promise.all([
                window.TechGearAPI.getProducts(),
                window.TechGearAPI.getCategories()
            ]);

        if (currentRequest !== requestVersion) {
            return;
        }

        if (
            !Array.isArray(apiProducts) ||
            !Array.isArray(apiCategories)
        ) {
            throw new Error("Invalid API response.");
        }

        categories = apiCategories
            .map(category => ({
                id: category.category_id ?? category.id,

                name:
                    category.category_name ??
                    category.name ??
                    "Uncategorized"
            }))
            .filter(category =>
                category.id !== undefined &&
                category.id !== null
            );

        products = apiProducts.map(product => {
            const category = categories.find(item =>
                String(item.id) === String(product.categoryId)
            );

            const price = Number(
                product.displayPrice ?? product.guestPrice
            );

            if (!Number.isFinite(price) || price < 0) {
                throw new Error("Invalid product price.");
            }

            return {
                id: product.id,

                name: String(
                    product.name || "Unnamed Product"
                ),

                description: product.description || "",

                image: product.image || "",

                categoryId: product.categoryId,

                category: category
                    ? category.name
                    : "Uncategorized",

                price,

                guestPrice: Number(
                    product.guestPrice ?? price
                ),

                memberPrice: product.memberPrice == null
                    ? null
                    : Number(product.memberPrice),

                stock: Math.max(
                    0,
                    Number(product.stock) || 0
                ),

                isActive:
                    (product.isActive ?? product.is_active) !== false
            };
        });

        // Hide inactive products from customers.

        if (!isAdminUser()) {
            products = products.filter(
                product => product.isActive
            );
        }

        readUrlParameters();
        buildCategoryFilters();

        isLoading = false;

        loadingState.hidden = true;

        dataStatus.textContent =
            "Products loaded successfully.";

        dataStatus.style.color = "#15803d";

        filterProducts();

    } catch (error) {
        if (currentRequest !== requestVersion) {
            return;
        }

        console.error("Failed to load products:", error);

        products = [];

        isLoading = false;
        loadFailed = true;

        productGrid.replaceChildren();

        productCount.textContent =
            "Products unavailable";

        loadingState.hidden = true;
        emptyState.hidden = true;
        errorState.hidden = false;

        dataStatus.textContent = "";
    }
}

// =====================================================
// 24. RETRY API REQUEST
// =====================================================

retryProductsButton.addEventListener("click", () => {
    loadProducts();
});

// =====================================================
// 25. AUTHENTICATION AND STORAGE EVENTS
// =====================================================

window.addEventListener("pageshow", event => {
    updateCartCount();
    updateAccountName();

    if (event.persisted) {
        loadProducts();
    }
});

window.addEventListener("storage", event => {
    updateCartCount();
    updateAccountName();

    if (
        event.key === "techgear_token" ||
        event.key === "techgear_user" ||
        event.key === null
    ) {
        loadProducts();
    }
});

window.addEventListener("authChanged", () => {
    updateAccountName();
    updateCartCount();
    loadProducts();
});

// =====================================================
// 26. INITIALIZE APPLICATION
// =====================================================

function initialize() {
    updateAccountName();
    updateCartCount();

    const currentYear = document.getElementById(
        "current-year"
    );

    if (currentYear) {
        currentYear.textContent =
            new Date().getFullYear();
    }

    loadProducts();
}

window.addEventListener(
    "DOMContentLoaded",
    initialize
);