"use strict";

/* =========================================
   TECHGEAR - PRODUCT DETAILS
   FE04 - CRIMSON TECH
   ========================================= */

(() => {

    const CART_STORAGE_KEY = "techgear_cart";

    let detailProducts = [];
    let currentProduct = null;
    let requestVersion = 0;

    const $ = id => document.getElementById(id);

    const quantityInput = $("quantity");
    const decreaseButton = $("decreaseQuantity");
    const increaseButton = $("increaseQuantity");
    const addToCartButton = $("addToCart");
    const buyNowButton = $("buyNow");

    /* =========================================
       UTILITIES
       ========================================= */

    function createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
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
        return String(value || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\u0111/g, "d")
            .trim();
    }

    /* =========================================
       AUTHENTICATION
       ========================================= */

    function getUser() {
        return window.Auth?.getUser?.() || null;
    }

    function isMember() {
        const user = getUser();

        return Boolean(
            window.Auth?.isLoggedIn?.() &&
            String(user?.role || "").toLowerCase() === "member"
        );
    }

    function isAdmin() {
        return Boolean(window.Auth?.isAdmin?.());
    }

    function updateAccountName() {
        const user = getUser();
        const accountName = $("catalogAccountName");

        accountName.textContent =
            window.Auth?.isLoggedIn?.()
                ? user?.full_name ||
                  user?.fullName ||
                  "My Account"
                : "Account";

        accountName.closest("a")?.setAttribute(
            "aria-label",
            accountName.textContent
        );
    }

    /* =========================================
       CATEGORY MAPPING
       ========================================= */

    function getCategoryType(category) {
        const name = normalizeText(category);

        if (
            name.includes("ban phim") ||
            name.includes("keyboard")
        ) {
            return "keyboard";
        }

        if (
            name.includes("chuot") ||
            name.includes("mouse") ||
            name.includes("mice")
        ) {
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
        const name = normalizeText(category);

        if (
            name.includes("ban phim") ||
            name.includes("keyboard")
        ) {
            return "Keyboards";
        }

        if (
            name.includes("chuot") ||
            name.includes("mouse") ||
            name.includes("mice")
        ) {
            return "Mice";
        }

        if (
            name.includes("tai nghe") ||
            name.includes("headset") ||
            name.includes("headphone")
        ) {
            return "Headsets";
        }

        if (
            name.includes("phu kien") ||
            name.includes("accessor")
        ) {
            return "Accessories";
        }

        return category || "Accessories";
    }

    function getLegacyIcon(category) {
        switch (getCategoryType(category)) {
            case "keyboard":
                return "\u2328\uFE0F";

            case "mouse":
                return "\uD83D\uDDB1\uFE0F";

            case "headset":
                return "\uD83C\uDFA7";

            default:
                return "\uD83D\uDD0C";
        }
    }

    /* =========================================
       PRODUCT SVG PLACEHOLDER
       ========================================= */

    function createProductIcon(category) {
        const namespace = "http://www.w3.org/2000/svg";

        const svg = document.createElementNS(
            namespace,
            "svg"
        );

        svg.setAttribute("viewBox", "0 0 120 120");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "3");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        function addPath(d) {
            const path = document.createElementNS(
                namespace,
                "path"
            );

            path.setAttribute("d", d);
            svg.appendChild(path);
        }

        function addRect(x, y, width, height, radius) {
            const rect = document.createElementNS(
                namespace,
                "rect"
            );

            rect.setAttribute("x", x);
            rect.setAttribute("y", y);
            rect.setAttribute("width", width);
            rect.setAttribute("height", height);
            rect.setAttribute("rx", radius);

            svg.appendChild(rect);
        }

        const type = getCategoryType(category);

        if (type === "keyboard") {

            addRect(8, 32, 104, 56, 8);

            for (let row = 0; row < 3; row++) {
                for (let column = 0; column < 8; column++) {

                    addRect(
                        15 + column * 12,
                        39 + row * 11,
                        8,
                        7,
                        1
                    );
                }
            }

            addRect(36, 73, 48, 8, 2);

        } else if (type === "mouse") {

            addRect(32, 12, 56, 96, 28);

            addPath("M32 46 H88");
            addPath("M60 12 V46");

            addRect(56, 23, 8, 15, 4);

        } else if (type === "headset") {

            addPath(
                "M22 67 V52 A38 38 0 0 1 98 52 V67"
            );

            addRect(17, 61, 24, 38, 9);
            addRect(79, 61, 24, 38, 9);

            addPath("M91 99 Q91 110 69 110");

        } else {

            addRect(37, 40, 46, 38, 8);

            addPath("M48 40 V20");
            addPath("M72 40 V20");
            addPath("M60 78 V100");
            addPath("M60 100 Q60 110 78 110");
        }

        return svg;
    }

    /* =========================================
       NORMALIZE PRODUCT DATA
       ========================================= */

    function mapProduct(product, categories) {

        const category = categories.find(item =>
            Number(item.category_id ?? item.id) ===
            Number(product.categoryId)
        );

        const rawCategory =
            category?.category_name ??
            category?.name ??
            `Category #${product.categoryId}`;

        const guestPrice = Number(product.guestPrice);
        const memberPrice = Number(product.memberPrice);

        const displayPrice = Number(
            product.displayPrice ?? guestPrice
        );

        return {
            id: Number(product.id),

            name: product.name || "Unnamed Product",

            description: product.description || "",

            category: getCategoryLabel(rawCategory),

            rawCategory,

            categoryId: Number(product.categoryId),

            price: guestPrice,

            memberPrice,

            displayPrice,

            stock: Math.max(
                0,
                Math.floor(Number(product.stock) || 0)
            ),

            isActive: product.isActive ?? true,

            image: product.image || "",

            icon: getLegacyIcon(rawCategory),

            source: "api"
        };
    }

    function getCurrentPrice(product) {
        return product.displayPrice;
    }

    function hasMemberPrice(product) {
        return (
            isMember() &&
            product.displayPrice === product.memberPrice
        );
    }

    function getSaving(product) {
        return Math.max(
            0,
            product.price - product.memberPrice
        );
    }

    function isAvailable(product) {
        return Boolean(
            product &&
            product.isActive &&
            product.stock > 0
        );
    }

    /* =========================================
       LOCAL CART STORAGE
       Temporary until FE05
       ========================================= */

    let cartCountVersion = 0;
    async function updateCartCount() {
        const version = ++cartCountVersion;
        try {
            const cart = await window.TechGearAPI.getCart();
            if (version === cartCountVersion) $("cartCount").textContent = cart.total_items;
        } catch { if (version === cartCountVersion) $("cartCount").textContent = "?"; }
    }

    /* =========================================
       PRODUCT ID FROM URL
       ========================================= */

    function getProductId() {

        const params = new URLSearchParams(
            window.location.search
        );

        const id = params.get("id");

        if (!id || !/^\d+$/.test(id)) {
            return null;
        }

        const productId = Number(id);

        return (
            Number.isSafeInteger(productId) &&
            productId > 0
        )
            ? productId
            : null;
    }

    /* =========================================
       PRODUCT IMAGE
       ========================================= */

    function renderProductImage(
        container,
        product,
        isMainImage = false
    ) {

        container.replaceChildren();
        container.removeAttribute("role");
        container.removeAttribute("aria-label");

        const imageNote = $("imageNote");

        if (isMainImage) {
            imageNote.hidden = true;
        }

        function showPlaceholder() {

            container.replaceChildren(
                createProductIcon(product.rawCategory)
            );

            container.setAttribute("role", "img");

            container.setAttribute(
                "aria-label",
                `${product.name} illustration`
            );

            if (isMainImage) {
                imageNote.hidden = false;
            }
        }

        if (!product.image) {
            showPlaceholder();
            return;
        }

        try {

            const normalizedUrl =
                window.TechGearAPI.normalizeImageUrl(
                    product.image
                );

            const url = new URL(
                normalizedUrl,
                "http://localhost:5262"
            );

            if (
                !["http:", "https:"].includes(url.protocol)
            ) {
                showPlaceholder();
                return;
            }

            const image = document.createElement("img");

            image.alt = product.name;

            image.loading =
                isMainImage ? "eager" : "lazy";

            image.addEventListener(
                "error",
                showPlaceholder,
                { once: true }
            );

            container.appendChild(image);

            image.src = url.href;

        } catch (error) {

            console.error("Image error:", error);

            showPlaceholder();
        }
    }

    /* =========================================
       STOCK STATUS
       ========================================= */

    function renderStockStatus(product) {

        const stockStatus = $("stockStatus");
        const imageBadge = $("imageStockBadge");

        stockStatus.className = "pd-stock";
        imageBadge.className = "pd-image-stock";

        if (!product.isActive) {

            stockStatus.textContent = "Inactive";
            imageBadge.textContent = "Inactive";

            stockStatus.classList.add("inactive");
            imageBadge.classList.add("inactive");

        } else if (product.stock <= 0) {

            stockStatus.textContent = "Out of Stock";
            imageBadge.textContent = "Out of Stock";

            stockStatus.classList.add("out-of-stock");
            imageBadge.classList.add("out-of-stock");

        } else {

            stockStatus.textContent =
                `In Stock - ${product.stock} available`;

            imageBadge.textContent = "In Stock";
        }

        $("availableQuantity").textContent =
            isAvailable(product)
                ? `${product.stock} available`
                : "Currently unavailable";
    }

    /* =========================================
       CUSTOMER PRICING
       ========================================= */

    function renderPricing(product) {

        const member = hasMemberPrice(product);

        const saving = getSaving(product);

        const guestPriceBox =
            $("guestPrice").closest(".pd-guest-price");

        $("currentPriceLabel").textContent =
            member ? "Member Price" : "Guest Price";

        $("currentPrice").textContent =
            formatPrice(getCurrentPrice(product));

        $("guestPrice").textContent =
            formatPrice(product.price);

        $("memberPrice").textContent =
            formatPrice(product.memberPrice);

        guestPriceBox.hidden =
            !member || saving <= 0;

        guestPriceBox.classList.toggle(
            "is-discounted",
            member && saving > 0
        );

        $("savingBadge").hidden = saving <= 0;

        $("savingBadge").textContent =
            member
                ? `You save ${formatPrice(saving)}`
                : `Save ${formatPrice(saving)} as a member`;

        $("memberJoinLink").hidden = member;

        if (member) {

            $("currentPriceNote").textContent =
                "Your exclusive member price is applied.";

            $("memberPriceNote").textContent =
                "Member pricing is active for your account.";

            $("subtotalLabel").textContent =
                "Member Subtotal";

            $("customerNoteText").textContent =
                "You are shopping as a member. Your exclusive member price is applied automatically.";

        } else {

            $("currentPriceNote").textContent =
                "Current price for guest shopping.";

            $("memberPriceNote").textContent =
                "Sign in as a member to access exclusive pricing.";

            $("subtotalLabel").textContent =
                "Guest Subtotal";

            $("customerNoteText").textContent =
                "Guest shopping available. No account required to purchase products.";
        }

        if (isAdmin()) {

            $("customerNoteText").textContent =
                "You are viewing this product as an administrator. Use a customer account or guest session to purchase.";
        }
    }

    /* =========================================
       PRODUCT SPECIFICATIONS
       ========================================= */

    function renderSpecifications(product) {

        $("specId").textContent = product.id;

        $("specName").textContent = product.name;

        $("specCategory").textContent =
            product.category;

        $("specStock").textContent =
            !product.isActive
                ? "Inactive"
                : product.stock > 0
                    ? `${product.stock} items in stock`
                    : "Out of Stock";

        $("specifications").hidden = false;
    }

    /* =========================================
       QUANTITY VALIDATION
       ========================================= */

    function getValidQuantity() {

        if (!isAvailable(currentProduct)) {
            return 0;
        }

        let quantity = Number(quantityInput.value);

        if (!Number.isFinite(quantity)) {
            quantity = 1;
        }

        quantity = Math.floor(quantity);

        return Math.max(
            1,
            Math.min(quantity, currentProduct.stock)
        );
    }

    function updateQuantity(correctInput = false) {

        if (!currentProduct) {
            return false;
        }

        const available = isAvailable(currentProduct);

        const quantity = Number(quantityInput.value);

        const valid =
            available &&
            quantityInput.value.trim() !== "" &&
            Number.isSafeInteger(quantity) &&
            quantity >= 1 &&
            quantity <= currentProduct.stock;

        let error = "";

        if (available && !valid) {

            if (quantity > currentProduct.stock) {

                error =
                    `Only ${currentProduct.stock} items are available.`;

            } else {

                error =
                    "Please enter a valid whole number greater than zero.";
            }
        }

        if (correctInput && available && !valid) {

            quantityInput.value = getValidQuantity();

            $("quantityError").textContent = error;

            updateQuantity(false);

            $("quantityError").textContent = error;

            return true;
        }

        $("quantityError").textContent = error;

        quantityInput.disabled = !available;

        decreaseButton.disabled =
            !available || !valid || quantity <= 1;

        increaseButton.disabled =
            !available ||
            !valid ||
            quantity >= currentProduct.stock;

        addToCartButton.disabled =
            !valid || isAdmin() || purchasePending;

        buyNowButton.disabled =
            !valid || isAdmin() || purchasePending;

        $("totalPrice").textContent = valid
            ? formatPrice(
                getCurrentPrice(currentProduct) * quantity
            )
            : formatPrice(0);

        return valid;
    }

    /* =========================================
       RENDER PRODUCT DETAILS
       ========================================= */

    function renderProductDetails(product) {

        document.title = `${product.name} | TechGear`;

        $("breadcrumbName").textContent =
            product.name;

        $("productCategory").textContent =
            product.category;

        $("productName").textContent =
            product.name;

        $("productSku").textContent =
            `Product ID: ${product.id}`;

        $("productDescription").textContent =
            product.description ||
            "No description available.";

        renderProductImage(
            $("productImage"),
            product,
            true
        );

        renderStockStatus(product);

        renderPricing(product);

        const available = isAvailable(product);

        quantityInput.min = available ? 1 : 0;

        quantityInput.max = product.stock;

        quantityInput.value = available ? 1 : 0;

        addToCartButton.querySelector("span").textContent =
            !product.isActive
                ? "Unavailable"
                : available
                    ? "Add to Cart"
                    : "Out of Stock";

        $("productDetails").hidden = false;

        renderSpecifications(product);

        updateQuantity();
    }

    /* =========================================
       CART FEEDBACK
       ========================================= */

    function showMessage(message, type) {

        const messageBox = $("cartMessage");

        messageBox.textContent = message;

        messageBox.className =
            `pd-message ${type || ""}`.trim();

        $("viewCartLink").hidden =
            type !== "success";
    }

    /* =========================================
       ADD TO CART
       ========================================= */

    let purchasePending = false;
    async function addToCart(redirectToCart = false) {
        if (purchasePending || !currentProduct || isAdmin() || !updateQuantity()) return;
        purchasePending = true;
        addToCartButton.disabled = buyNowButton.disabled = true;
        try {
            const quantity = Number(quantityInput.value);
            await window.TechGearAPI.addCartItem(currentProduct.id, quantity);
            await updateCartCount();
            showMessage(`${quantity} item(s) added to your cart successfully.`, "success");
            if (redirectToCart) window.location.href = "cart.html";
        } catch (error) {
            showMessage(error.status === 401 ? "Please sign in again." : error.message, "error");
        } finally {
            purchasePending = false;
            updateQuantity();
        }
    }

    /* =========================================
       RELATED PRODUCT CARD
       ========================================= */

    function createRelatedCard(product) {

        const card = createElement(
            "article",
            "pd-related-card"
        );

        const imageBox = createElement(
            "a",
            "pd-related-image"
        );

        const detailsUrl =
            `product-details.html?id=${encodeURIComponent(product.id)}&source=api`;

        imageBox.href = detailsUrl;

        imageBox.setAttribute(
            "aria-label",
            `View ${product.name}`
        );

        renderProductImage(imageBox, product);

        const body = createElement(
            "div",
            "pd-related-body"
        );

        const category = createElement(
            "p",
            "",
            product.category
        );

        const name = createElement(
            "h3",
            "",
            product.name
        );

        const priceLabel = createElement(
            "p",
            "",
            hasMemberPrice(product)
                ? "Member Price"
                : "Guest Price"
        );

        const price = createElement(
            "strong",
            "",
            formatPrice(getCurrentPrice(product))
        );

        body.append(
            category,
            name,
            priceLabel,
            price
        );

        const saving = getSaving(product);

        if (
            hasMemberPrice(product) &&
            saving > 0
        ) {

            const originalPrice = createElement(
                "del",
                "pd-related-original-price",
                formatPrice(product.price)
            );

            const savingText = createElement(
                "span",
                "pd-related-saving",
                `You save ${formatPrice(saving)}`
            );

            body.append(
                originalPrice,
                savingText
            );
        }

        const stock = createElement(
            "p",
            "",
            product.stock > 0
                ? "In Stock"
                : "Out of Stock"
        );

        stock.style.color =
            product.stock > 0
                ? "#15803d"
                : "#dc2626";

        const link = createElement(
            "a",
            "",
            "View Details"
        );

        link.href = detailsUrl;

        body.append(stock, link);

        card.append(imageBox, body);

        return card;
    }

    /* =========================================
       RELATED PRODUCTS
       ========================================= */

    function renderRelatedProducts(product) {

        const container = $("relatedProducts");

        const availableProducts =
            detailProducts.filter(item =>
                item.id !== product.id &&
                item.isActive
            );

        const sameCategory =
            availableProducts.filter(item =>
                item.categoryId === product.categoryId
            );

        const otherProducts =
            availableProducts.filter(item =>
                item.categoryId !== product.categoryId
            );

        const relatedProducts =
            sameCategory.length > 0
                ? sameCategory.slice(0, 4)
                : otherProducts.slice(0, 4);

        $("relatedHeading").textContent =
            sameCategory.length > 0
                ? "Related Products"
                : "Explore More Products";

        $("relatedDescription").textContent =
            sameCategory.length > 0
                ? "Discover more products in this category."
                : "Explore more accessories for your setup.";

        container.replaceChildren();

        relatedProducts.forEach(item => {

            container.appendChild(
                createRelatedCard(item)
            );
        });

        $("relatedSection").hidden =
            relatedProducts.length === 0;
    }

    /* =========================================
       PAGE STATES
       ========================================= */

    function setPageState(state) {

        $("loadingState").hidden =
            state !== "loading";

        $("notFound").hidden =
            state !== "not-found";

        $("errorState").hidden =
            state !== "error";

        $("productDetails").hidden =
            state !== "ready";

        $("specifications").hidden =
            state !== "ready";

        $("relatedSection").hidden = true;
    }

    function showNotFound() {

        currentProduct = null;

        document.title =
            "Product Not Found | TechGear";

        $("breadcrumbName").textContent =
            "Product Not Found";

        setPageState("not-found");
    }

    function showError() {

        currentProduct = null;

        document.title =
            "Unable to Load Product | TechGear";

        $("breadcrumbName").textContent =
            "Product Details";

        setPageState("error");
    }

    /* =========================================
       LOAD PRODUCT DATA
       ========================================= */

    async function loadProduct() {

        const version = ++requestVersion;

        currentProduct = null;
        detailProducts = [];

        updateAccountName();
        updateCartCount();

        showMessage("", "");

        const productId = getProductId();

        const params = new URLSearchParams(
            window.location.search
        );

        if (
            !productId ||
            params.get("source") === "fallback"
        ) {

            showNotFound();
            return;
        }

        setPageState("loading");

        $("breadcrumbName").textContent =
            "Loading...";

        try {

            const [products, categories] =
                await Promise.all([

                    window.TechGearAPI.getProducts(),

                    window.TechGearAPI.getCategories()
                ]);

            if (version !== requestVersion) {
                return;
            }

            if (
                !Array.isArray(products) ||
                !Array.isArray(categories)
            ) {
                throw new Error(
                    "Invalid API response."
                );
            }

            detailProducts = products
                .map(product =>
                    mapProduct(product, categories)
                )
                .filter(product =>
                    product.isActive || isAdmin()
                );

            currentProduct = detailProducts.find(
                product => product.id === productId
            );

            if (!currentProduct) {

                showNotFound();
                return;
            }

            setPageState("ready");

            renderProductDetails(currentProduct);

            renderRelatedProducts(currentProduct);

        } catch (error) {

            if (version !== requestVersion) {
                return;
            }

            console.error(
                "Product loading error:",
                error
            );

            showError();
        }
    }

    /* =========================================
       QUANTITY EVENTS
       ========================================= */

    decreaseButton.addEventListener(
        "click",
        () => {

            quantityInput.value =
                getValidQuantity() - 1;

            updateQuantity(true);

            showMessage("", "");
        }
    );

    increaseButton.addEventListener(
        "click",
        () => {

            quantityInput.value =
                getValidQuantity() + 1;

            updateQuantity(true);

            showMessage("", "");
        }
    );

    quantityInput.addEventListener(
        "input",
        () => {

            updateQuantity(false);

            showMessage("", "");
        }
    );

    quantityInput.addEventListener(
        "change",
        () => updateQuantity(true)
    );

    /* =========================================
       PURCHASE EVENTS
       ========================================= */

    addToCartButton.addEventListener(
        "click",
        () => addToCart(false)
    );

    buyNowButton.addEventListener(
        "click",
        () => addToCart(true)
    );

    /* =========================================
       SEARCH FORM
       ========================================= */

    $("detailSearchForm").addEventListener(
        "submit",
        event => {

            event.preventDefault();

            const keyword =
                $("detailSearchInput").value.trim();

            window.location.href = keyword

                ? `products.html?search=${encodeURIComponent(keyword)}`

                : "products.html";
        }
    );

    /* =========================================
       MOBILE NAVIGATION
       ========================================= */

    const menuToggle = $("menuToggle");
    const navigation = $("catalogNav");

    function closeMenu() {

        navigation.classList.remove("is-open");

        menuToggle.setAttribute(
            "aria-expanded",
            "false"
        );

        menuToggle.setAttribute(
            "aria-label",
            "Open navigation"
        );
    }

    menuToggle.addEventListener(
        "click",
        () => {

            const isOpen =
                navigation.classList.toggle("is-open");

            menuToggle.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

            menuToggle.setAttribute(
                "aria-label",
                isOpen
                    ? "Close navigation"
                    : "Open navigation"
            );
        }
    );

    navigation.querySelectorAll("a").forEach(link => {

        link.addEventListener(
            "click",
            closeMenu
        );
    });

    document.addEventListener(
        "keydown",
        event => {

            if (event.key === "Escape") {
                closeMenu();
            }
        }
    );

    /* =========================================
       RETRY BUTTON
       ========================================= */

    $("retryProduct").addEventListener(
        "click",
        loadProduct
    );

    /* =========================================
       AUTH AND STORAGE EVENTS
       ========================================= */

    window.addEventListener(
        "storage",
        event => {

            if (
                event.key === CART_STORAGE_KEY
            ) {
                updateCartCount();
            }

            if (
                event.key === "techgear_token" ||
                event.key === "techgear_user" ||
                event.key === null
            ) {

                loadProduct();
            }
        }
    );

    window.addEventListener(
        "authChanged",
        loadProduct
    );

    window.addEventListener(
        "pageshow",
        event => {

            updateCartCount();

            if (event.persisted) {
                loadProduct();
            }
        }
    );

    /* =========================================
       INITIALIZE
       ========================================= */

    function initialize() {

        $("detailYear").textContent =
            new Date().getFullYear();

        updateAccountName();

        updateCartCount();

        loadProduct();
    }

    initialize();

})();
// ==========================================
// STICKY PURCHASE BAR
// ==========================================

