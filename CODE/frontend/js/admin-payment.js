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

let qrPreviewUrl = null;

async function loadQrSettings() {
    setBannerState(
        "qrStateBanner",
        "loading",
        "Đang tải cấu hình QR..."
    );

    try {
        const data = await apiRequest("/payments/options");

        const available = data.bank_transfer_available === true;
        const uploaded = data.qr_uploaded === true;

        $("qrAvailability").textContent =
            available ? "Đã kích hoạt" : "Chưa kích hoạt";

        $("qrAvailability").style.color =
            available ? "#15803d" : "#dc2626";

        $("qrUploadedStatus").textContent =
            uploaded ? "Đã có ảnh QR" : "Chưa có ảnh QR";

        const image = $("currentQrImage");
        const empty = $("qrImageEmpty");

        if (uploaded) {
            image.onerror = () => {
                image.style.display = "none";
                empty.textContent = "Không tải được ảnh QR.";
                empty.style.display = "block";
            };

            image.src =
                API_URL + "/payments/bank-transfer/qr?t=" + Date.now();

            image.style.display = "block";
            empty.style.display = "none";
        } else {
            image.removeAttribute("src");
            image.style.display = "none";
            empty.textContent = "Chưa có ảnh QR";
            empty.style.display = "block";
        }

        setBannerState(
            "qrStateBanner",
            "success",
            "Đã tải cấu hình QR thành công."
        );

    } catch (error) {
        setBannerState(
            "qrStateBanner",
            "error",
            error.message
        );
    }
}

function validateQrFile(file) {
    if (!file) {
        throw new Error("Vui lòng chọn ảnh QR.");
    }

    if (!["image/png", "image/jpeg"].includes(file.type)) {
        throw new Error("Chỉ hỗ trợ ảnh PNG hoặc JPEG.");
    }

    if (file.size === 0 || file.size > 2 * 1024 * 1024) {
        throw new Error("Ảnh phải có dung lượng từ 1 byte đến 2 MB.");
    }
}

function clearQrPreview() {
    if (qrPreviewUrl) {
        URL.revokeObjectURL(qrPreviewUrl);
        qrPreviewUrl = null;
    }

    const preview = $("newQrPreview");
    preview.removeAttribute("src");
    preview.style.display = "none";
}

function previewQrFile() {
    const input = $("qrFileInput");
    const file = input.files[0];

    clearQrPreview();

    if (!file) return;

    try {
        validateQrFile(file);

        qrPreviewUrl = URL.createObjectURL(file);

        const preview = $("newQrPreview");

        preview.onerror = () => {
            clearQrPreview();
            input.value = "";

            setBannerState(
                "qrStateBanner",
                "error",
                "Không thể đọc ảnh đã chọn."
            );
        };

        preview.src = qrPreviewUrl;
        preview.style.display = "block";

        setBannerState(
            "qrStateBanner",
            "clear"
        );

    } catch (error) {
        input.value = "";

        setBannerState(
            "qrStateBanner",
            "error",
            error.message
        );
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

    if (!confirm("Bạn có chắc muốn thay đổi ảnh QR thanh toán?")) {
        return;
    }

    const formData = new FormData();
    formData.append("file", file);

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

        await loadQrSettings();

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
