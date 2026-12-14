"use strict";

// =========================================
// TECHGEAR - ORDER CONFIRMATION (FE06)
// - Hien thi don vua dat (luu tam trong sessionStorage).
// - Member tai lai duoc don tu Backend neu mo link truc tiep.
// - Chuyen khoan: lay QR + noi dung tu Backend (chi Member).
// =========================================

(() => {
    const $ = id => document.getElementById(id);
    const api = window.CheckoutAPI;

    const money = value => new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);

    const PAYMENT_LABELS = {
        COD: "Cash on Delivery",
        BANK_TRANSFER: "Bank Transfer (QR)"
    };

    let order = null;

    function show(name) {
        $("confirmLoading").hidden = name !== "loading";
        $("confirmError").hidden = name !== "error";
        $("confirmContent").hidden = name !== "content";
    }

    function showNotFound(text) {
        $("confirmErrorText").textContent = text;
        show("error");
    }

    // Dua ca hai dang du lieu (POST checkout / GET order) ve cung dang.
    function normalize(raw) {
        return {
            order_id: raw.order_id,
            customer_name: raw.customer_name,
            phone_number: raw.phone_number,
            shipping_address: raw.shipping_address,
            order_status: raw.order_status || "Pending",
            payment_method: raw.payment_method || "COD",
            payment_status: raw.payment_status || "Pending",
            created_at: raw.created_at,
            subtotal: raw.subtotal,
            discount_amount: Number(raw.discount_amount) || 0,
            coupon_code: raw.coupon_code,
            shipping_fee: raw.shipping_fee,
            total_amount: raw.total_amount,
            items: raw.items || raw.order_items || []
        };
    }

    function createItemRow(item) {
        const row = document.createElement("div");
        row.className = "order-item";

        const image = document.createElement("div");
        image.className = "order-image";
        image.textContent = "📦";

        const info = document.createElement("div");
        info.className = "order-info";

        const name = document.createElement("h3");
        name.textContent = item.product_name || "Product";

        const detail = document.createElement("p");
        detail.textContent =
            `${Number(item.quantity)} × ${money(item.unit_price)}`;

        info.append(name, detail);

        const price = document.createElement("div");
        price.className = "order-price";
        price.textContent = money(item.line_total);

        row.append(image, info, price);

        return row;
    }

    function render() {
        const isMember = api.isMemberSession();

        $("confOrderId").textContent = `TG-${order.order_id}`;
        $("confStatus").textContent = order.order_status;
        $("guestHint").hidden = isMember;

        $("confCustomer").textContent = order.customer_name;
        $("confPhone").textContent = order.phone_number;
        $("confAddress").textContent = order.shipping_address;

        const date = order.created_at ? new Date(order.created_at) : null;

        $("confDate").textContent = date && !Number.isNaN(date.getTime())
            ? date.toLocaleString("vi-VN")
            : "—";

        $("confItems").replaceChildren(
            ...order.items.map(createItemRow)
        );

        const subtotal = order.subtotal ??
            order.items.reduce(
                (sum, item) => sum + Number(item.line_total || 0),
                0
            );

        $("confSubtotal").textContent = money(subtotal);

        $("confDiscountRow").hidden = order.discount_amount <= 0;
        $("confDiscountLabel").textContent = order.coupon_code
            ? `Discount (${order.coupon_code})`
            : "Discount";
        $("confDiscount").textContent = `− ${money(order.discount_amount)}`;

        $("confShipping").textContent = money(order.shipping_fee);
        $("confTotal").textContent = money(order.total_amount);

        $("confPaymentMethod").textContent =
            PAYMENT_LABELS[order.payment_method] || order.payment_method;
        $("confPaymentStatus").textContent = order.payment_status;

        // Nut hanh dong chinh: Member xem don, Guest tra cuu don.
        const action = $("primaryAction");

        if (isMember) {
            action.href =
                "orderdetails.html?id=" + encodeURIComponent(order.order_id);
            action.textContent = "View Order Details";
        } else {
            action.href = "ordertracking.html";
            action.textContent = "Track Your Order";
        }

        const isBank = order.payment_method === "BANK_TRANSFER";

        $("codGuide").hidden = isBank;
        $("bankPanel").hidden = !isBank;

        if (isBank) {
            loadBankTransfer();
        } else {
            $("codAmount").textContent = money(order.total_amount);
        }

        show("content");
    }

    // =========================================
    // BANK TRANSFER (QR)
    // =========================================

    async function loadBankTransfer() {
        $("bankLoading").hidden = false;
        $("bankError").hidden = true;
        $("bankDetails").hidden = true;

        try {
            const info = await api.getBankTransfer(order.order_id);

            $("bankAmount").textContent = money(info.amount);
            $("bankContent").textContent = info.transfer_content;

            const qr = $("qrImage");
            $("qrMissing").hidden = true;
            qr.hidden = false;
            qr.onerror = () => {
                qr.hidden = true;
                $("qrMissing").hidden = false;
            };
            qr.src = api.qrImageUrl();

            $("bankLoading").hidden = true;
            $("bankDetails").hidden = false;
        } catch (error) {
            $("bankLoading").hidden = true;
            $("bankErrorText").textContent =
                error.status === 401 || error.status === 403
                    ? "Please sign in with the account that placed this " +
                      "order to see the payment details."
                    : error.message ||
                      "Unable to load the payment details.";
            $("bankError").hidden = false;
        }
    }

    async function copyContent() {
        const text = $("bankContent").textContent;
        const button = $("copyContent");

        try {
            await navigator.clipboard.writeText(text);
            button.textContent = "Copied";
        } catch {
            const range = document.createRange();
            range.selectNodeContents($("bankContent"));
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            button.textContent = "Press Ctrl+C";
        }

        setTimeout(() => {
            button.textContent = "Copy";
        }, 2000);
    }

    // =========================================
    // INIT
    // =========================================

    async function init() {
        $("currentYear").textContent = new Date().getFullYear();

        const orderId = new URLSearchParams(window.location.search)
            .get("order_id");

        if (!/^[0-9]{1,9}$/.test(orderId || "")) {
            showNotFound(
                "The order link is not valid. " +
                "You can look up an order with its ID and phone number."
            );
            return;
        }

        let raw = api.loadLastOrder(orderId);

        if (!raw && api.isMemberSession()) {
            try {
                raw = await api.getMemberOrder(orderId);
            } catch (error) {
                showNotFound(
                    error.status === 404
                        ? "This order does not belong to your account."
                        : error.message
                );
                return;
            }
        }

        if (!raw) {
            showNotFound(
                "For your privacy, guest orders are not shown again here. " +
                "Look it up with your order ID and phone number."
            );
            return;
        }

        order = normalize(raw);
        render();

        // Gio hang da duoc Backend xoa sau khi dat hang: cap nhat so luong.
        try {
            const cart = await api.getCart();
            $("cartCount").textContent = cart.total_items;
        } catch {
            // Khong anh huong trang xac nhan.
        }
    }

    $("retryBank").addEventListener("click", loadBankTransfer);
    $("copyContent").addEventListener("click", copyContent);

    init();
})();
