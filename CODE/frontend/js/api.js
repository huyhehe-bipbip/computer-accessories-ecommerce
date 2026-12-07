"use strict";

const TechGearAPI = (() => {
    const BASE_URL = "http://localhost:5262/api";
    const IMAGE_BASE_URL = "http://localhost:5262";

    // =========================================
    // AUTHENTICATION TOKEN
    // =========================================

    function getToken() {
        return localStorage.getItem("techgear_token");
    }

    // =========================================
    // API REQUEST
    // =========================================

    async function request(endpoint, options = {}) {
        const headers = new Headers(options.headers || {});

        headers.set("Accept", "application/json");

        const token = getToken();

        if (token && !headers.has("Authorization")) {
            headers.set(
                "Authorization",
                `Bearer ${token}`
            );
        }

        if (
            options.body !== undefined &&
            !(options.body instanceof FormData)
        ) {
            headers.set(
                "Content-Type",
                "application/json"
            );
        }

        const response = await fetch(
            `${BASE_URL}${endpoint}`,
            {
                ...options,
                method: options.method || "GET",
                headers
            }
        );

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            throw new Error(
                data?.message ||
                data?.title ||
                `API error: ${response.status}`
            );
        }

        return data;
    }

    // =========================================
    // IMAGE URL
    // =========================================

    function normalizeImageUrl(imagePath) {
        if (!imagePath) {
            return "";
        }

        const path = String(imagePath).trim();

        if (!path) {
            return "";
        }

        if (/^(https?:\/\/|data:|blob:)/i.test(path)) {
            return path;
        }

        let cleanPath = path.replace(/\\/g, "/");

        cleanPath = cleanPath.replace(
            /^.*?wwwroot\//i,
            ""
        );

        cleanPath = cleanPath.replace(/^\.?\//, "");

        cleanPath = cleanPath.replace(/^\/+/, "");

        return `${IMAGE_BASE_URL}/${cleanPath}`;
    }

    // =========================================
    // NORMALIZE PRODUCT
    // =========================================

    function normalizeProduct(product) {
        return {
            id: product.product_id,

            name: product.product_name,

            description: product.description || "",

            image: normalizeImageUrl(
                product.image_url
            ),

            guestPrice: Number(
                product.guest_price
            ),

            memberPrice: Number(
                product.member_price
            ),

            displayPrice: Number(
                product.display_price ??
                product.guest_price
            ),

            stock: Number(
                product.stock_quantity
            ),

            categoryId: product.category_id,

            isActive: product.is_active ?? true,

            status: product.product_status || (
                Number(product.stock_quantity) > 0
                    ? "Active"
                    : "Out of Stock"
            ),

            isAvailable: product.is_available ?? (
                (product.is_active ?? true) &&
                Number(product.stock_quantity) > 0
            )
        };
    }

    // =========================================
    // PRODUCTS
    // =========================================

    async function getProducts() {
        const products = await request("/products");

        return products.map(normalizeProduct);
    }

    async function getProductById(id) {
        const product = await request(
            `/products/${encodeURIComponent(id)}`
        );

        return normalizeProduct(product);
    }

    // =========================================
    // CATEGORIES
    // =========================================

    async function getCategories() {
        return await request("/categories");
    }

    async function getCategoryById(id) {
        return await request(
            `/categories/${encodeURIComponent(id)}`
        );
    }

    // =========================================
    // ORDERS
    // =========================================

    async function createOrder(orderData) {
        return await request("/orders", {
            method: "POST",
            body: JSON.stringify(orderData)
        });
    }

    // =========================================
    // EXPORT
    // =========================================

    return {
        getProducts,
        getProductById,
        getCategories,
        getCategoryById,
        createOrder,
        normalizeImageUrl
    };

})();

window.TechGearAPI = TechGearAPI;