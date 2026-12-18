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

    // TechGear QR sync v1. Only the simulated order flow uses the store preview.
    // Locate the QR locally. Never rebuild its payload or send it to a service.
    let lastQrKey, lastCrop;
    async function focusCode(image, file) {
        if (!window.jsQR) return null;
        const key = window.crypto?.subtle
            ? new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())).join(".")
            : null;
        if (key && lastQrKey === key) return lastCrop;
        const w = image.naturalWidth, h = image.naturalHeight;
        const surface = document.createElement("canvas");
        const ctx = surface.getContext("2d", {willReadFrequently:true});
        const read = () => window.jsQR(ctx.getImageData(0,0,surface.width,surface.height).data,
            surface.width,surface.height,{inversionAttempts:"dontInvert"});
        for (const limit of new Set([1024, 680, 1450].map(n=>Math.min(n, Math.max(w,h))))) {
            const ratio = limit / Math.max(w,h);
            surface.width = Math.max(1,Math.round(w*ratio));
            surface.height = Math.max(1,Math.round(h*ratio));
            ctx.fillStyle = "white";
            ctx.fillRect(0,0,surface.width,surface.height);
            ctx.drawImage(image,0,0,surface.width,surface.height);
            const code = read();
            if (!code) continue;
            const q = code.location;
            const corners = [q.topLeftCorner,q.topRightCorner,q.bottomLeftCorner,q.bottomRightCorner];
            const xs = corners.map(p=>p.x*w/surface.width);
            const ys = corners.map(p=>p.y*h/surface.height);
            const x = Math.min(...xs), y = Math.min(...ys);
            const width = Math.max(...xs)-x, height = Math.max(...ys)-y;
            const side = Math.max(width,height);
            if (side < 30 || Math.min(width,height) < side*.88) continue;
            const modules = 17 + 4*code.version;
            const unit = Math.max(3,Math.floor(720/(modules+10)));
            const size = (modules+1)*unit;
            const span = side*(1+1/modules);
            surface.width = surface.height = size+8*unit;
            ctx.fillStyle = "white";
            ctx.fillRect(0,0,surface.width,surface.height);
            ctx.drawImage(image,x+(width-span)/2,y+(height-span)/2,span,span,4*unit,4*unit,size,size);
            const verified = read();
            if (verified && code.binaryData.length === verified.binaryData.length &&
                code.binaryData.every((b,i)=>b === verified.binaryData[i])) {
                lastQrKey = key;
                lastCrop = surface.toDataURL("image/png");
                return lastCrop;
            }
        }
        return null;
    }

    let qrRequest, qrTimer, qrObjectUrl;
    let displayedQr = null, reloadDeadline = 0, reloadTimer;

    function sameQr(a, b) {
        return a.kind === b.kind && a.bytes.length === b.bytes.length &&
            a.bytes.every((value, i) => value === b.bytes[i]);
    }

    // Keep the last displayed QR across unexpected page reloads (e.g. Live Server).
    function qrStateKey() { return "techgear.qr.watch.v3:" + order.order_id; }
    function readQrState() {
        try { return JSON.parse(sessionStorage.getItem(qrStateKey()) || "null"); }
        catch { return null; }
    }
    function writeQrState(value) {
        try { sessionStorage.setItem(qrStateKey(), JSON.stringify(value)); } catch {}
    }
    function qrFingerprint(identity) {
        let a = 2166136261, b = 5381;
        for (const byte of identity.bytes) {
            a = Math.imul(a ^ byte, 16777619);
            b = Math.imul(b, 33) ^ byte;
        }
        return `${identity.kind}:${identity.bytes.length}:${a >>> 0}:${b >>> 0}`;
    }
    function acceptQrAndReload() {
        const state = readQrState();
        if (state?.next) writeQrState({ current: state.next });
        window.location.reload();
    }
    function warnQrChanged(next, deadline = Date.now() + 15000) {
        if (reloadDeadline) return;
        reloadDeadline = deadline;
        writeQrState({ current: readQrState()?.current, next, deadline });
        $("qrImage").removeAttribute("src");
        $("qrImage").style.display = "none";
        $("confirmPayment").disabled = true;
        document.querySelector("#qrBlock .qr-caption").textContent = "";
        $("qrChangeWarning").hidden = false;
        const tick = () => {
            const seconds = Math.max(0, Math.ceil((reloadDeadline - Date.now()) / 1000));
            $("qrReloadSeconds").textContent = seconds;
            if (!seconds) {
                clearInterval(reloadTimer);
                acceptQrAndReload();
            }
        };
        tick();
        reloadTimer = setInterval(tick, 200);
    }

    $("qrReloadNow").addEventListener("click", acceptQrAndReload);
    window.addEventListener("keydown", event => {
        if (reloadDeadline && (event.key === "F5" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r"))) {
            event.preventDefault();
            acceptQrAndReload();
        }
    });
    function stopQr() {
        clearTimeout(qrTimer);
        clearInterval(reloadTimer);
        reloadDeadline = 0;
        displayedQr = null;
        $("qrChangeWarning").hidden = true;
        qrRequest?.abort();
        qrRequest = null;
        $("qrImage").removeAttribute("src");
        if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
        qrObjectUrl = null;
    }

    async function refreshQr() {
        const info = paymentInfo;
        if (!info || $("qrBlock").hidden || $("bankDetails").hidden ||
            qrRequest || reloadDeadline || confirming || !info.simulated) return;

        const request = new AbortController();
        qrRequest = request;
        clearTimeout(qrTimer);
        const timer = setTimeout(() => request.abort(), 8000);
        const caption = document.querySelector("#qrBlock .qr-caption");
        const img = $("qrImage");
        let next;
        try {
            const base = resolveImage("/api/payments/");
            if (!base) throw new Error("Missing API URL");
            const get = path => fetch(base + path, {
                cache: "no-store", signal: request.signal, redirect: "error"
            });
            const settings = await get("options");
            if (!settings.ok) throw new Error("Payment settings unavailable");
            const options = await settings.json();
            let src, text, upload, identity;
            if (options.qr_uploaded === true) {
                const response = await get("bank-transfer/qr");
                if (!response.ok) throw new Error("QR unavailable");
                const file = upload = await response.blob();
                if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) throw new Error("Invalid image");
                identity = {kind: "upload", bytes: new Uint8Array(await file.arrayBuffer())};
                src = next = URL.createObjectURL(file);
                text = "Demo only. Do not send money.";
            } else if (options.qr_uploaded === false) {
                identity = {kind: "simulated", bytes: new TextEncoder().encode(info.qr_payload)};
                src = window.TechGearQR.toDataUrl(info.qr_payload, { level: "M", margin: 2 });
                text = "Simulated QR for this order. Do not transfer money.";
            } else throw new Error("Invalid settings");
            if (request !== qrRequest || info !== paymentInfo) return;
            const fingerprint = qrFingerprint(identity);
            const previous = readQrState();
            if (previous?.deadline && previous.deadline > Date.now()) {
                warnQrChanged(fingerprint, previous.deadline);
                return;
            }
            if (previous?.deadline && previous.deadline <= Date.now()) {
                writeQrState({ current: fingerprint });
            } else if ((previous?.current && previous.current !== fingerprint) ||
                       (displayedQr && !sameQr(displayedQr, identity))) {
                warnQrChanged(fingerprint);
                return;
            }
            if (displayedQr && img.hasAttribute("src")) return;
            const preview = new Image();
            preview.src = src;
            await preview.decode();
            if (request !== qrRequest || info !== paymentInfo) return;
            if (upload) {
                const crop = await focusCode(preview, upload).catch(() => null);
                if (request !== qrRequest || info !== paymentInfo) return;
                if (crop) {
                    src = crop;
                    URL.revokeObjectURL(next);
                    next = null;
                } else {
                    text = "Original image · QR could not be isolated. Demo only. Do not send money.";
                }
            }
            displayedQr = identity;
            writeQrState({ current: fingerprint });
            if (img.src !== src) img.src = src;
            img.style.objectFit = "contain";
            img.style.display = "block";
            caption.textContent = text;
            if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
            qrObjectUrl = next;
            next = null;
            $("confirmPayment").disabled = confirming;
        } catch {
            if (request !== qrRequest || confirming) return;
            img.removeAttribute("src");
            img.style.display = "none";
            caption.textContent = "Cannot load the current QR image. Retrying automatically…";
            $("confirmPayment").disabled = true;
        } finally {
            clearTimeout(timer);
            if (next) URL.revokeObjectURL(next);
            if (request === qrRequest) {
                qrRequest = null;
                if (!reloadDeadline) qrTimer = setTimeout(refreshQr, 1000);
            }
        }
    }

    window.addEventListener("focus", refreshQr);
    document.addEventListener("visibilitychange", refreshQr);
    window.addEventListener("pageshow", refreshQr);
    window.addEventListener("pagehide", stopQr);

    function renderPaymentInfo() {
        const info = paymentInfo;
        const paid = String(info.payment_status).toLowerCase() === "paid";

        stopQr();
        $("qrImage").style.display = "none";
        $("confirmPayment").disabled = true;
        document.querySelector("#qrBlock .qr-caption").textContent = "Loading QR image…";
        if (!paid && !info.simulated) {
            $("qrImage").src = window.TechGearQR.toDataUrl(info.qr_payload, { level: "M", margin: 2 });
            $("qrImage").style.display = "block";
            document.querySelector("#qrBlock .qr-caption").textContent = "Order QR";
            $("confirmPayment").disabled = false;
        }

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
            try { sessionStorage.removeItem(qrStateKey()); } catch {}
            $("paymentPaidText").textContent =
                `We received your payment of ${money(info.amount)} ` +
                `for order ${info.order_code}.`;
        }

        setBankMessage(
            !paid && !info.can_confirm
                ? "Payment confirmation is handled by the store. " +
                  "Wait for the store to confirm this demo order. Do not send money."
                : ""
        );

        if (paid && !isPaid()) {
            order.payment_status = info.payment_status;
            api.saveLastOrder(order);
        }

        renderPaymentStatus();
        showBankState("details");
        if (!paid) refreshQr();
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
            stopQr();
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
        if (confirming || reloadDeadline || !paymentInfo || $("confirmPayment").disabled) {
            return;
        }

        const button = $("confirmPayment");

        confirming = true;
        qrRequest?.abort();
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
            button.disabled = Boolean(reloadDeadline) || !$("qrImage").hasAttribute("src");
            if (!reloadDeadline) refreshQr();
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
