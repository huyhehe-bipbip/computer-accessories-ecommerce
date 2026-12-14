"use strict";

// =========================================
// TECHGEAR - CHECKOUT (FE06)
// - Gio hang lay tu Backend Cart API (khong dung localStorage cu).
// - Gia, giam gia, phi ship, tong tien do Backend xac nhan.
// - Dat hang qua POST /api/checkout (Guest hoac Member).
// =========================================

(() => {
    const $ = id => document.getElementById(id);
    const api = window.CheckoutAPI;
    const cartApi = window.TechGearAPI;

    const PHONE_RE = /^0[0-9]{9}$/;
    const COUPON_RE = /^[A-Za-z0-9_-]{1,50}$/;

    const money = value => new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);

    let cart = null;
    let preview = null;
    let options = null;
    let appliedCoupon = "";
    let isMember = false;
    let busy = false;
    let leaving = false;
    let loadId = 0;

    // =========================================
    // MESSAGES
    // =========================================

    function showMessage(text, isError = false) {
        const box = $("checkoutMessage");

        box.textContent = text || "";
        box.hidden = !text;
        box.classList.toggle("error", Boolean(isError));
    }

    function setCouponMessage(text, type = "") {
        const box = $("couponMessage");

        box.textContent = text || "";
        box.classList.toggle("error", type === "error");
        box.classList.toggle("success", type === "success");
    }

    function friendlyError(error) {
        if (error.status === 0) {
            return error.message;
        }

        if (error.status === 401) {
            return "Your session has expired. " +
                "Please sign in again from the Account page.";
        }

        if (error.status === 403) {
            return "This account cannot place orders. " +
                "Please use a Member account or check out as a guest.";
        }

        if (error.status >= 500) {
            return "The server could not process your request. " +
                "Please try again in a moment.";
        }

        return error.message || "Something went wrong. Please try again.";
    }

    // =========================================
    // VIEW STATE
    // =========================================

    function showOnly(name) {
        $("loadingCheckout").hidden = name !== "loading";
        $("emptyCheckout").hidden = name !== "empty";
        $("errorCheckout").hidden = name !== "error";
        $("checkoutLayout").hidden = name !== "layout";
    }

    function updateActionState() {
        const canOrder = Boolean(
            cart &&
            cart.can_checkout &&
            preview &&
            !busy &&
            !leaving
        );

        $("placeOrder").disabled = !canOrder;
        $("applyCoupon").disabled = busy || leaving || !preview;
        $("removeCoupon").disabled = busy || leaving;
    }

    // =========================================
    // CUSTOMER TYPE (GUEST / MEMBER)
    // =========================================

    function renderCustomerType() {
        if (isMember) {
            $("customerType").textContent = "Member Checkout";
            $("customerNotice").textContent =
                "Member prices are applied to your order, " +
                "and it will appear in your order history.";

            return;
        }

        $("customerType").textContent = "Guest Checkout";
        $("customerNotice").textContent =
            "You can order without an account. " +
            "Sign in to get member prices and track orders easily.";
    }

    async function prefillMember() {
        const user = window.Auth?.getUser?.();

        if (user?.full_name && !$("fullName").value) {
            $("fullName").value = user.full_name;
        }

        try {
            const profile = await api.getProfile();

            if (profile.full_name && !$("fullName").value) {
                $("fullName").value = profile.full_name;
            }

            if (profile.phone_number && !$("phone").value) {
                $("phone").value = profile.phone_number;
            }

            if (profile.address && !$("address").value) {
                $("address").value = profile.address;
            }
        } catch {
            // Khong lay duoc ho so thi khach tu nhap.
        }
    }

    // =========================================
    // PAYMENT OPTIONS
    // =========================================

    function selectedPayment() {
        return document.querySelector(
            'input[name="payment"]:checked'
        )?.value || "COD";
    }

    function syncPaymentUi() {
        const method = selectedPayment();

        $("optionCod").classList.toggle("selected", method === "COD");
        $("optionBank").classList.toggle(
            "selected",
            method === "BANK_TRANSFER"
        );

        $("bankGuide").hidden = method !== "BANK_TRANSFER";
    }

    async function loadPaymentOptions() {
        options = null;

        try {
            options = await api.getPaymentOptions();
        } catch {
            options = null;
        }

        const bank = document.querySelector(
            'input[name="payment"][value="BANK_TRANSFER"]'
        );
        const available = Boolean(options?.bank_transfer_available);

        // Backend chi cap huong dan chuyen khoan cho Member.
        const allowed = available && isMember;

        bank.disabled = !allowed;

        if (!allowed && bank.checked) {
            document.querySelector(
                'input[name="payment"][value="COD"]'
            ).checked = true;
        }

        if (allowed) {
            $("bankHint").textContent =
                "Scan a QR code after placing your order.";
        } else if (!isMember) {
            $("bankHint").textContent =
                "Available for signed-in members. " +
                "Guests can pay by COD.";
        } else {
            $("bankHint").textContent =
                "Temporarily unavailable. Please choose COD.";
        }

        syncPaymentUi();
    }

    // =========================================
    // RENDER ORDER ITEMS (FROM CART API)
    // =========================================

    function createImage(item) {
        const box = document.createElement("div");
        box.className = "order-image";
        box.textContent = "📦";

        if (!item.image_url) {
            return box;
        }

        try {
            const url = new URL(cartApi.normalizeImageUrl(item.image_url));

            if (!["http:", "https:"].includes(url.protocol)) {
                return box;
            }

            const image = new Image();
            image.alt = item.product_name;
            image.loading = "lazy";
            image.onload = () => box.replaceChildren(image);
            image.src = url.href;
        } catch {
            // Giu bieu tuong mac dinh.
        }

        return box;
    }

    function renderItems() {
        const container = $("orderItems");

        container.replaceChildren();

        cart.items.forEach(item => {
            const row = document.createElement("div");
            row.className = "order-item";

            const info = document.createElement("div");
            info.className = "order-info";

            const name = document.createElement("h3");
            name.textContent = item.product_name;

            const detail = document.createElement("p");
            detail.textContent =
                `${Number(item.quantity)} × ${money(item.unit_price)}`;

            info.append(name, detail);

            if (!item.is_available) {
                const warning = document.createElement("p");
                warning.className = "item-warning";
                warning.textContent = item.is_active
                    ? "Not enough stock for this quantity."
                    : "This product is no longer available.";
                info.append(warning);
            }

            const price = document.createElement("div");
            price.className = "order-price";
            price.textContent = money(item.subtotal);

            row.append(createImage(item), info, price);
            container.append(row);
        });
    }

    // =========================================
    // SUMMARY (TOTALS CONFIRMED BY BACKEND)
    // =========================================

    function renderSummary() {
        const type = preview?.pricing_type || cart.customer_type;

        $("cartCount").textContent = cart.total_items;
        $("totalItems").textContent = cart.total_items;
        $("pricingType").textContent =
            String(type).toLowerCase() === "member"
                ? "Member Price"
                : "Guest Price";

        $("subtotal").textContent = money(
            preview ? preview.subtotal : cart.subtotal
        );

        const discount = Number(preview?.discount_amount) || 0;

        $("discountRow").hidden = discount <= 0;
        $("discountLabel").textContent = preview?.coupon_code
            ? `Coupon Discount (${preview.coupon_code})`
            : "Coupon Discount";
        $("discount").textContent = `− ${money(discount)}`;

        $("shippingFee").textContent = preview
            ? money(preview.shipping_fee)
            : "—";

        $("finalTotal").textContent = preview
            ? money(preview.total_amount)
            : "—";

        const hasCoupon = Boolean(appliedCoupon);

        $("couponCode").value = appliedCoupon || $("couponCode").value;
        $("couponCode").disabled = hasCoupon;
        $("removeCoupon").hidden = !hasCoupon;

        updateActionState();
    }

    // Lay lai tong tien tu Backend. Coupon khong con hop le thi go bo.
    async function refreshPreview() {
        try {
            preview = await api.previewCheckout(appliedCoupon);
        } catch (error) {
            const couponProblem = appliedCoupon &&
                (error.status === 400 || error.status === 404);

            if (!couponProblem) {
                throw error;
            }

            setCouponMessage(
                `${error.message} The coupon was removed.`,
                "error"
            );

            appliedCoupon = "";
            $("couponCode").value = "";
            $("couponCode").disabled = false;
            preview = await api.previewCheckout("");
        }

        renderSummary();
    }

    // =========================================
    // LOAD CHECKOUT
    // =========================================

    async function load() {
        const currentLoad = ++loadId;

        showMessage("");
        showOnly("loading");

        let loadedCart;

        try {
            loadedCart = await api.getCart();

            if (!Array.isArray(loadedCart?.items)) {
                throw new Error("Invalid cart response.");
            }
        } catch (error) {
            if (currentLoad !== loadId) {
                return;
            }

            $("errorCheckoutText").textContent = friendlyError(error);
            showOnly("error");
            return;
        }

        if (currentLoad !== loadId) {
            return;
        }

        cart = loadedCart;
        preview = null;
        isMember = String(cart.customer_type).toLowerCase() === "member";

        $("cartCount").textContent = cart.total_items;

        if (cart.items.length === 0) {
            showOnly("empty");
            return;
        }

        showOnly("layout");
        renderCustomerType();
        renderItems();
        renderSummary();

        await Promise.all([
            loadPaymentOptions(),
            isMember ? prefillMember() : Promise.resolve()
        ]);

        if (currentLoad !== loadId) {
            return;
        }

        if (!cart.can_checkout) {
            showMessage(
                "Some items are unavailable or out of stock. " +
                "Please update your cart before checking out.",
                true
            );
            updateActionState();
            return;
        }

        try {
            await refreshPreview();
        } catch (error) {
            showMessage(friendlyError(error), true);
            updateActionState();
        }
    }

    // =========================================
    // COUPON
    // =========================================

    async function applyCoupon() {
        if (busy || !preview) {
            return;
        }

        const code = $("couponCode").value.trim().toUpperCase();

        if (!code) {
            setCouponMessage("Please enter a coupon code.", "error");
            return;
        }

        if (!COUPON_RE.test(code)) {
            setCouponMessage("This coupon code is not valid.", "error");
            return;
        }

        busy = true;
        updateActionState();
        setCouponMessage("Checking coupon...");

        try {
            preview = await api.previewCheckout(code);
            appliedCoupon = code;

            setCouponMessage(
                `Coupon ${code} applied.`,
                "success"
            );
        } catch (error) {
            setCouponMessage(
                error.status === 400 || error.status === 404
                    ? error.message
                    : friendlyError(error),
                "error"
            );
        } finally {
            busy = false;
            renderSummary();
        }
    }

    async function removeCoupon() {
        if (busy) {
            return;
        }

        busy = true;
        updateActionState();

        try {
            appliedCoupon = "";
            $("couponCode").disabled = false;
            $("couponCode").value = "";
            setCouponMessage("");
            preview = await api.previewCheckout("");
        } catch (error) {
            showMessage(friendlyError(error), true);
        } finally {
            busy = false;
            renderSummary();
        }
    }

    // =========================================
    // FORM VALIDATION
    // =========================================

    function readForm() {
        return {
            name: $("fullName").value.trim(),
            phone: $("phone").value.trim(),
            address: $("address").value.trim()
        };
    }

    function invalidField(id, message) {
        const field = $(id);

        field.setAttribute("aria-invalid", "true");
        field.focus();

        return message;
    }

    function clearInvalid() {
        ["fullName", "phone", "address"].forEach(id => {
            $(id).removeAttribute("aria-invalid");
        });
    }

    function validateForm(customer) {
        clearInvalid();

        if (customer.name.length < 2 || customer.name.length > 100) {
            return invalidField(
                "fullName",
                "Please enter your full name (2-100 characters)."
            );
        }

        if (!PHONE_RE.test(customer.phone)) {
            return invalidField(
                "phone",
                "Please enter a valid 10-digit phone number starting with 0."
            );
        }

        if (customer.address.length < 5 || customer.address.length > 500) {
            return invalidField(
                "address",
                "Please enter your full delivery address (5-500 characters)."
            );
        }

        return null;
    }

    // =========================================
    // PLACE ORDER
    // =========================================

    async function placeOrder(event) {
        event.preventDefault();

        if (busy || leaving || !cart?.can_checkout || !preview) {
            return;
        }

        const customer = readForm();
        const formError = validateForm(customer);

        if (formError) {
            showMessage(formError, true);
            return;
        }

        const payment = selectedPayment();

        if (
            payment === "BANK_TRANSFER" &&
            !(isMember && options?.bank_transfer_available)
        ) {
            showMessage(
                "Bank transfer is not available. Please choose COD.",
                true
            );
            return;
        }

        busy = true;
        updateActionState();
        showMessage("");
        $("placeOrder").textContent = "Placing order...";

        try {
            // Kiem tra lai gia/ton kho/coupon ngay truoc khi dat hang.
            const shownTotal = Number(preview.total_amount);
            const latest = await api.previewCheckout(appliedCoupon);

            if (Number(latest.total_amount) !== shownTotal) {
                preview = latest;
                renderSummary();

                showMessage(
                    "Prices or discounts have changed. " +
                    "Please review the updated total and place your order again.",
                    true
                );
                return;
            }

            const order = await api.createOrder({
                customer_name: customer.name,
                phone_number: customer.phone,
                shipping_address: customer.address,
                payment_method: payment,
                coupon_code: appliedCoupon || null
            });

            if (!order?.order_id) {
                throw new Error("Unable to confirm that the order was created.");
            }

            leaving = true;
            api.saveLastOrder(order);
            window.dispatchEvent(new Event("cartChanged"));

            window.location.href =
                "orderconfirmation.html?order_id=" +
                encodeURIComponent(order.order_id);
        } catch (error) {
            const text = friendlyError(error);
            const needsReload = [400, 404, 409].includes(error.status);

            if (needsReload) {
                busy = false;
                await load();
            }

            showMessage(
                error.status === 0
                    ? `${text} If your connection dropped while ordering, ` +
                      "check your order history before ordering again."
                    : text,
                true
            );
        } finally {
            busy = false;

            if (!leaving) {
                $("placeOrder").textContent = "Place Order";
                updateActionState();
            }
        }
    }

    // =========================================
    // EVENTS
    // =========================================

    $("checkoutForm").addEventListener("submit", placeOrder);
    $("applyCoupon").addEventListener("click", applyCoupon);
    $("removeCoupon").addEventListener("click", removeCoupon);
    $("retryCheckout").addEventListener("click", load);

    $("couponCode").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            applyCoupon();
        }
    });

    document.querySelectorAll('input[name="payment"]').forEach(input => {
        input.addEventListener("change", syncPaymentUi);
    });

    ["fullName", "phone", "address"].forEach(id => {
        $(id).addEventListener("input", () => {
            $(id).removeAttribute("aria-invalid");
        });
    });

    // Dang nhap/dang xuat thi gia (Guest/Member) va gio hang thay doi.
    window.addEventListener("authChanged", () => {
        if (!leaving && !busy) {
            load();
        }
    });

    window.addEventListener("pageshow", event => {
        if (event.persisted && !leaving) {
            load();
        }
    });

    $("currentYear").textContent = new Date().getFullYear();

    load();
})();
