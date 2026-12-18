"use strict";
// Reintegrated from PR #21 for the current order dialog and dashboard.
function renderPaymentInformation(order) {
    const id = Number(order.order_id);
    const method = String(order.payment_method || "");
    const status = String(order.payment_status || "");
    const orderStatus = String(order.order_status || "");
    const total = Number(order.total_amount);

    const isBank = method === "BANK_TRANSFER";
    const isPaid = status === "Paid";

    const canConfirm =
        isBank &&
        status === "Pending" &&
        orderStatus === "Pending" &&
        Number.isSafeInteger(total) &&
        total > 0;

    return `
        <div style="margin-top:20px;padding:20px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;">
            <h3 style="margin:0 0 16px;">
                Thông tin thanh toán
            </h3>

            <div class="detail-meta">
                <div>
                    <strong>Phương thức:</strong>
                    ${isBank ? "Bank Transfer (QR)" : escapeHTML(method || "N/A")}
                </div>

                <div>
                    <strong>Trạng thái thanh toán:</strong>
                    <span style="font-weight:700;color:${isPaid ? "#15803d" : "#d97706"};">
                        ${escapeHTML(status || "N/A")}
                    </span>
                </div>

                ${isBank ? `
                    <div class="span-full">
                        <strong>Nội dung chuyển khoản:</strong>
                        TECHGEAR${id}
                    </div>
                ` : ""}
            </div>

            <div style="margin-top:16px;border-top:1px solid #e2e8f0;padding-top:12px;">

                <p>
                    Tạm tính:
                    <strong>${formatPrice(order.subtotal)}</strong>
                </p>

                <p>
                    Giảm giá
                    ${order.coupon_code ? "(" + escapeHTML(order.coupon_code) + ")" : ""}:
                    <strong style="color:#15803d;">
                        -${formatPrice(order.discount_amount)}
                    </strong>
                </p>

                <p>
                    Phí vận chuyển:
                    <strong>${formatPrice(order.shipping_fee)}</strong>
                </p>

                <p style="font-size:18px;font-weight:800;color:#dc2626;">
                    Tổng thanh toán: ${formatPrice(total)}
                </p>
            </div>

            ${canConfirm ? `
                <div style="margin-top:16px;padding-top:16px;border-top:1px solid #e2e8f0;">

                    <label for="received-amount-${id}">
                        <strong>Số tiền thực nhận (VNĐ)</strong>
                    </label>

                    <input
                        id="received-amount-${id}"
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Nhập số tiền thực nhận"
                        style="display:block;width:100%;max-width:360px;margin:10px 0;padding:10px;border:1px solid #cbd5e1;border-radius:8px;"
                    >

                    <button
                        id="confirm-payment-${id}"
                        type="button"
                        class="btn btn-primary"
                        style="background:#15803d;color:white;"
                        onclick="confirmQrPayment(${id}, ${total})"
                    >
                        Xác nhận thanh toán
                    </button>

                    <p style="margin-top:10px;font-size:13px;color:#64748b;">
                        Chỉ sử dụng để xác nhận thanh toán mô phỏng.
                    </p>
                </div>
            ` : ""}

            ${isPaid ? `
                <p style="margin-top:12px;color:#15803d;font-weight:700;">
                    Đơn hàng đã được xác nhận thanh toán.
                </p>
            ` : ""}
        </div>
    `;
}

