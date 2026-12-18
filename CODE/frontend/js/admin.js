"use strict";

// Ignore late responses when a second search finishes first.
const revisions = new Map();
function latest(key) {
    const revision = Symbol();
    revisions.set(key, revision);
    return () => revisions.get(key) === revision;
}

const statusLabels = {
    Pending: "Chờ xử lý", Processing: "Đang xử lý", Shipping: "Đang giao",
    Completed: "Hoàn thành", Cancelled: "Đã hủy"
};
const palette = ["#d97706", "#6366f1", "#2563eb", "#059669", "#dc2626"];

function emptyRow(columns, text) {
    return `<tr><td colspan="${columns}" class="empty-state-box">${escapeHTML(text)}</td></tr>`;
}

function showOrders() {
    $("orderSearch").value = "";
    switchSection("section-orders");
}

function showRecent(list) {
    const sorted = [...list].sort((a,b) =>
        Date.parse(b.created_at) - Date.parse(a.created_at) || b.order_id - a.order_id);
    $("recent").innerHTML = sorted.slice(0,5).map(o => `
        <tr>
            <td><button class="link" onclick="viewOrder(${Number(o.order_id)})">TG-${Number(o.order_id)}</button></td>
            <td>${escapeHTML(o.customer_name)}</td>
            <td>${formatDate(o.created_at)}</td>
            <td><strong>${formatPrice(o.total_amount)}</strong></td>
            <td><span class="pill ${escapeHTML(o.order_status)}">${escapeHTML(statusLabels[o.order_status] || o.order_status)}</span></td>
        </tr>`).join("") || emptyRow(5,"Chưa có đơn hàng");

    const counts = new Map(Object.keys(statusLabels).map(k => [k,0]));
    for (const order of list) {
        const key = order.order_status || "Pending";
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    let start = 0;
    const stops = [];
    const rows = Array.from(counts, ([key,n], i) => {
        const end = start + 100*n/(list.length || 1);
        const color = palette[i] || "#94a3b8";
        stops.push(`${color} ${start}% ${end}%`);
        start = end;
        return `<div class="status-row"><i style="background:${color}"></i>${escapeHTML(statusLabels[key] || key)}<b>${n}</b></div>`;
    });
    $("distribution").innerHTML = `<div class="ring" style="background:${list.length ? 'conic-gradient('+stops.join(',')+')' : '#e2e8f0'}">
        <strong>${list.length}<small>đơn hàng</small></strong></div><div>${rows.join("")}</div>`;
}

async function loadOrders() {
    const current = latest("orders");
    const keyword = $("orderSearch").value.trim();
    // Match full IDs exactly. Preserve leading zeroes for phone searches.
    const match = /^TG-(\d+)$/i.exec(keyword) || /^([1-9]\d{0,8})$/.exec(keyword);
    const search = match ? String(Number(match[1])) : keyword;
    setBannerState("orderStateBanner","loading","Đang tải đơn hàng…");
    try {
        const data = await apiRequest("/orders?search=" + encodeURIComponent(search));
        if (!current()) return;
        orders = match ? data.filter(o => String(o.order_id) === search) : data;
        renderOrders();
        setBannerState("orderStateBanner","clear");
    } catch (error) {
        if (!current()) return;
        orders = [];
        renderOrders();
        setBannerState("orderStateBanner","error",error.message);
    }
}

async function loadTrend() {
    const current = latest("trend");
    const plot = $("trend");
    plot.textContent = "Đang tải…";
    try {
        const data = await apiRequest("/admin/sales-report?period=" + $("trendPeriod").value);
        if (!current()) return;
        const rows = data.breakdown.slice(-7);
        if (!rows.length) {
            plot.textContent = "Chưa có đơn hàng trong kỳ.";
            return;
        }
        const highest = Math.max(1,...rows.map(r => Math.max(r.valid_revenue,r.completed_revenue)));
        const compact = n => new Intl.NumberFormat("vi-VN",{notation:"compact",maximumFractionDigits:1}).format(n);
        plot.innerHTML = `<div class="scale">${[1,.75,.5,.25,0].map(x => '<span>'+compact(highest*x)+'</span>').join("")}</div>
            <div class="bars">${rows.map(r => {
                const hint = r.label + " · Chưa hủy " + formatPrice(r.valid_revenue) + " · Hoàn thành " + formatPrice(r.completed_revenue);
                return `<div class="period" tabindex="0" aria-label="${escapeHTML(hint)}" data-hint="${escapeHTML(hint)}">
                    <i style="height:${100*r.valid_revenue/highest}%"></i><i style="height:${100*r.completed_revenue/highest}%"></i>
                    <span>${escapeHTML(r.label.slice(0, $("trendPeriod").value === "month" ? 7 : 5))}</span></div>`;
            }).join("")}</div>`;
    } catch (error) {
        if (current()) plot.textContent = error.message;
    }
}

async function refreshDashboard() {
    const current = latest("recent");
    $("today").textContent = new Date().toLocaleDateString("vi-VN",{dateStyle:"full"});
    loadStatistics();
    loadTrend();
    $("recent").innerHTML = emptyRow(5,"Đang tải…");
    $("distribution").textContent = "Đang tải…";
    try {
        const list = await apiRequest("/orders");
        if (current()) showRecent(list);
    } catch (error) {
        if (!current()) return;
        $("recent").innerHTML = emptyRow(5,error.message);
        $("distribution").textContent = error.message;
    }
}

async function loadCustomers(message = "") {
    const current = latest("customers");
    setBannerState("customerStateBanner","loading","Đang tải khách hàng…");
    try {
        const data = await apiRequest("/customers?search="+encodeURIComponent($("customerSearch").value.trim()));
        if (!current()) return;
        $("customerCount").textContent = data.length + " tài khoản";
        $("customerList").innerHTML = data.map(c => `
            <tr>
                <td><strong>${escapeHTML(c.full_name)}</strong></td>
                <td>${escapeHTML(c.email)}</td>
                <td>${escapeHTML(c.phone_number || "—")}</td>
                <td><span class="pill ${c.is_active ? 'Completed':'Cancelled'}">${c.is_active ? "Hoạt động":"Đã khóa"}</span></td>
                <td><div class="actions-row">
                    <button class="btn btn-outline btn-sm" onclick="customerDetail(${Number(c.user_id)})">Chi tiết</button>
                    <button class="btn btn-dark btn-sm" onclick="toggleCustomer(${Number(c.user_id)},${!c.is_active},this)">${c.is_active ? "Khóa":"Mở khóa"}</button>
                </div></td>
            </tr>`).join("") || emptyRow(5,"Không tìm thấy khách hàng.");
        setBannerState("customerStateBanner",message ? "success":"clear",message);
    } catch (error) {
        if (!current()) return;
        $("customerCount").textContent = "—";
        $("customerList").replaceChildren();
        setBannerState("customerStateBanner","error",error.message);
    }
}

async function customerDetail(id) {
    const current = latest("detail");
    const detail = $("customerDetail");
    detail.textContent = "Đang tải…";
    $("customerDialog").showModal();
    try {
        const c = await apiRequest("/customers/"+id);
        if (!current()) return;
        const fields = {"Họ tên":c.full_name,"Email":c.email,"Điện thoại":c.phone_number,
            "Địa chỉ":c.address,"Ngày tạo":formatDate(c.created_at),"Trạng thái":c.is_active ? "Hoạt động":"Đã khóa"};
        detail.innerHTML = Object.entries(fields).map(([k,v]) => `<p><strong>${k}</strong> ${escapeHTML(v || "—")}</p>`).join("");
    } catch (error) {
        if (current()) detail.textContent = error.message;
    }
}

async function toggleCustomer(id,active,button) {
    const action = active ? "Mở khóa":"Khóa";
    const name = button.closest("tr").cells[0].textContent;
    if (!confirm(action+" tài khoản "+name+"?")) return;
    button.disabled = true;
    try {
        await apiRequest("/customers/"+id+"/status",{method:"PUT",body:JSON.stringify({is_active:active})});
        await loadCustomers(action+" tài khoản thành công.");
    } catch (error) {
        setBannerState("customerStateBanner","error",error.message);
    } finally {
        button.disabled = false;
    }
}

for (const [name,load] of [["order",loadOrders],["customer",loadCustomers]]) {
    const form = $(name+"SearchSlot");
    form.onsubmit = event => { event.preventDefault(); load(); };
    form.onreset = () => setTimeout(load,0);
    $(name+"Search").oninput = event => { if (!event.target.value) load(); };
}

document.addEventListener("keydown", e => { if (e.key === "Escape") closeSidebar(); });
window.addEventListener("storage",e => {
    if (!e.key || ["techgear_user","techgear_token"].includes(e.key)) location.reload();
});
window.addEventListener("pageshow",e => { if (e.persisted) location.reload(); });

async function startAdmin() {
    if (!Auth.isLoggedIn()) return location.replace("account.html");
    if (!Auth.isAdmin()) return goHome();
    try {
        const user = await apiRequest("/users/profile");
        if (user.role !== "Admin" || !user.is_active) return goHome();
        $("adminName").textContent = user.full_name || "Admin";
        $("initial").textContent = (user.full_name || "A").trim().charAt(0).toUpperCase();
        $("gate").hidden = true;
        $("workspace").hidden = false;
        document.querySelectorAll(".state-banner").forEach(el => el.setAttribute("role","status"));
        setChartType("bar");
        switchSection(sessionStorage.getItem("techgear_admin_qr_section") === "1" ? "section-qr-payment" : "section-dashboard");
        // Mount the existing coupon editor only after verifying the administrator.
        const script = document.createElement("script");
        script.src = "js/admin-coupons.js";
        script.onerror = () => { $("couponAdmin").textContent = "Không tải được giao diện mã giảm giá. Hãy tải lại trang."; };
        document.head.append(script);
        loadCategories();
        loadProducts();
    } catch (error) {
        $("gate").textContent = "Không thể mở trang quản trị. " + error.message;
    }
}
startAdmin();

function openEditor(key) {
    const dialog = $(key+"Editor");
    const banner = $(key+"StateBanner");
    setBannerState(banner.id,"clear");
    dialog.prepend(banner);
    dialog.showModal();
}

for (const key of ["product","category"]) {
    const dialog = $(key+"Editor");
    dialog.addEventListener("close", () => {
        const banner = $(key+"StateBanner");
        dialog.before(banner);
        if (banner.classList.contains("error")) setBannerState(banner.id,"clear");
        if (key === "product") resetForm();
        else resetCategoryForm();
    });
}

// The coupon module calls this handler for expired sessions and denied access.
function leaveAdmin(status) {
    $("workspace").hidden = true;
    if (status === 401) {
        Auth.clearSession();
        location.replace("account.html");
    } else {
        goHome();
    }
}
