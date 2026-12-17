"use strict";

// =========================================
// TECHGEAR - CHECKOUT API (FE06)
// Goi Backend Checkout / Payment / Order Tracking.
// Gio hang dung TechGearAPI.getCart() co san (khong viet lai).
// =========================================

window.CheckoutAPI = (() => {
    const BASE_URL = "http://localhost:5262/api";
    const SESSION_KEY = "techgear_cart_session";
    const TOKEN_KEY = "techgear_token";
    const LAST_ORDER_KEY = "techgear_last_order";

    function guestSession() {
        const value = localStorage.getItem(SESSION_KEY) || "";
        return /^[a-f0-9]{64}$/i.test(value) ? value : null;
    }

    function firstValidationMessage(data) {
        if (!data || !data.errors) {
            return null;
        }

        const messages = Object.values(data.errors).flat();

        return messages.length > 0 ? String(messages[0]) : null;
    }

    async function request(path, options = {}) {
        const headers = { Accept: "application/json" };
        const token = localStorage.getItem(TOKEN_KEY);

        // Member dung JWT, Guest dung X-Cart-Session (giong Cart API).
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        } else {
            const session = guestSession();

            if (session) {
                headers["X-Cart-Session"] = session;
            }
        }

        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        let response;

        try {
            response = await fetch(`${BASE_URL}${path}`, {
                method: options.method || "GET",
                headers,
                body: options.body === undefined
                    ? undefined
                    : JSON.stringify(options.body)
            });
        } catch {
            const networkError = new Error(
                "Cannot connect to the server. " +
                "Please check your connection and try again."
            );
            networkError.status = 0;
            throw networkError;
        }

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            const error = new Error(
                data?.message ||
                firstValidationMessage(data) ||
                data?.title ||
                `Request failed (${response.status}).`
            );
            error.status = response.status;
            error.data = data;
            throw error;
        }

        return data;
    }

    // Gio hang: dung API cua Cart (Tuan).
    function getCart() {
        return window.TechGearAPI.getCart();
    }

    // Tinh gia, giam gia, phi ship, tong tien do Backend xac nhan.
    // Khong gui items: Backend doc gio hang cua Member/Guest.
    function previewCheckout(couponCode) {
        const body = {};

        if (couponCode) {
            body.coupon_code = couponCode;
        }

        return request("/checkout/preview", { method: "POST", body });
    }

    function createOrder(payload) {
        return request("/checkout", { method: "POST", body: payload });
    }

    // Thanh toan QR mo phong. Member: JWT. Guest: kem so dien thoai dat hang.
    function getQrPaymentInfo(orderId, phoneNumber) {
        return request(
            `/qr-payments/${encodeURIComponent(orderId)}/info`,
            {
                method: "POST",
                body: phoneNumber ? { phone_number: phoneNumber } : {}
            }
        );
    }

    function confirmQrPayment(orderId, payload) {
        return request(
            `/qr-payments/${encodeURIComponent(orderId)}/confirm`,
            { method: "POST", body: payload }
        );
    }

    function getMemberOrder(orderId) {
        return request(
            `/order-tracking/my-orders/${encodeURIComponent(orderId)}`
        );
    }

    function getProfile() {
        return request("/users/profile");
    }

    // Luu don vua dat de trang xac nhan hien thi ngay (chi trong tab).
    function saveLastOrder(order) {
        try {
            sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
        } catch {
            // Khong luu duoc thi trang xac nhan tu tai lai tu Backend.
        }
    }

    function loadLastOrder(orderId) {
        try {
            const order = JSON.parse(
                sessionStorage.getItem(LAST_ORDER_KEY) || "null"
            );

            return order && String(order.order_id) === String(orderId)
                ? order
                : null;
        } catch {
            return null;
        }
    }

    function isMemberSession() {
        return Boolean(localStorage.getItem(TOKEN_KEY));
    }

    return {
        getCart,
        previewCheckout,
        createOrder,
        getQrPaymentInfo,
        confirmQrPayment,
        getMemberOrder,
        getProfile,
        saveLastOrder,
        loadLastOrder,
        isMemberSession
    };
})();