async function confirmQrPayment(id, expectedAmount) {
    const token = getToken();

    if (!token) {
        alert("Vui lòng đăng nhập Admin.");
        return;
    }

    const input = $(`received-amount-${id}`);
    const button = $(`confirm-payment-${id}`);
    const amount = Number(input?.value);

    if (!Number.isSafeInteger(amount) || amount <= 0) {
        alert("Vui lòng nhập số tiền hợp lệ.");
        return;
    }

    if (amount !== expectedAmount) {
        alert(
            "Số tiền thực nhận phải bằng " +
            formatPrice(expectedAmount)
        );
        return;
    }

    if (!confirm(
        `Xác nhận thanh toán mô phỏng cho đơn TG-${id} với số tiền ${formatPrice(amount)}?`
    )) {
        return;
    }

    if (button) button.disabled = true;

    setBannerState(
        "paymentNotice",
        "loading",
        `Đang xác nhận thanh toán TG-${id}...`
    );

    try {
        await apiRequest(`/orders/${id}/payment-status`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                payment_status: "Paid",
                received_amount: amount
            })
        });
    } catch (error) {
        setBannerState(
            "paymentNotice",
            "error",
            error.message
        );

        if (button) button.disabled = false;
        return;
    }

    try {
        await loadOrders();
        await refreshDashboard();
        await viewOrder(id);

        setBannerState(
            "paymentNotice",
            "success",
            `Xác nhận thanh toán TG-${id} thành công.`
        );
    } catch (error) {
        setBannerState(
            "paymentNotice",
            "error",
            "Đã xác nhận thanh toán. Vui lòng tải lại dữ liệu."
        );
    }
}

// Admin QR preview. Decode off-screen and only display verified crops.
const adminQrFocus = (() => {
    const decoderUrl = new URL("jsQR.js", document.currentScript.src);
    let decoder;
    function ensureDecoder() {
        if (window.jsQR) return Promise.resolve();
        if (!decoder) decoder = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = decoderUrl.href;
            script.onload = () => window.jsQR ? resolve() : script.onerror();
            script.onerror = () => {
                decoder = null;
                reject(new Error("Không tải được js/jsQR.js. Hãy kiểm tra tệp rồi thử lại."));
            };
            document.head.append(script);
        });
        return decoder;
    }

    async function focusCode(image) {
        if (!window.jsQR) return null;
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
                return surface.toDataURL("image/png");
            }
        }
        return null;
    }

    return async function (blob) {
        await ensureDecoder();
        const url = URL.createObjectURL(blob);
        try {
            const image = new Image();
            image.src = url;
            await image.decode().catch(() => { throw new Error("Không thể đọc ảnh QR."); });
            const result = await focusCode(image);
            if (!result) throw new Error("Không nhận diện được mã QR. Hãy chọn ảnh rõ, đủ bốn góc mã.");
            return result;
        } finally {
            URL.revokeObjectURL(url);
        }
    };
})();

let qrLoadVersion = 0;
let qrSelection = null;
const adminQrInput = $("qrFileInput");
if (adminQrInput) {
    adminQrInput.accept = "image/png,image/jpeg,image/webp";
    const hint = adminQrInput.previousElementSibling;
    if (hint?.matches("p")) hint.textContent = "Chọn ảnh PNG, JPEG hoặc WebP, tối đa 2 MB. Kiểm tra mã đã cắt trước khi cập nhật.";
}

async function loadQrSettings() {
    const version = ++qrLoadVersion;
    const image = $("currentQrImage");
    const empty = $("qrImageEmpty");
    image.style.display = "none";
    image.removeAttribute("src");
    empty.textContent = "Đang tải ảnh QR…";
    empty.style.display = "block";
    setBannerState("qrStateBanner", "loading", "Đang tải cấu hình QR...");
    try {
        const data = await apiRequest("/payments/options");
        if (version !== qrLoadVersion) return false;
        const available = data.bank_transfer_available === true;
        const uploaded = data.qr_uploaded === true;

        $("qrAvailability").textContent =
            available ? "Đã kích hoạt" : "Chưa kích hoạt";

        $("qrAvailability").style.color =
            available ? "#15803d" : "#dc2626";

        $("qrUploadedStatus").textContent =
            uploaded ? "Đã có ảnh QR" : "Chưa có ảnh QR";

        if (uploaded) {
            const response = await fetch(API_URL + "/payments/bank-transfer/qr?t=" + Date.now(), {cache:"no-store"});
            if (!response.ok) throw new Error("Không tải được ảnh QR hiện tại.");
            const crop = await adminQrFocus(await response.blob());
            if (version !== qrLoadVersion) return false;
            image.src = crop;
            image.style.display = "block";
            empty.style.display = "none";
        } else {
            empty.textContent = "Chưa có ảnh QR";
        }
        setBannerState("qrStateBanner", "success", "Đã tải cấu hình QR thành công.");
        return uploaded;
    } catch (error) {
        if (version !== qrLoadVersion) return false;
        empty.textContent = error.message;
        setBannerState("qrStateBanner", "error", error.message);
        return false;
    }
}

