"use strict";

// =========================================
// TECHGEAR ADMIN - QUAN LY MA GIAM GIA (TASK-04)
// Module doc lap: chi can <section id="couponAdmin"></section>
// va file nay + css/admin-coupons.css. Dung Coupon API co san:
//   GET/POST api/coupons, PUT api/coupons/{id}, PUT api/coupons/{id}/status
// Tu dong dung JWT cua Admin dang dang nhap (Auth.getToken()).
// =========================================

(() => {
    const API_URL = "http://localhost:5262/api";
    const CODE_RE = /^[A-Za-z0-9_-]{1,50}$/;
    const MAX_AMOUNT = 9999999999999999.99;

    let coupons = [];
    let editing = null;
    let busy = false;
    let root = null;

    const $ = id => root.querySelector(`#${id}`);

    const escapeHtml = value => String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );

    const money = value =>
        Number(value || 0).toLocaleString("vi-VN") + " đ";

    // =========================================
    // API
    // =========================================

    function getToken() {
        return window.Auth?.getToken?.() ||
            localStorage.getItem("techgear_token");
    }

    async function request(path, options = {}) {
        const headers = {
            Accept: "application/json",
            Authorization: `Bearer ${getToken()}`
        };

        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        const response = await fetch(`${API_URL}${path}`, {
            method: options.method || "GET",
            headers,
            body: options.body === undefined
                ? undefined
                : JSON.stringify(options.body)
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            const firstError = data?.errors
                ? Object.values(data.errors).flat()[0]
                : null;
            const error = new Error(
                data?.message ||
                firstError ||
                data?.title ||
                `Lỗi API: ${response.status}`
            );

            error.status = response.status;
            throw error;
        }

        return data;
    }

    function describeError(error) {
        if (error instanceof TypeError) {
            return "Không thể kết nối tới máy chủ. Hãy kiểm tra API và thử lại.";
        }

        if (error.status === 401 || error.status === 403) {
            window.leaveAdmin?.(error.status);

            return "Phiên đăng nhập đã hết hạn hoặc tài khoản không có quyền Admin.";
        }

        return error.message;
    }

    // =========================================
    // TRANG THAI MA GIAM GIA
    // =========================================

    function statusOf(coupon) {
        const now = new Date();

        if (!coupon.is_active) {
            return { key: "off", label: "Đã tắt" };
        }

        if (coupon.start_date && now < new Date(coupon.start_date)) {
            return { key: "soon", label: "Chưa bắt đầu" };
        }

        if (coupon.end_date && now >= new Date(coupon.end_date)) {
            return { key: "expired", label: "Hết hạn" };
        }

        if (
            coupon.usage_limit != null &&
            coupon.used_count >= coupon.usage_limit
        ) {
            return { key: "full", label: "Hết lượt" };
        }

        return { key: "active", label: "Đang hoạt động" };
    }

    function discountText(coupon) {
        return String(coupon.discount_type).toLowerCase() === "percent"
            ? `${Number(coupon.discount_value)}%`
            : money(coupon.discount_value);
    }

    function formatDate(value) {
        if (!value) {
            return "—";
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? "—"
            : date.toLocaleString("vi-VN", {
                dateStyle: "short",
                timeStyle: "short"
            });
    }

    // "2026-12-20T10:30:00" -> "2026-12-20T10:30" (input datetime-local)
    const toInputDate = value => value ? String(value).slice(0, 16) : "";

    // Gui gio dia phuong, khong doi sang UTC.
    const fromInputDate = value => value ? `${value}:00` : null;

    // =========================================
    // MESSAGES
    // =========================================

    function setMessage(text, type = "") {
        const box = $("couponMessage");

        box.textContent = text || "";
        box.className = `coupon-message ${type}`.trim();
        box.hidden = !text;
    }

    function setFormMessage(text) {
        const box = $("couponFormMessage");

        box.textContent = text || "";
        box.hidden = !text;
    }

    // =========================================
    // LIST
    // =========================================

    function showState(text, retry = false) {
        const body = $("couponRows");

        body.innerHTML =
            `<tr><td colspan="8" class="coupon-state">${escapeHtml(text)}` +
            (retry
                ? ' <button type="button" class="coupon-link" ' +
                  'data-action="reload">Thử lại</button>'
                : "") +
            "</td></tr>";
    }

    function filteredCoupons() {
        const keyword = $("couponSearch").value.trim().toUpperCase();
        const status = $("couponStatusFilter").value;

        return coupons.filter(coupon =>
            (!keyword || coupon.coupon_code.includes(keyword)) &&
            (!status || statusOf(coupon).key === status)
        );
    }

    function renderList() {
        const list = filteredCoupons();

        $("couponCount").textContent =
            `${list.length}/${coupons.length} mã`;

        if (coupons.length === 0) {
            showState("Chưa có mã giảm giá nào. Hãy tạo mã đầu tiên.");
            return;
        }

        if (list.length === 0) {
            showState("Không tìm thấy mã giảm giá phù hợp.");
            return;
        }

        $("couponRows").innerHTML = list.map(coupon => {
            const status = statusOf(coupon);
            const limit = coupon.usage_limit == null
                ? "Không giới hạn"
                : coupon.usage_limit;

            return `<tr>
                <td data-label="Mã"><strong>${escapeHtml(coupon.coupon_code)}</strong></td>
                <td data-label="Giảm giá">${escapeHtml(discountText(coupon))}</td>
                <td data-label="Đơn tối thiểu">${money(coupon.min_order_amount)}</td>
                <td data-label="Giảm tối đa">${coupon.max_discount_amount == null ? "—" : money(coupon.max_discount_amount)}</td>
                <td data-label="Đã dùng">${Number(coupon.used_count)} / ${escapeHtml(limit)}</td>
                <td data-label="Hiệu lực">${formatDate(coupon.start_date)}<br>→ ${formatDate(coupon.end_date)}</td>
                <td data-label="Trạng thái"><span class="coupon-badge ${status.key}">${status.label}</span></td>
                <td data-label="Thao tác" class="coupon-actions">
                    <button type="button" data-action="edit" data-id="${Number(coupon.coupon_id)}">Sửa</button>
                    <button type="button" data-action="toggle" data-id="${Number(coupon.coupon_id)}"
                            class="${coupon.is_active ? "danger" : "success"}">
                        ${coupon.is_active ? "Vô hiệu hóa" : "Kích hoạt"}
                    </button>
                </td>
            </tr>`;
        }).join("");
    }

    async function load(message = "") {
        showState("Đang tải danh sách mã giảm giá...");
        setMessage("");

        try {
            const data = await request("/coupons");

            coupons = Array.isArray(data) ? data : [];
            renderList();

            if (message) {
                setMessage(message, "success");
            }
        } catch (error) {
            coupons = [];
            showState(describeError(error), true);
        }
    }

    // =========================================
    // FORM
    // =========================================

    function syncTypeUi() {
        const percent = $("couponType").value === "Percent";

        $("couponValueLabel").textContent = percent
            ? "Phần trăm giảm (%) *"
            : "Số tiền giảm (đ) *";
        $("couponValue").max = percent ? "100" : String(MAX_AMOUNT);
        $("couponMaxHint").textContent = percent
            ? "Nên đặt trần giảm khi giảm theo %."
            : "Không bắt buộc.";
    }

    function openForm(coupon = null) {
        editing = coupon;
        setFormMessage("");

        $("couponFormTitle").textContent = coupon
            ? `Chỉnh sửa mã ${coupon.coupon_code}`
            : "Thêm mã giảm giá";
        $("couponCode").value = coupon ? coupon.coupon_code : "";
        $("couponCode").disabled = Boolean(coupon);
        $("couponType").value = coupon
            ? (String(coupon.discount_type).toLowerCase() === "percent"
                ? "Percent"
                : "Fixed")
            : "Percent";
        $("couponValue").value = coupon ? coupon.discount_value : "";
        $("couponMin").value = coupon ? coupon.min_order_amount : 0;
        $("couponMax").value = coupon?.max_discount_amount ?? "";
        $("couponLimit").value = coupon?.usage_limit ?? "";
        $("couponStart").value = coupon ? toInputDate(coupon.start_date) : "";
        $("couponEnd").value = coupon ? toInputDate(coupon.end_date) : "";
        $("couponActive").checked = coupon ? coupon.is_active : true;
        $("couponLimitHint").textContent = coupon
            ? `Đã dùng ${Number(coupon.used_count)} lượt. Giới hạn không được nhỏ hơn số này.`
            : "Để trống nếu không giới hạn.";

        syncTypeUi();

        $("couponForm").hidden = false;
        $("couponForm").scrollIntoView({ block: "nearest" });
        (coupon ? $("couponValue") : $("couponCode")).focus();
    }

    function closeForm() {
        editing = null;
        $("couponForm").hidden = true;
        setFormMessage("");
    }

    const numberOrNull = value => value === "" ? null : Number(value);

    // Kiem tra giong Backend de bao loi ngay, Backend van kiem tra lai.
    function readAndValidate() {
        const code = $("couponCode").value.trim().toUpperCase();
        const type = $("couponType").value;
        const value = Number($("couponValue").value);
        const min = $("couponMin").value === ""
            ? 0
            : Number($("couponMin").value);
        const max = numberOrNull($("couponMax").value);
        const limit = numberOrNull($("couponLimit").value);
        const start = $("couponStart").value;
        const end = $("couponEnd").value;

        if (!editing && !CODE_RE.test(code)) {
            return { error: "Mã giảm giá chỉ gồm chữ, số, dấu _ hoặc - (tối đa 50 ký tự).", field: "couponCode" };
        }

        if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT) {
            return { error: "Giá trị giảm phải lớn hơn 0.", field: "couponValue" };
        }

        if (type === "Percent" && value > 100) {
            return { error: "Phần trăm giảm không được vượt quá 100.", field: "couponValue" };
        }

        if (!Number.isFinite(min) || min < 0) {
            return { error: "Giá trị đơn tối thiểu không được âm.", field: "couponMin" };
        }

        if (max !== null && (!Number.isFinite(max) || max <= 0)) {
            return { error: "Số tiền giảm tối đa phải lớn hơn 0 (hoặc để trống).", field: "couponMax" };
        }

        if (limit !== null) {
            if (!Number.isInteger(limit) || limit <= 0) {
                return { error: "Giới hạn sử dụng phải là số nguyên lớn hơn 0 (hoặc để trống).", field: "couponLimit" };
            }

            if (editing && limit < editing.used_count) {
                return { error: `Giới hạn không được nhỏ hơn số lượt đã dùng (${editing.used_count}).`, field: "couponLimit" };
            }
        }

        if (start && end && new Date(end) <= new Date(start)) {
            return { error: "Ngày kết thúc phải sau ngày bắt đầu.", field: "couponEnd" };
        }

        return {
            body: {
                coupon_code: editing ? editing.coupon_code : code,
                discount_type: type,
                discount_value: value,
                min_order_amount: min,
                max_discount_amount: max,
                usage_limit: limit,
                start_date: fromInputDate(start),
                end_date: fromInputDate(end),
                is_active: $("couponActive").checked
            }
        };
    }

    async function saveCoupon(event) {
        event.preventDefault();

        if (busy) {
            return;
        }

        const result = readAndValidate();

        if (result.error) {
            setFormMessage(result.error);
            $(result.field).focus();
            return;
        }

        busy = true;
        const submit = $("couponSubmit");

        submit.disabled = true;
        submit.textContent = "Đang lưu...";
        setFormMessage("");

        try {
            const wasEditing = Boolean(editing);

            if (wasEditing) {
                await request(`/coupons/${editing.coupon_id}`, {
                    method: "PUT",
                    body: result.body
                });
            } else {
                await request("/coupons", {
                    method: "POST",
                    body: result.body
                });
            }

            closeForm();
            await load(
                wasEditing
                    ? "Cập nhật mã giảm giá thành công."
                    : "Tạo mã giảm giá thành công."
            );
        } catch (error) {
            setFormMessage(describeError(error));
        } finally {
            busy = false;
            submit.disabled = false;
            submit.textContent = "Lưu mã giảm giá";
        }
    }

    // =========================================
    // KICH HOAT / VO HIEU HOA
    // =========================================

    async function toggleCoupon(id, button) {
        const coupon = coupons.find(c => c.coupon_id === id);

        if (!coupon || busy) {
            return;
        }

        const next = !coupon.is_active;

        if (
            !next &&
            !window.confirm(
                `Vô hiệu hóa mã ${coupon.coupon_code}? ` +
                "Khách sẽ không dùng được mã này khi thanh toán."
            )
        ) {
            return;
        }

        busy = true;
        button.disabled = true;

        try {
            await request(`/coupons/${id}/status`, {
                method: "PUT",
                body: { is_active: next }
            });

            await load(
                next
                    ? `Đã kích hoạt mã ${coupon.coupon_code}.`
                    : `Đã vô hiệu hóa mã ${coupon.coupon_code}.`
            );
        } catch (error) {
            setMessage(describeError(error), "error");
            button.disabled = false;
        } finally {
            busy = false;
        }
    }

    // =========================================
    // INIT
    // =========================================

    function mount() {
        root = document.getElementById("couponAdmin");

        if (!root) {
            return;
        }

        root.classList.add("coupon-admin");
        root.innerHTML = `
            <h2 class="section-title">Quản lý mã giảm giá</h2>
            <p class="hint">Tạo, chỉnh sửa, kích hoạt hoặc vô hiệu hóa mã giảm giá cho khách hàng.</p>

            <div class="coupon-toolbar">
                <input id="couponSearch" type="search" placeholder="Tìm theo mã..." aria-label="Tìm mã giảm giá">
                <select id="couponStatusFilter" aria-label="Lọc theo trạng thái">
                    <option value="">Tất cả trạng thái</option>
                    <option value="active">Đang hoạt động</option>
                    <option value="off">Đã tắt</option>
                    <option value="soon">Chưa bắt đầu</option>
                    <option value="expired">Hết hạn</option>
                    <option value="full">Hết lượt</option>
                </select>
                <button type="button" id="couponReload" class="secondary">Tải lại</button>
                <button type="button" id="couponAdd">+ Thêm mã giảm giá</button>
                <span id="couponCount" class="coupon-count"></span>
            </div>

            <div id="couponMessage" class="coupon-message" role="status" aria-live="polite" hidden></div>

            <form id="couponForm" class="coupon-form" novalidate hidden>
                <h3 id="couponFormTitle">Thêm mã giảm giá</h3>
                <div class="coupon-grid">
                    <div class="field">
                        <label for="couponCode">Mã giảm giá *</label>
                        <input id="couponCode" maxlength="50" autocomplete="off" placeholder="VD: SALE10">
                        <small>Chữ, số, dấu _ hoặc -. Không đổi được sau khi tạo.</small>
                    </div>
                    <div class="field">
                        <label for="couponType">Loại giảm giá *</label>
                        <select id="couponType">
                            <option value="Percent">Phần trăm (%)</option>
                            <option value="Fixed">Số tiền cố định (đ)</option>
                        </select>
                    </div>
                    <div class="field">
                        <label for="couponValue" id="couponValueLabel">Phần trăm giảm (%) *</label>
                        <input id="couponValue" type="number" min="0" step="any">
                    </div>
                    <div class="field">
                        <label for="couponMin">Đơn hàng tối thiểu (đ)</label>
                        <input id="couponMin" type="number" min="0" step="1000" value="0">
                    </div>
                    <div class="field">
                        <label for="couponMax">Giảm tối đa (đ)</label>
                        <input id="couponMax" type="number" min="0" step="1000">
                        <small id="couponMaxHint"></small>
                    </div>
                    <div class="field">
                        <label for="couponLimit">Giới hạn lượt dùng</label>
                        <input id="couponLimit" type="number" min="1" step="1">
                        <small id="couponLimitHint"></small>
                    </div>
                    <div class="field">
                        <label for="couponStart">Bắt đầu</label>
                        <input id="couponStart" type="datetime-local">
                    </div>
                    <div class="field">
                        <label for="couponEnd">Kết thúc</label>
                        <input id="couponEnd" type="datetime-local">
                    </div>
                </div>
                <label class="coupon-check">
                    <input id="couponActive" type="checkbox" checked>
                    Kích hoạt mã giảm giá
                </label>
                <div id="couponFormMessage" class="coupon-message error" role="alert" hidden></div>
                <div class="coupon-form-actions">
                    <button type="submit" id="couponSubmit">Lưu mã giảm giá</button>
                    <button type="button" id="couponCancel" class="secondary">Hủy</button>
                </div>
            </form>

            <div class="coupon-table-wrap">
                <table class="coupon-table">
                    <thead>
                        <tr>
                            <th>Mã</th><th>Giảm giá</th><th>Đơn tối thiểu</th>
                            <th>Giảm tối đa</th><th>Đã dùng</th><th>Hiệu lực</th>
                            <th>Trạng thái</th><th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody id="couponRows"></tbody>
                </table>
            </div>`;

        $("couponForm").addEventListener("submit", saveCoupon);
        $("couponAdd").addEventListener("click", () => openForm());
        $("couponCancel").addEventListener("click", closeForm);
        $("couponReload").addEventListener("click", () => load());
        $("couponType").addEventListener("change", syncTypeUi);
        $("couponSearch").addEventListener("input", renderList);
        $("couponStatusFilter").addEventListener("change", renderList);

        // Ma giam gia luon viet hoa de khop Backend.
        $("couponCode").addEventListener("input", event => {
            event.target.value = event.target.value.toUpperCase();
        });

        $("couponRows").addEventListener("click", event => {
            const button = event.target.closest("button[data-action]");

            if (!button) {
                return;
            }

            const id = Number(button.dataset.id);

            if (button.dataset.action === "reload") {
                load();
            } else if (button.dataset.action === "edit") {
                const coupon = coupons.find(c => c.coupon_id === id);

                if (coupon) {
                    openForm(coupon);
                }
            } else if (button.dataset.action === "toggle") {
                toggleCoupon(id, button);
            }
        });

        load();
    }

    window.AdminCoupons = { reload: () => load() };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mount);
    } else {
        mount();
    }
})();
