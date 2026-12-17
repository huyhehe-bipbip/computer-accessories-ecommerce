"use strict";

(() => {
    const API_BASE_URL = "http://localhost:5262/api";
    const PAGE_SIZE = 20;

    let products = [];
    let categories = [];
    let currentPage = 1;
    let isLoading = false;
    let loadFailed = false;
    let requestVersion = 0;

    const failedImages = new Set();

    const filters = {
        keyword: "",
        category: "all",
        minPrice: 0,
        maxPrice: Infinity,
        inStock: false,
        sort: "default"
    };

    const $ = id => document.getElementById(id);

    const productGrid = $("productGrid");
    const productCount = $("productCount");
    const pagination = $("productPagination");
    const categoryGroup = $("categoryFilters");
    const categoryShortcuts = $("categoryShortcuts");

    const searchInput = $("searchInput");
    const minPriceInput = $("minPrice");
    const maxPriceInput = $("maxPrice");
    const inStockOnly = $("inStockOnly");
    const sortProducts = $("sortProducts");

    // ==========================================
    // 1. UTILITIES
    // ==========================================

    function createElement(tag, className = "", text = "") {
        const element = document.createElement(tag);

        if (className) element.className = className;
        if (text !== "") element.textContent = text;

        return element;
    }

    function formatPrice(value) {
        return new Intl.NumberFormat("vi-VN", {
            style: "currency",
            currency: "VND"
        }).format(value);
    }

    function normalizeText(value) {
        return String(value ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .trim();
    }

    function getCategoryKey(value) {
        const text = normalizeText(value);

        if (
            text.includes("ban phim") ||
            text.includes("keyboard")
        ) return "keyboards";

        if (
            text.includes("chuot") ||
            text.includes("mouse") ||
            text.includes("mice")
        ) return "mice";

        if (
            text.includes("tai nghe") ||
            text.includes("headset") ||
            text.includes("headphone")
        ) return "headsets";

        if (
            text.includes("phu kien") ||
            text.includes("accessor")
        ) return "accessories";

        if (
            text.includes("man hinh") ||
            text.includes("monitor")
        ) return "monitors";

        if (
            text.includes("tay cam") ||
            text.includes("controller") ||
            text.includes("gamepad")
        ) return "controllers";

        return text;
    }

    function getCategoryLabel(value) {
        const labels = {
            keyboards: "Keyboards",
            mice: "Gaming Mice",
            headsets: "Headsets",
            accessories: "Accessories",
            monitors: "Monitors",
            controllers: "Controllers"
        };

        return labels[getCategoryKey(value)] ||
            value ||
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

    // ==========================================
    // 2. AUTHENTICATION
    // ==========================================

    function isAdminUser() {
        return Boolean(window.Auth?.isAdmin?.());
    }

    function isMemberUser() {
        const user = window.Auth?.getUser?.();

        return Boolean(
            window.Auth?.isLoggedIn?.() &&
            String(user?.role || "").toLowerCase() === "member"
        );
    }

    function updateAccountName() {
        const element = $("catalogAccountName");
        const user = window.Auth?.getUser?.();

        const name = window.Auth?.isLoggedIn?.()
            ? user?.full_name || user?.fullName || "My Account"
            : "Account";

        element.textContent = name;

        element.closest("a")?.setAttribute(
            "aria-label",
            name
        );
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

    // ==========================================
    // 3. CATEGORY ICONS
    // ==========================================

    function createCategoryIcon(category) {
        const namespace = "http://www.w3.org/2000/svg";

        const svg = document.createElementNS(
            namespace,
            "svg"
        );

        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", "40");
        svg.setAttribute("height", "40");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.5");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        const icons = {
            all: [
                "M3 3h7v7H3z",
                "M14 3h7v7h-7z",
                "M3 14h7v7H3z",
                "M14 14h7v7h-7z"
            ],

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
                "M9 2v4M15 2v4",
                "M7 6h10v4a5 5 0 0 1-10 0z",
                "M12 15v3a4 4 0 0 0 4 4h4"
            ],

            monitors: [
                "M3 3h18v14H3z",
                "M12 17v4",
                "M8 21h8"
            ],

            controllers: [
                "M6 7h12a4 4 0 0 1 4 4l1 6a3 3 0 0 1-5 3l-4-4h-4l-4 4a3 3 0 0 1-5-3l1-6a4 4 0 0 1 4-4z",
                "M7 10v4M5 12h4",
                "M16 11h.01M19 13h.01"
            ],

            default: [
                "M3 7l9-5 9 5-9 5z",
                "M3 7v10l9 5 9-5V7",
                "M12 12v10"
            ]
        };

        const paths =
            icons[getCategoryKey(category)] ||
            icons.default;

        paths.forEach(value => {
            const path = document.createElementNS(
                namespace,
                "path"
            );

            path.setAttribute("d", value);
            svg.appendChild(path);
        });

        return svg;
    }

    // ==========================================
    // 4. PRODUCT IMAGES
    // ==========================================

    function showImagePlaceholder(container, category) {
        container.classList.add("is-placeholder");

        container.replaceChildren(
            createCategoryIcon(category)
        );
    }

    function renderProductImage(container, product) {
        container.replaceChildren();
        container.classList.remove("is-placeholder");

        const url = window.TechGearAPI.normalizeImageUrl(
            product.image
        );

        if (
            !url ||
            !/^https?:\/\//i.test(url) ||
            failedImages.has(url)
        ) {
            showImagePlaceholder(
                container,
                product.category
            );

            return;
        }

        const image = document.createElement("img");

        image.alt = product.name;
        image.loading = "lazy";
        image.decoding = "async";

        image.addEventListener("error", () => {
            failedImages.add(url);

            if (container.contains(image)) {
                showImagePlaceholder(
                    container,
                    product.category
                );
            }
        }, { once: true });

        container.appendChild(image);
        image.src = url;
    }

    // ==========================================
    // 5. DYNAMIC CATEGORY FILTERS
    // ==========================================

    function buildCategoryFilters() {
        categoryGroup.replaceChildren();

        categoryGroup.appendChild(
            createElement("h3", "", "Categories")
        );

        const options = [
            { id: "all", name: "All Products" },
            ...categories
        ];

        options.forEach(category => {
            const label = createElement("label");
            const input = createElement("input");

            input.type = "radio";
            input.name = "category";
            input.value = String(category.id);

            input.checked =
                filters.category === String(category.id);

            label.append(
                input,
                document.createTextNode(
                    getCategoryLabel(category.name)
                )
            );

            categoryGroup.appendChild(label);
        });
    }

    function buildCategoryShortcuts() {
        categoryShortcuts.replaceChildren();

        const options = [
            { id: "all", name: "All Products" },
            ...categories
        ];

        options.forEach(category => {
            const id = String(category.id);

            const link = createElement(
                "a",
                "catalog-category-card"
            );

            link.href = id === "all"
                ? "products.html"
                : `products.html?category=${encodeURIComponent(id)}`;

            const imageBox = createElement(
                "div",
                "catalog-category-image"
            );

            imageBox.appendChild(
                createCategoryIcon(
                    id === "all" ? "all" : category.name
                )
            );

            const name = createElement(
                "span",
                "",
                getCategoryLabel(category.name)
            );

            if (filters.category === id) {
                link.classList.add("active", "is-active");
                link.setAttribute("aria-current", "true");
            }

            link.addEventListener("click", event => {
                if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    event.altKey
                ) return;

                event.preventDefault();

                filters.category = id;

                buildCategoryFilters();
                applyFilters();

                $("catalogCollection").scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });

            link.append(imageBox, name);
            categoryShortcuts.appendChild(link);
        });
    }

    // ==========================================
    // 6. ADMIN IMAGE UPLOAD
    // ==========================================

    function createAdminImageEditor(product, imageBox) {
        const container = createElement(
            "div",
            "admin-image-editor"
        );

        const label = createElement(
            "label",
            "",
            "Change Product Image"
        );

        const input = createElement(
            "input",
            "admin-image-input"
        );

        input.type = "file";
        input.accept = "image/jpeg,image/png,image/webp";
        input.id = `product-image-${product.id}`;

        label.htmlFor = input.id;

        const button = createElement(
            "button",
            "admin-upload-button",
            "Upload Image"
        );

        button.type = "button";

        const status = createElement(
            "p",
            "admin-upload-status"
        );

        status.setAttribute("aria-live", "polite");

        function showStatus(message, success = false) {
            status.textContent = message;
            status.style.color = success
                ? "#15803d"
                : "#b91c1c";
        }

        button.addEventListener("click", async () => {
            const token = window.Auth?.getToken?.();
            const file = input.files[0];

            if (!isAdminUser() || !token) {
                showStatus("Administrator access is required.");
                return;
            }

            if (!file) {
                showStatus("Please select an image.");
                return;
            }

            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(file.type)) {
                showStatus("Only JPG, PNG and WEBP are supported.");
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                showStatus("Maximum image size is 5 MB.");
                return;
            }

            const formData = new FormData();
            formData.append("image", file);

            button.disabled = true;
            button.textContent = "Uploading...";
            status.textContent = "";

            try {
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

                const imageUrl =
                    result?.image_url ||
                    result?.imageUrl ||
                    result?.url;

                if (!imageUrl) {
                    throw new Error(
                        "The server did not return an image URL."
                    );
                }

                product.image = imageUrl;

                failedImages.delete(
                    window.TechGearAPI.normalizeImageUrl(imageUrl)
                );

                renderProductImage(imageBox, product);

                input.value = "";

                showStatus(
                    "Product image updated successfully.",
                    true
                );

            } catch (error) {
                showStatus(error.message);

            } finally {
                button.disabled = false;
                button.textContent = "Upload Image";
            }
        });

        container.append(
            label,
            input,
            button,
            status
        );

        return container;
    }

    // ==========================================
    // 7. PRODUCT CARD
    // ==========================================

    function createProductCard(product) {
        const card = createElement(
            "article",
            "catalog-product-card"
        );

        const detailsUrl =
            `product-details.html?id=${encodeURIComponent(product.id)}&source=api`;

        const imageBox = createElement(
            "a",
            "catalog-product-image"
        );

        imageBox.href = detailsUrl;

        imageBox.setAttribute(
            "aria-label",
            `View ${product.name}`
        );

        renderProductImage(imageBox, product);

        const available =
            product.isActive && product.stock > 0;

        const memberPricing =
            isMemberUser() &&
            product.memberPrice !== null &&
            product.price === product.memberPrice;

        const saving = product.memberPrice !== null
            ? Math.max(
                0,
                product.guestPrice - product.memberPrice
            )
            : 0;

        const discountPercent =
            product.guestPrice > 0
                ? Math.round(
                    saving / product.guestPrice * 100
                )
                : 0;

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

        const body = createElement(
            "div",
            "catalog-product-body"
        );

        const category = createElement(
            "p",
            "catalog-product-category",
            getCategoryLabel(product.category)
        );

        const name = createElement(
            "h3",
            "catalog-product-name"
        );

        const nameLink = createElement(
            "a",
            "",
            product.name
        );

        nameLink.href = detailsUrl;
        nameLink.style.color = "inherit";
        nameLink.style.textDecoration = "none";

        name.appendChild(nameLink);

        const priceLabel = createElement(
            "span",
            "catalog-price-label",
            memberPricing ? "Member Price" : "Guest Price"
        );

        const price = createElement(
            "p",
            "catalog-product-price",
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
            body.appendChild(
                createElement(
                    "p",
                    "catalog-original-price",
                    formatPrice(product.guestPrice)
                )
            );
        }

        body.appendChild(price);

        // Show member benefits to both Guest and Member.

        if (saving > 0) {
            const memberBox = createElement(
                "div",
                "catalog-member-saving"
            );

            if (memberPricing) {
                memberBox.textContent =
                    `You save ${formatPrice(saving)} (${discountPercent}%)`;

            } else {
                const memberPrice = createElement(
                    "strong",
                    "",
                    `Member: ${formatPrice(product.memberPrice)}`
                );

                const memberSaving = createElement(
                    "span",
                    "",
                    `Save ${formatPrice(saving)}`
                );

                memberSaving.style.display = "block";

                memberBox.append(
                    memberPrice,
                    memberSaving
                );
            }

            body.appendChild(memberBox);
        }

        const stock = createElement(
            "p",
            "catalog-product-stock",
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

        const detailsButton = createElement(
            "a",
            "catalog-details-btn",
            "View Details"
        );

        detailsButton.href = detailsUrl;

        body.append(
            stock,
            detailsButton
        );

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

    // ==========================================
    // 8. PAGINATION
    // ==========================================

    function renderPagination(totalPages) {
        pagination.replaceChildren();
        pagination.hidden = totalPages <= 1;

        if (totalPages <= 1) return;

        function addButton(label, page, disabled = false) {
            const button = createElement(
                "button",
                "pagination-btn",
                label
            );

            button.type = "button";
            button.disabled = disabled;

            if (
                page === currentPage &&
                label === String(page)
            ) {
                button.classList.add("active", "is-active");
                button.setAttribute("aria-current", "page");
            }

            button.addEventListener("click", () => {
                currentPage = page;

                applyFilters(false);

                $("catalogCollection").scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });

            pagination.appendChild(button);
        }

        addButton(
            "Previous",
            currentPage - 1,
            currentPage === 1
        );

        const pages = new Set([
            1,
            totalPages
        ]);

        for (
            let page = currentPage - 2;
            page <= currentPage + 2;
            page++
        ) {
            if (page >= 1 && page <= totalPages) {
                pages.add(page);
            }
        }

        const sortedPages = [...pages].sort(
            (a, b) => a - b
        );

        let previousPage = 0;

        sortedPages.forEach(page => {
            if (page - previousPage > 1) {
                pagination.appendChild(
                    createElement(
                        "span",
                        "pagination-ellipsis",
                        "..."
                    )
                );
            }

            addButton(String(page), page);
            previousPage = page;
        });

        addButton(
            "Next",
            currentPage + 1,
            currentPage === totalPages
        );
    }

    function renderProducts(list) {
        productGrid.replaceChildren();

        const count = list.length;

        const totalPages = Math.max(
            1,
            Math.ceil(count / PAGE_SIZE)
        );

        currentPage = Math.min(
            Math.max(currentPage, 1),
            totalPages
        );

        const start = (currentPage - 1) * PAGE_SIZE;
        const end = Math.min(start + PAGE_SIZE, count);

        productCount.textContent = count === 0
            ? "Showing 0 products"
            : `Showing ${start + 1}-${end} of ${count} products`;

        $("loadingState").hidden = true;
        $("errorState").hidden = true;
        $("emptyState").hidden = count !== 0;

        const fragment = document.createDocumentFragment();

        list.slice(start, end).forEach(product => {
            fragment.appendChild(
                createProductCard(product)
            );
        });

        productGrid.appendChild(fragment);

        renderPagination(totalPages);
    }

    // ==========================================
    // 9. ACTIVE FILTER CHIPS
    // ==========================================

    function renderActiveFilters() {
        const container = $("activeFilters");

        container.replaceChildren();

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

            const button = createElement(
                "button",
                "",
                "×"
            );

            button.type = "button";

            button.setAttribute(
                "aria-label",
                `Remove filter: ${text}`
            );

            button.addEventListener("click", () => {
                removeFilter();
                applyFilters();
            });

            chip.append(label, button);
            container.appendChild(chip);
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

                $("filterError").textContent = "";
            });
        }

        if (filters.inStock) {
            addChip("In Stock", () => {
                filters.inStock = false;
                inStockOnly.checked = false;
            });
        }

        container.hidden =
            container.children.length === 0;
    }

    // ==========================================
    // 10. URL PARAMETERS
    // ==========================================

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

        if (currentPage > 1) {
            params.set("page", currentPage);
        }

        const query = params.toString();

        history.replaceState(
            null,
            "",
            location.pathname + (query ? `?${query}` : "")
        );
    }

    function readUrlParameters() {
        const params = new URLSearchParams(location.search);

        filters.keyword =
            params.get("search")?.trim() || "";

        const categoryValue =
            params.get("category") || "all";

        const matchedCategory = categories.find(item =>
            String(item.id) === categoryValue ||
            normalizeText(item.name) === normalizeText(categoryValue) ||
            getCategoryKey(item.name) === getCategoryKey(categoryValue)
        );

        filters.category = categoryValue === "all"
            ? "all"
            : matchedCategory
                ? String(matchedCategory.id)
                : getCategoryKey(categoryValue);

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

        const page = Number(params.get("page") || 1);

        currentPage =
            Number.isSafeInteger(page) && page > 0
                ? page
                : 1;

        searchInput.value = filters.keyword;

        minPriceInput.value =
            filters.minPrice > 0
                ? filters.minPrice
                : "";

        maxPriceInput.value =
            filters.maxPrice !== Infinity
                ? filters.maxPrice
                : "";

        inStockOnly.checked = filters.inStock;
        sortProducts.value = filters.sort;
    }

    // ==========================================
    // 11. FILTERING AND SORTING
    // ==========================================

    function applyFilters(resetPage = true) {
        if (resetPage) currentPage = 1;

        if (isLoading || loadFailed) {
            updateUrlParameters();
            return;
        }

        const keyword = normalizeText(filters.keyword);

        const result = products.filter(product => {
            const searchableText = normalizeText([
                product.name,
                product.description,
                product.category,
                getCategoryLabel(product.category)
            ].join(" "));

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
                result.sort((a, b) =>
                    Number(a.id) - Number(b.id)
                );
        }

        renderProducts(result);
        renderActiveFilters();
        buildCategoryShortcuts();
        updateUrlParameters();
    }

    function applyPriceFilter() {
        const min = minPriceInput.value === ""
            ? 0
            : Number(minPriceInput.value);

        const max = maxPriceInput.value === ""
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
            $("filterError").textContent =
                "Please enter valid non-negative prices.";

            return;
        }

        if (min > max) {
            $("filterError").textContent =
                "Minimum price cannot exceed maximum price.";

            return;
        }

        $("filterError").textContent = "";

        filters.minPrice = min;
        filters.maxPrice = max;
        filters.inStock = inStockOnly.checked;

        applyFilters();
    }

    function resetFilters() {
        Object.assign(filters, {
            keyword: "",
            category: "all",
            minPrice: 0,
            maxPrice: Infinity,
            inStock: false,
            sort: "default"
        });

        currentPage = 1;

        searchInput.value = "";
        minPriceInput.value = "";
        maxPriceInput.value = "";

        inStockOnly.checked = false;
        sortProducts.value = "default";

        $("filterError").textContent = "";

        buildCategoryFilters();
        buildCategoryShortcuts();

        applyFilters();
    }

    // ==========================================
    // 12. BACKEND API
    // ==========================================

    async function loadProducts() {
        const currentRequest = ++requestVersion;

        isLoading = true;
        loadFailed = false;

        productGrid.replaceChildren();

        pagination.hidden = true;

        productCount.textContent = "Loading products...";

        $("dataStatus").textContent = "";
        $("loadingState").hidden = false;
        $("emptyState").hidden = true;
        $("errorState").hidden = true;
        $("activeFilters").hidden = true;

        try {
            if (!window.TechGearAPI) {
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

            categories = apiCategories.map(category => ({
                id: category.category_id ?? category.id,

                name:
                    category.category_name ??
                    category.name ??
                    "Uncategorized"

            })).filter(category =>
                category.id !== null &&
                category.id !== undefined
            );

            const categoryMap = new Map(
                categories.map(category => [
                    String(category.id),
                    category.name
                ])
            );

            products = apiProducts.map(product => {
                const price = Number(
                    product.displayPrice ?? product.guestPrice
                );

                const guestPrice = Number(
                    product.guestPrice ?? price
                );

                const memberPrice = product.memberPrice == null
                    ? null
                    : Number(product.memberPrice);

                if (
                    !Number.isFinite(price) ||
                    price < 0 ||
                    !Number.isFinite(guestPrice) ||
                    guestPrice < 0 ||
                    (
                        memberPrice !== null &&
                        (
                            !Number.isFinite(memberPrice) ||
                            memberPrice < 0
                        )
                    )
                ) {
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

                    category:
                        categoryMap.get(
                            String(product.categoryId)
                        ) || "Uncategorized",

                    price,
                    guestPrice,
                    memberPrice,

                    stock: Math.max(
                        0,
                        Math.floor(Number(product.stock) || 0)
                    ),

                    isActive:
                        (product.isActive ?? product.is_active) !== false
                };
            });

            if (!isAdminUser()) {
                products = products.filter(
                    product => product.isActive
                );
            }

            readUrlParameters();

            buildCategoryFilters();
            buildCategoryShortcuts();

            isLoading = false;

            $("loadingState").hidden = true;

            applyFilters(false);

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

            pagination.hidden = true;

            $("loadingState").hidden = true;
            $("emptyState").hidden = true;
            $("errorState").hidden = false;
            $("dataStatus").textContent = "";
        }
    }

    // ==========================================
    // 13. MOBILE NAVIGATION
    // ==========================================

    function initializeNavigation() {
        const menuToggle = $("menuToggle");
        const catalogNav = $("catalogNav");

        function closeMenu() {
            catalogNav.classList.remove("is-open");

            menuToggle.setAttribute(
                "aria-expanded",
                "false"
            );

            menuToggle.setAttribute(
                "aria-label",
                "Open navigation"
            );
        }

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
                isOpen
                    ? "Close navigation"
                    : "Open navigation"
            );
        });

        catalogNav.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", closeMenu);
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeMenu();
            }
        });
    }

    // ==========================================
    // 14. BACK TO TOP
    // ==========================================

    function initializeBackToTop() {
        const button = $("backToTop");

        function updateVisibility() {
            button.hidden = window.scrollY < 500;
        }

        window.addEventListener(
            "scroll",
            updateVisibility,
            { passive: true }
        );

        button.addEventListener("click", () => {
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        });

        updateVisibility();
    }

    // ==========================================
    // 15. EVENT LISTENERS
    // ==========================================

    function initializeEvents() {
        $("searchForm").addEventListener(
            "submit",
            event => {
                event.preventDefault();

                filters.keyword =
                    searchInput.value.trim();

                applyFilters();
            }
        );

        let searchTimer;

        searchInput.addEventListener("input", () => {
            filters.keyword = searchInput.value.trim();

            clearTimeout(searchTimer);

            searchTimer = setTimeout(() => {
                applyFilters();
            }, 180);
        });

        categoryGroup.addEventListener("change", event => {
            if (
                event.target.matches(
                    'input[name="category"]'
                )
            ) {
                filters.category = event.target.value;

                applyFilters();
            }
        });

        $("applyFilters").addEventListener(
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

        inStockOnly.addEventListener("change", () => {
            filters.inStock = inStockOnly.checked;
            applyFilters();
        });

        sortProducts.addEventListener("change", () => {
            filters.sort = sortProducts.value;
            applyFilters();
        });

        $("resetFilters").addEventListener(
            "click",
            resetFilters
        );

        $("clearEmptyFilters").addEventListener(
            "click",
            resetFilters
        );

        $("retryProducts").addEventListener("click", () => {
            failedImages.clear();
            loadProducts();
        });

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
    }

    // ==========================================
    // 16. INITIALIZE
    // ==========================================

    function initialize() {
        updateAccountName();
        updateCartCount();

        $("current-year").textContent =
            new Date().getFullYear();

        readUrlParameters();

        initializeEvents();
        initializeNavigation();
        initializeBackToTop();

        loadProducts();
    }

    document.addEventListener(
        "DOMContentLoaded",
        initialize
    );

})();