function validateQrFile(file) {
    if (!file) {
        throw new Error("Vui lòng chọn ảnh QR.");
    }

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        throw new Error("Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.");
    }

    if (file.size === 0 || file.size > 2 * 1024 * 1024) {
        throw new Error("Ảnh phải có dung lượng từ 1 byte đến 2 MB.");
    }
}

function clearQrPreview() {
    qrSelection = null;
    const preview = $("newQrPreview");
    preview.style.display = "none";
    preview.removeAttribute("src");
}

async function previewQrFile() {
    const input = $("qrFileInput");
    const file = input.files[0];
    const button = $("uploadQrButton");
    clearQrPreview();
    button.disabled = false;
    if (!file) return;
    const selection = {file};
    qrSelection = selection;
    button.disabled = true;
    try {
        validateQrFile(file);
        setBannerState("qrStateBanner", "loading", "Đang nhận diện mã QR…");
        const crop = await adminQrFocus(file);
        if (qrSelection !== selection) return;
        const bytes = Uint8Array.from(atob(crop.split(",")[1]), ch => ch.charCodeAt(0));
        selection.png = new File([bytes], "qr.png", {type:"image/png"});
        validateQrFile(selection.png);
        const preview = $("newQrPreview");
        preview.src = crop;
        preview.style.display = "block";
        setBannerState("qrStateBanner", "clear");
    } catch (error) {
        if (qrSelection !== selection) return;
        input.value = "";
        clearQrPreview();
        setBannerState("qrStateBanner", "error", error.message);
    } finally {
        if (!qrSelection || qrSelection === selection) button.disabled = false;
    }
}

async function uploadQrImage() {
    const token = getToken();
    const input = $("qrFileInput");
    const button = $("uploadQrButton");
    const file = input.files[0];

    if (!token) {
        setBannerState(
            "qrStateBanner",
            "error",
            "Vui lòng đăng nhập Admin."
        );
        return;
    }

    try {
        validateQrFile(file);
    } catch (error) {
        setBannerState(
            "qrStateBanner",
            "error",
            error.message
        );
        return;
    }

    if (input.disabled || qrSelection?.file !== file || !qrSelection.png) {
        setBannerState("qrStateBanner", "error", "Vui lòng chờ ảnh xem trước hoặc chọn lại ảnh QR.");
        return;
    }
    if (!confirm("Bạn có chắc muốn thay đổi ảnh QR thanh toán?")) {
        return;
    }

    const formData = new FormData();
    formData.append("file", qrSelection.png);

    button.disabled = true;
    input.disabled = true;

    setBannerState(
        "qrStateBanner",
        "loading",
        "Đang cập nhật ảnh QR..."
    );

    try {
        await apiRequest("/payments/bank-transfer/qr", {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: formData
        });

        input.value = "";
        clearQrPreview();

        if (!await loadQrSettings()) return;

        setBannerState(
            "qrStateBanner",
            "success",
            "Cập nhật ảnh QR thành công."
        );

    } catch (error) {
        setBannerState(
            "qrStateBanner",
            "error",
            error.message
        );
    } finally {
        button.disabled = false;
        input.disabled = false;
    }
}
