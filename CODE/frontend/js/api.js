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
            const error = new Error(
                data?.message ||
                data?.title ||
                `API error: ${response.status}`
            );
            error.status = response.status;
            error.data = data;
            throw error;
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

    const SESSION_KEY = "techgear_cart_session";
    let sessionPromise;
    async function guestSession() {
        const existing = localStorage.getItem(SESSION_KEY);
        if (/^[a-f0-9]{64}$/i.test(existing || "")) return existing;
        if (!sessionPromise) sessionPromise = request("/cart/session", {method:"POST"})
            .then(data => {
                const id = data.session_id ?? data.sessionId;
                if (!/^[a-f0-9]{64}$/i.test(id || "")) throw new Error("Invalid cart session.");
                localStorage.setItem(SESSION_KEY, id);
                return id;
            }).finally(() => { sessionPromise = null; });
        return sessionPromise;
    }
    // Admin khong co gio hang: tranh goi Cart API (tra 401 -> hien dau "?").
    function isAdminSession() {
        if (!getToken()) return false;
        try {
            const user = JSON.parse(localStorage.getItem("techgear_user"));
            return String(user?.role || "").toLowerCase() === "admin";
        } catch {
            return false;
        }
    }
    function adminCartError() {
        const error = new Error("Admin accounts do not have a shopping cart.");
        error.status = 403;
        return error;
    }
    async function cartRequest(path = "", method = "GET", body) {
        if (isAdminSession()) throw adminCartError();
        const headers = {};
        if (!getToken()) headers["X-Cart-Session"] = await guestSession();
        return request("/cart" + path, {method, headers, ...(body === undefined ? {} : {body:JSON.stringify(body)})});
    }
    const getCart = () => isAdminSession()
        ? Promise.resolve({ customer_type: "Admin", is_admin: true, items: [], total_items: 0, subtotal: 0, can_checkout: false })
        : cartRequest();
    function notifyCart() { window.dispatchEvent(new Event("cartChanged")); }
    async function mutateCart(path, method, body) {
        const result = await cartRequest(path, method, body);
        notifyCart();
        return result;
    }
    const addCartItem = (productId, quantity) => mutateCart("/items", "POST", {product_id:productId, quantity});
    const updateCartItem = (id, quantity) => mutateCart(`/items/${id}`, "PUT", {quantity});
    const removeCartItem = id => mutateCart(`/items/${id}`, "DELETE");
    async function mergeCart() {
        const session = localStorage.getItem(SESSION_KEY);
        if (!session) return;
        await request("/cart/merge", {method:"POST", headers:{"X-Cart-Session":session}});
        localStorage.removeItem(SESSION_KEY);
        notifyCart();
    }

    return {
        getCart, addCartItem, updateCartItem, removeCartItem, mergeCart,
        getProducts,
        getProductById,
        getCategories,
        getCategoryById,
        createOrder,
        normalizeImageUrl
    };

})();

window.TechGearAPI = TechGearAPI;