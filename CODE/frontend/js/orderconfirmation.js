"use strict";

// =========================================
// TECHGEAR - ORDER CONFIRMATION
// - Hien thi don vua dat (COD hoac QR) cho Guest va Member.
// - Anh san pham: lay tu don hang, tu API san pham, hoac anh thay the.
// - QR mo phong: Backend tra noi dung ma QR, trang nay ve ma QR,
//   khach bam "I have completed the payment" de xac nhan (demo).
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
        BANK_TRANSFER: "QR Bank Transfer"
    };

    // Anh thay the khi san pham khong co anh hoac anh bi loi.
    const PLACEHOLDER_IMAGE = "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
            '<rect width="64" height="64" fill="#f3f4f6"/>' +
            '<circle cx="23" cy="23" r="5" fill="#d1d5db"/>' +
            '<path d="M10 50l13-17 9 11 7-8 15 14z" fill="#d1d5db"/></svg>'
        );

    let order = null;
    let paymentInfo = null;
    let confirming = false;

    // product_id -> cac the <img> dang cho anh that
    const pendingImages = new Map();

    // =========================================
    // VIEW STATE
    // =========================================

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

    const isBankTransfer = () => order.payment_method === "BANK_TRANSFER";

    const isPaid = () =>
        String(order.payment_status).toLowerCase() === "paid";

    // Guest xac minh bang so dien thoai; Member dung JWT.
    const guestPhone = () =>
        api.isMemberSession() ? "" : order.phone_number;

    // =========================================
    // PRODUCT IMAGES
    // =========================================

    function resolveImage(path) {
        if (!path) {
            return "";
        }

        try {
            const url = new URL(
                window.TechGearAPI.normalizeImageUrl(path)
            );

            return ["http:", "https:"].includes(url.protocol)
                ? url.href
                : "";
        } catch {
            return "";
        }
    }

    function setImage(image, url) {
        image.onerror = () => {
            image.onerror = null;
            image.src = PLACEHOLDER_IMAGE;
        };

        image.src = url || PLACEHOLDER_IMAGE;
    }

    // Don cu khong co image_url: lay tu API san pham.
    async function fillMissingImages() {
        await Promise.all([...pendingImages.keys()].map(async productId => {
            try {
                const product =
                    await window.TechGearAPI.getProductById(productId);
                const url = resolveImage(product.image);

                if (url) {
                    pendingImages.get(productId).forEach(
                        image => setImage(image, url)
                    );
                }
            } catch {
                // Giu anh thay the.
            }
        }));
    }

    function createItemRow(item) {
        const row = document.createElement("div");
        row.className = "order-item";

        const box = document.createElement("div");
        box.className = "order-image";

        const image = new Image();
        image.alt = item.product_name || "Product";
        image.loading = "lazy";

        const url = resolveImage(item.image_url);

        setImage(image, url);
        box.append(image);

        if (!url && item.product_id) {
            const list = pendingImages.get(item.product_id) || [];

            list.push(image);
            pendingImages.set(item.product_id, list);
        }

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

        row.append(box, info, price);

        return row;
    }

    // =========================================
    // RENDER ORDER
    // =========================================

    function renderHero() {
        const paid = isBankTransfer() && isPaid();
        const guest = !api.isMemberSession();

        $("heroTitle").textContent = paid
            ? "Payment received! Thank you."
            : "Thank you! Your order has been placed.";

        const code = document.createElement("strong");
        code.id = "confOrderId";
        code.textContent = `TG-${order.order_id}`;

        const status = document.createElement("strong");
        status.id = "confStatus";
        status.textContent = order.order_status;

        $("heroText").replaceChildren(
            "Order ",
            code,
            paid ? " is paid and " : " is ",
            status,
            ". ",
            guest
                ? "Keep your order ID and phone number to track it later."
                : "You can follow it in your order history."
        );
    }

    function renderPaymentStatus() {
        $("confPaymentStatus").textContent = order.payment_status;
        renderHero();
    }

    function render() {
        renderHero();

        $("confCustomer").textContent = order.customer_name;
        $("confPhone").textContent = order.phone_number;
        $("confAddress").textContent = order.shipping_address;

        const date = order.created_at ? new Date(order.created_at) : null;

        $("confDate").textContent = date && !Number.isNaN(date.getTime())
            ? date.toLocaleString("vi-VN")
            : "—";

        pendingImages.clear();
        $("confItems").replaceChildren(
            ...order.items.map(createItemRow)
        );
        fillMissingImages();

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

        if (api.isMemberSession()) {
            action.href =
                "orderdetails.html?id=" + encodeURIComponent(order.order_id);
            action.textContent = "View Order Details";
        } else {
            action.href = "ordertracking.html";
            action.textContent = "Track Your Order";
        }

        $("codGuide").hidden = isBankTransfer();
        $("bankPanel").hidden = !isBankTransfer();

        if (isBankTransfer()) {
            loadPaymentInfo();
        } else {
            $("codAmount").textContent = money(order.total_amount);
        }

        show("content");
    }

    // =========================================
    // QR PAYMENT
    // =========================================

    function showBankState(name) {
        $("bankLoading").hidden = name !== "loading";
        $("bankError").hidden = name !== "error";
        $("bankDetails").hidden = name !== "details";
    }

    function setBankMessage(text, isError = false) {
        const box = $("bankMessage");

        box.textContent = text || "";
        box.hidden = !text;
        box.classList.toggle("error", Boolean(isError));
    }

    function renderPaymentInfo() {
        const info = paymentInfo;
        const paid = String(info.payment_status).toLowerCase() === "paid";

        $("qrImage").src = window.TechGearQR.toDataUrl(
            info.qr_payload,
            { level: "M", margin: 2 }
        );

        $("bankOrderCode").textContent = info.order_code;
        $("bankAmount").textContent = money(info.amount);
        $("bankContent").textContent = info.transfer_content;
        $("bankName").textContent = info.bank.bank_name;
        $("bankAccount").textContent = info.bank.account_number;
        $("bankAccountName").textContent = info.bank.account_name;

        // Da thanh toan: an QR + huong dan, hien thong bao thanh cong.
        $("paymentPaid").hidden = !paid;
        $("qrBlock").hidden = paid;
        $("paymentSteps").hidden = paid;
        $("confirmPayment").hidden = paid || !info.can_confirm;

        if (paid) {
            $("paymentPaidText").textContent =
                `We received your payment of ${money(info.amount)} ` +
                `for order ${info.order_code}.`;
        }

        setBankMessage(
            !paid && !info.can_confirm
                ? "Payment confirmation is handled by the store. " +
                  "Please complete the transfer and wait for our confirmation."
                : ""
        );

        if (paid && !isPaid()) {
            order.payment_status = info.payment_status;
            api.saveLastOrder(order);
        }

        renderPaymentStatus();
        showBankState("details");
    }

    async function loadPaymentInfo({ silent = false } = {}) {
        if (!silent) {
            showBankState("loading");
        }

        try {
            paymentInfo = await api.getQrPaymentInfo(
                order.order_id,
                guestPhone()
            );

            renderPaymentInfo();
        } catch (error) {
            const permanent = [403, 404, 409].includes(error.status);

            $("bankErrorText").textContent = error.status === 404
                ? "We couldn't verify this order for payment."
                : error.message ||
                  "Unable to load the payment details.";
            $("retryBank").hidden = permanent;
            showBankState("error");
        }
    }

    async function confirmPayment() {
        if (confirming || !paymentInfo) {
            return;
        }

        const button = $("confirmPayment");

        confirming = true;
        button.disabled = true;
        button.textContent = "Confirming payment...";
        setBankMessage("");

        try {
            const payload = {
                amount: paymentInfo.amount,
                transfer_content: paymentInfo.transfer_content
            };
            const phone = guestPhone();

            if (phone) {
                payload.phone_number = phone;
            }

            await api.confirmQrPayment(order.order_id, payload);
            await loadPaymentInfo({ silent: true });
        } catch (error) {
            // Da duoc xac nhan truoc do (bam hai lan, tab khac...): tai lai.
            if (error.status === 409) {
                await loadPaymentInfo({ silent: true });
            }

            setBankMessage(
                error.status === 401
                    ? "Your session has expired. Please sign in again."
                    : error.message,
                true
            );
        } finally {
            confirming = false;
            button.disabled = false;
            button.textContent = "I have completed the payment";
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

    $("retryBank").addEventListener("click", () => loadPaymentInfo());
    $("copyContent").addEventListener("click", copyContent);
    $("confirmPayment").addEventListener("click", confirmPayment);

    init();
})();
