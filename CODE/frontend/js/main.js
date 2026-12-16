"use strict";

(() => {

    /* =========================================
       1. CONFIGURATION & STATE
    ========================================= */

    const CART_STORAGE_KEY = "techgear_cart";
    const MAX_FEATURED_PRODUCTS = 8;

    let products = [];
    let categories = [];

    let selectedCategory = "all";
    let isLoading = false;
    let loadFailed = false;
    let requestVersion = 0;

    const elements = {};

    /* =========================================
       2. DOM ELEMENTS
    ========================================= */

    function initializeElements() {

        elements.productGrid =
            document.getElementById("featuredProducts");

        elements.loadingState =
            document.getElementById("loadingState");

        elements.emptyState =
            document.getElementById("emptyState");

        elements.errorState =
            document.getElementById("errorState");

        elements.retryProducts =
            document.getElementById("retryProducts");

        elements.featuredTabs =
            document.getElementById("featuredTabs");

        elements.searchForm =
            document.getElementById("searchForm");

        elements.searchInput =
            document.getElementById("searchInput");

        elements.menuToggle =
            document.getElementById("menuToggle");

        elements.gamingNav =
            document.getElementById("gamingNav");

        elements.cartCount =
            document.getElementById("cartCount");

        elements.accountLink =
            document.getElementById("account-link");

        elements.memberAction =
            document.getElementById("memberAction");

        elements.currentYear =
            document.getElementById("current-year");
    }

    /* =========================================
       3. HELPER FUNCTIONS
    ========================================= */

    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined && text !== null) {
            element.textContent = text;
        }

        return element;
    }

    function createIcon(name) {

        const icon = document.createElement("i");

        icon.setAttribute("data-lucide", name);
        icon.setAttribute("aria-hidden", "true");

        return icon;
    }

    function refreshIcons() {

        if (window.lucide &&
            typeof window.lucide.createIcons === "function") {

            window.lucide.createIcons();
        }
    }

    function formatPrice(value) {

        const price = Number(value);

        if (!Number.isFinite(price)) {
            return "Contact us";
        }

        return new Intl.NumberFormat("vi-VN", {
            style: "currency",
            currency: "VND",
            maximumFractionDigits: 0
        }).format(price);
    }

    function normalizeText(value) {

        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .replace(/Đ/g, "D")
            .toLowerCase()
            .trim();
    }

    /* =========================================
       4. AUTHENTICATION
    ========================================= */

    function getCurrentUser() {

        if (!window.Auth) {
            return null;
        }

        return window.Auth.getUser();
    }

    function isLoggedIn() {

        return Boolean(
            window.Auth &&
            window.Auth.isLoggedIn()
        );
    }

    function isMember() {

        const user = getCurrentUser();

        return isLoggedIn() &&
            normalizeText(user?.role) === "member";
    }

    function isAdmin() {

        const user = getCurrentUser();

        return isLoggedIn() &&
            normalizeText(user?.role) === "admin";
    }

    function updateAccountDisplay() {

        const user = getCurrentUser();

        if (elements.accountLink) {

            const name = user?.full_name ||
                user?.fullName ||
                "My Account";

            elements.accountLink.replaceChildren(
                createIcon("user-round")
            );

            elements.accountLink.href = "account.html";

            elements.accountLink.title =
                isLoggedIn() ? name : "Login / Register";

            elements.accountLink.setAttribute(
                "aria-label",
                isLoggedIn() ? name : "Login / Register"
            );
        }

        if (elements.memberAction) {

            let label = "Become a Member";

            if (isMember()) {
                label = "My Account";
            } else if (isAdmin()) {
                label = "Admin Dashboard";
            }

            elements.memberAction.href =
                isAdmin() ? "admin.html" : "account.html";

            elements.memberAction.replaceChildren(
                document.createTextNode(label),
                createIcon("arrow-right")
            );
        }

        refreshIcons();
    }

    /* =========================================
       5. CATEGORY MAPPING
    ========================================= */

    function getCategoryKey(categoryName) {

        const name = normalizeText(categoryName);

        if (
            name.includes("keyboard") ||
            name.includes("ban phim")
        ) {
            return "keyboard";
        }

        if (
            name.includes("mouse") ||
            name.includes("chuot") ||
            name.includes("mice")
        ) {
            return "mouse";
        }

        if (
            name.includes("headset") ||
            name.includes("headphone") ||
            name.includes("tai nghe")
        ) {
            return "headset";
        }

        if (name.includes("monitor") || name.includes("man hinh")) {
            return "monitor";
        }

        if (name.includes("controller") || name.includes("tay cam") || name.includes("gamepad")) {
            return "controller";
        }

        return "accessory";
    }

    function getCategoryLabel(key) {

        const labels = {
            keyboard: "Keyboards",
            mouse: "Gaming Mice",
            headset: "Headsets",
            monitor: "Monitors", controller: "Controllers", accessory: "Accessories"
        };

        return labels[key] || "Accessories";
    }

    function findCategory(categoryId) {

        return categories.find(category =>

            Number(
                category.category_id ??
                category.id
            ) === Number(categoryId)

        );
    }

    function mapProduct(product) {

        const category = findCategory(
            product.categoryId
        );

        const categoryName =
            category?.category_name ||
            category?.name ||
            "";

        const categoryKey =
            getCategoryKey(categoryName);

        const guestPrice =
            Number(product.guestPrice);

        const memberPrice =
            Number(product.memberPrice);

        const displayPrice =
            Number(product.displayPrice ?? guestPrice);

        const stock =
            Math.max(
                0,
                Math.floor(Number(product.stock) || 0)
            );

        return {

            id: Number(product.id),

            name: product.name || "Unnamed Product",

            description: product.description || "",

            category: categoryKey,

            categoryLabel:
                getCategoryLabel(categoryKey),

            guestPrice,

            memberPrice,

            displayPrice,

            stock,

            image: product.image || "",

            isActive: product.isActive !== false,

            isAvailable:
                product.isActive !== false &&
                stock > 0 &&
                product.isAvailable !== false
        };
    }

    /* =========================================
       6. SHOPPING CART COUNTER
    ========================================= */

    function getCart() {

        try {

            const rawCart = localStorage.getItem(
                CART_STORAGE_KEY
            );

            if (!rawCart) {
                return [];
            }

            const cart = JSON.parse(rawCart);

            return Array.isArray(cart) ? cart : [];

        } catch (error) {

            console.error(
                "Unable to read shopping cart:",
                error
            );

            return [];
        }
    }

    async function updateCartCount() {
        const element = document.getElementById("cartCount");

        if (!element) return;

        try {
            const cart = await window.TechGearAPI.getCart();
            const count = Number(cart.total_items);

            if (!Number.isSafeInteger(count) || count < 0) {
                throw new Error("Invalid cart count");
            }

            element.textContent = count > 99
                ? "99+"
                : String(count);

            element.closest("a")?.setAttribute(
                "aria-label",
                `Shopping cart, ${count} items`
            );

        } catch (error) {
            element.textContent = "?";
            console.error("Unable to load cart count:", error);
        }
    }

    /* =========================================
       7. PRODUCT IMAGE
    ========================================= */

    function createImageFallback(product) {

        const fallback = createElement(
            "div",
            "product-image-fallback"
        );

        const categoryClass = {
            keyboard: "category-keyboard",
            mouse: "category-mouse",
            headset: "category-headset",
            monitor: "category-monitor", controller: "category-controller", accessory: "category-accessories"
        };

        const picture = createElement(
            "div",
            `category-picture ${
                categoryClass[product.category]
                || "category-accessories"
            }`
        );

        picture.setAttribute("aria-hidden", "true");

        const message = createElement(
            "span",
            "",
            "Product image unavailable"
        );

        fallback.append(picture, message);

        return fallback;
    }

    function getSafeImageUrl(imagePath) {

        if (!imagePath) {
            return "";
        }

        try {

            const normalizedUrl =
                window.TechGearAPI.normalizeImageUrl(
                    imagePath
                );

            const url = new URL(
                normalizedUrl,
                window.location.href
            );

            if (
                url.protocol !== "http:" &&
                url.protocol !== "https:"
            ) {
                return "";
            }

            return url.href;

        } catch {

            return "";
        }
    }

    function createProductImage(product) {

        const container = createElement(
            "a",
            "gaming-product-image"
        );

        container.href =
            `product-details.html?id=${product.id}&source=api`;

        container.setAttribute(
            "aria-label",
            `View ${product.name}`
        );

        const imageUrl =
            getSafeImageUrl(product.image);

        if (imageUrl) {

            const image =
                document.createElement("img");

            image.alt = product.name;
            image.loading = "lazy";
            image.decoding = "async";

            image.addEventListener(
                "error",
                () => {

                    image.replaceWith(
                        createImageFallback(product)
                    );
                },
                { once: true }
            );

            image.src = imageUrl;

            container.appendChild(image);

        } else {

            container.appendChild(
                createImageFallback(product)
            );
        }

        return container;
    }

    /* =========================================
       8. PRODUCT PRICE & BADGES
    ========================================= */

    function getSavings(product) {

        if (
            !Number.isFinite(product.guestPrice) ||
            !Number.isFinite(product.memberPrice)
        ) {
            return 0;
        }

        return Math.max(
            0,
            product.guestPrice - product.memberPrice
        );
    }

    function getDiscountPercentage(product) {

        const savings = getSavings(product);

        if (
            product.guestPrice <= 0 ||
            savings <= 0
        ) {
            return 0;
        }

        return Math.round(
            savings / product.guestPrice * 100
        );
    }

    function createProductBadge(product) {

        if (!product.isAvailable) {

            return createElement(
                "span",
                "gaming-product-badge sold-out",
                "OUT OF STOCK"
            );
        }

        const discount =
            getDiscountPercentage(product);

        if (discount > 0) {

            return createElement(
                "span",
                "gaming-product-badge",
                `MEMBER -${discount}%`
            );
        }

        return null;
    }

    function createPriceSection(product) {

        const wrapper = createElement(
            "div",
            "gaming-product-prices"
        );

        const currentPrice = createElement(
            "span",
            "gaming-current-price",
            formatPrice(product.displayPrice)
        );

        wrapper.appendChild(currentPrice);

        const memberDiscountApplied =
            isMember() &&
            product.displayPrice === product.memberPrice &&
            getSavings(product) > 0;

        if (memberDiscountApplied) {

            const oldPrice = createElement(
                "span",
                "gaming-old-price",
                formatPrice(product.guestPrice)
            );

            wrapper.appendChild(oldPrice);
        }

        return wrapper;
    }

    function createMemberPriceNote(product) {

        if (getSavings(product) <= 0) {
            return null;
        }

        const memberDiscountApplied =
            isMember() &&
            product.displayPrice === product.memberPrice;

        if (memberDiscountApplied) {

            return createElement(
                "p",
                "gaming-member-price",
                `Member savings: ${
                    formatPrice(getSavings(product))
                }`
            );
        }

        return createElement(
            "p",
            "gaming-member-price",
            `Member price: ${
                formatPrice(product.memberPrice)
            }`
        );
    }

    /* =========================================
       9. STOCK STATUS
    ========================================= */

    function createStockStatus(product) {

        const available =
            product.isAvailable;

        const stock = createElement(
            "div",
            available
                ? "gaming-stock"
                : "gaming-stock unavailable"
        );

        const icon = createIcon(
            available
                ? "check-circle"
                : "circle-alert"
        );

        const text = createElement(
            "span",
            "",
            available
                ? `${product.stock} in stock`
                : "Out of stock"
        );

        stock.append(icon, text);

        return stock;
    }

    /* =========================================
       10. PRODUCT CARD
    ========================================= */

    function createProductCard(product) {

        const card = createElement(
            "article",
            "gaming-product-card"
        );

        const image =
            createProductImage(product);

        const badge =
            createProductBadge(product);

        if (badge) {
            image.appendChild(badge);
        }

        const info = createElement(
            "div",
            "gaming-product-info"
        );

        const category = createElement(
            "span",
            "gaming-product-category",
            product.categoryLabel
        );

        const name = createElement(
            "a",
            "gaming-product-name",
            product.name
        );

        name.href =
            `product-details.html?id=${product.id}&source=api`;

        const price =
            createPriceSection(product);

        const memberNote =
            createMemberPriceNote(product);

        const stock =
            createStockStatus(product);

        const detailsLink = createElement(
            "a",
            "gaming-product-link"
        );

        detailsLink.href =
            `product-details.html?id=${product.id}&source=api`;

        detailsLink.append(
            document.createTextNode("View Details"),
            createIcon("arrow-right")
        );

        info.append(
            category,
            name,
            price
        );

        if (memberNote) {
            info.appendChild(memberNote);
        }

        info.append(
            stock,
            detailsLink
        );

        card.append(
            image,
            info
        );

        return card;
    }

    /* =========================================
       11. UI STATES
    ========================================= */

    function setState(state) {

        elements.loadingState.hidden =
            state !== "loading";

        elements.productGrid.hidden =
            state !== "products";

        elements.emptyState.hidden =
            state !== "empty";

        elements.errorState.hidden =
            state !== "error";

        elements.productGrid.setAttribute(
            "aria-busy",
            String(state === "loading")
        );
    }

    /* =========================================
       12. PRODUCT FILTERING & RENDERING
    ========================================= */

    function getFilteredProducts() {

        let filtered = products.filter(
            product => product.isActive
        );

        if (selectedCategory !== "all") {

            filtered = filtered.filter(
                product =>
                    product.category === selectedCategory
            );
        }

        return filtered.slice(
            0,
            MAX_FEATURED_PRODUCTS
        );
    }

    function renderProducts() {

        if (isLoading) {

            setState("loading");
            return;
        }

        if (loadFailed) {

            setState("error");
            return;
        }

        const filteredProducts =
            getFilteredProducts();

        elements.productGrid.replaceChildren();

        if (filteredProducts.length === 0) {

            setState("empty");
            refreshIcons();
            return;
        }

        const fragment =
            document.createDocumentFragment();

        filteredProducts.forEach(product => {

            fragment.appendChild(
                createProductCard(product)
            );
        });

        elements.productGrid.appendChild(fragment);

        setState("products");

        refreshIcons();
    }

    /* =========================================
       13. LOAD DATA FROM BACKEND API
    ========================================= */

    async function loadProducts() {

        const version = ++requestVersion;

        isLoading = true;
        loadFailed = false;

        setState("loading");

        try {

            if (!window.TechGearAPI) {

                throw new Error(
                    "TechGear API is unavailable."
                );
            }

            const [
                productResponse,
                categoryResponse
            ] = await Promise.all([

                window.TechGearAPI.getProducts(),

                window.TechGearAPI.getCategories()

            ]);

            if (version !== requestVersion) {
                return;
            }

            if (
                !Array.isArray(productResponse) ||
                !Array.isArray(categoryResponse)
            ) {

                throw new Error(
                    "Invalid API response."
                );
            }

            categories = categoryResponse;

            products = productResponse
                .map(mapProduct)
                .filter(product =>

                    Number.isSafeInteger(product.id) &&
                    product.id > 0 &&
                    product.isActive

                );

            isLoading = false;
            loadFailed = false;

            renderProducts();

        } catch (error) {

            if (version !== requestVersion) {
                return;
            }

            console.error(
                "Unable to load homepage products:",
                error
            );

            products = [];

            isLoading = false;
            loadFailed = true;

            setState("error");

            refreshIcons();
        }
    }

    /* =========================================
       14. FEATURED CATEGORY TABS
    ========================================= */

    function initializeCategoryTabs() {

        if (!elements.featuredTabs) {
            return;
        }

        const tabs =
            elements.featuredTabs.querySelectorAll(
                ".featured-tab"
            );

        tabs.forEach(tab => {

            tab.setAttribute(
                "aria-pressed",
                String(
                    tab.dataset.category === selectedCategory
                )
            );

            tab.addEventListener("click", () => {

                selectedCategory =
                    tab.dataset.category || "all";

                tabs.forEach(item => {

                    const active =
                        item === tab;

                    item.classList.toggle(
                        "active",
                        active
                    );

                    item.setAttribute(
                        "aria-pressed",
                        String(active)
                    );
                });

                renderProducts();
            });
        });
    }

    /* =========================================
       15. SEARCH
    ========================================= */

    function initializeSearch() {

        if (!elements.searchForm) {
            return;
        }

        elements.searchForm.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                const keyword =
                    elements.searchInput.value.trim();

                if (!keyword) {

                    window.location.href =
                        "products.html";

                    return;
                }

                const params =
                    new URLSearchParams({
                        search: keyword
                    });

                window.location.href =
                    `products.html?${params.toString()}`;
            }
        );
    }

    /* =========================================
       16. MOBILE NAVIGATION
    ========================================= */

    function initializeMobileMenu() {

        if (
            !elements.menuToggle ||
            !elements.gamingNav
        ) {
            return;
        }

        function setMenu(open) {

            elements.gamingNav.classList.toggle(
                "is-open",
                open
            );

            elements.menuToggle.setAttribute(
                "aria-expanded",
                String(open)
            );

            elements.menuToggle.replaceChildren(
                createIcon(open ? "x" : "menu")
            );

            refreshIcons();
        }

        elements.menuToggle.addEventListener(
            "click",
            () => {

                const open =
                    elements.gamingNav.classList.contains(
                        "is-open"
                    );

                setMenu(!open);
            }
        );

        elements.gamingNav
            .querySelectorAll("a")
            .forEach(link => {

                link.addEventListener(
                    "click",
                    () => setMenu(false)
                );
            });

        document.addEventListener(
            "click",
            event => {

                if (
                    !elements.gamingNav.contains(
                        event.target
                    ) &&
                    !elements.menuToggle.contains(
                        event.target
                    ) &&
                    elements.gamingNav.classList.contains(
                        "is-open"
                    )
                ) {
                    setMenu(false);
                }
            }
        );

        document.addEventListener(
            "keydown",
            event => {

                if (
                    event.key === "Escape" &&
                    elements.gamingNav.classList.contains(
                        "is-open"
                    )
                ) {

                    setMenu(false);
                    elements.menuToggle.focus();
                }
            }
        );

        window.addEventListener(
            "resize",
            () => {

                if (
                    window.innerWidth > 992 &&
                    elements.gamingNav.classList.contains(
                        "is-open"
                    )
                ) {
                    setMenu(false);
                }
            }
        );
    }

    /* =========================================
       17. RETRY BUTTON
    ========================================= */

    function initializeRetryButton() {

        elements.retryProducts?.addEventListener(
            "click",
            loadProducts
        );
    }

    /* =========================================
       18. AUTH & CART EVENTS
    ========================================= */

    function initializeGlobalEvents() {

        window.addEventListener(
            "storage",
            event => {

                if (
                    event.key === CART_STORAGE_KEY ||
                    event.key === null
                ) {
                    updateCartCount();
                }

                if (
                    event.key === "techgear_token" ||
                    event.key === "techgear_user" ||
                    event.key === null
                ) {

                    updateAccountDisplay();

                    loadProducts();
                }
            }
        );

        window.addEventListener(
            "authChanged",
            () => {

                updateAccountDisplay();

                updateCartCount();

                loadProducts();
            }
        );

        window.addEventListener(
            "pageshow",
            event => {

                updateCartCount();

                updateAccountDisplay();

                if (event.persisted) {
                    loadProducts();
                }
            }
        );
    }

    /* =========================================
       19. FOOTER YEAR
    ========================================= */

    function updateFooterYear() {

        if (elements.currentYear) {

            elements.currentYear.textContent =
                new Date().getFullYear();
        }
    }

    /* =========================================
       20. INITIALIZE HOMEPAGE
    ========================================= */

    function initializeHomepage() {

        initializeElements();

        initializeSearch();

        initializeCategoryTabs();

        initializeMobileMenu();

        initializeRetryButton();

        initializeGlobalEvents();

        updateCartCount();

        updateAccountDisplay();

        updateFooterYear();

        refreshIcons();

        loadProducts();
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeHomepage
        );

    } else {

        initializeHomepage();
    }

})();