(() => {
    "use strict";

    function initializeStickyPurchase() {
        const stickyBar = document.getElementById(
            "stickyPurchaseBar"
        );

        const stickyName = document.getElementById(
            "stickyProductName"
        );

        const stickyPrice = document.getElementById(
            "stickyProductPrice"
        );

        const stickyBuyNow = document.getElementById(
            "stickyBuyNow"
        );

        const stickyAddToCart = document.getElementById(
            "stickyAddToCart"
        );

        const productName = document.getElementById(
            "productName"
        );

        const currentPrice = document.getElementById(
            "currentPrice"
        );

        const totalPrice = document.getElementById(
            "totalPrice"
        );

        const productDetails = document.getElementById(
            "productDetails"
        );

        const buyNow = document.getElementById(
            "buyNow"
        );

        const addToCart = document.getElementById(
            "addToCart"
        );

        if (
            !stickyBar ||
            !stickyName ||
            !stickyPrice ||
            !stickyBuyNow ||
            !stickyAddToCart ||
            !productName ||
            !currentPrice ||
            !productDetails ||
            !buyNow ||
            !addToCart
        ) {
            console.warn(
                "Sticky purchase bar: Missing elements."
            );

            return;
        }

        const originalPadding =
            document.body.style.paddingBottom;

        // Synchronize product information.

        function synchronizeProduct() {
            stickyName.textContent =
                productName.textContent.trim();

            stickyPrice.textContent =
                totalPrice?.textContent.trim() ||
                currentPrice.textContent.trim();

            stickyBuyNow.disabled = buyNow.disabled;

            stickyAddToCart.disabled =
                addToCart.disabled;
        }

        // Show the bar after scrolling past
        // the original purchase buttons.

        function updateVisibility() {
            const buttonPosition =
                buyNow.getBoundingClientRect();

            const header = document.querySelector(
                ".catalog-header-wrapper"
            );

            const headerBottom = header
                ? Math.max(
                    0,
                    header.getBoundingClientRect().bottom
                )
                : 0;

            const productLoaded =
                !productDetails.hidden &&
                productDetails.getClientRects().length > 0 &&
                productName.textContent.trim() !== "";

            const shouldShow =
                productLoaded &&
                buttonPosition.bottom <= headerBottom;

            stickyBar.hidden = !shouldShow;

            document.body.style.paddingBottom =
                shouldShow
                    ? `${stickyBar.offsetHeight + 35}px`
                    : originalPadding;
        }

        function updateStickyBar() {
            synchronizeProduct();
            updateVisibility();
        }

        // Reuse the original Buy Now function.

        stickyBuyNow.addEventListener("click", () => {
            if (!buyNow.disabled) {
                buyNow.click();
            }
        });

        // Reuse the original Add to Cart function.

        stickyAddToCart.addEventListener("click", () => {
            if (!addToCart.disabled) {
                addToCart.click();

                const message = document.getElementById(
                    "cartMessage"
                );

                if (message && !message.hidden) {
                    message.scrollIntoView({
                        behavior: "smooth",
                        block: "center"
                    });
                }
            }
        });

        // Monitor dynamic product information.

        const observer = new MutationObserver(
            updateStickyBar
        );

        const observedElements = [
            productName,
            currentPrice,
            totalPrice,
            productDetails,
            buyNow,
            addToCart
        ].filter(Boolean);

        observedElements.forEach(element => {
            observer.observe(element, {
                attributes: true,
                attributeFilter: [
                    "hidden",
                    "disabled",
                    "class"
                ],
                childList: true,
                characterData: true,
                subtree: true
            });
        });

        window.addEventListener(
            "scroll",
            updateVisibility,
            { passive: true }
        );

        window.addEventListener(
            "resize",
            updateStickyBar
        );

        window.addEventListener(
            "pageshow",
            updateStickyBar
        );

        window.addEventListener(
            "load",
            updateStickyBar
        );

        updateStickyBar();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeStickyPurchase
        );
    } else {
        initializeStickyPurchase();
    }

})();