"use strict";

/* TechGear - Order History & Order Details (Member) + shared helpers for Guest tracking.
   Backend: OrderTrackingController (api/order-tracking). */
(() => {
    const API = "http://localhost:5262/api/order-tracking";
    const $ = id => document.getElementById(id);

    const money = n => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(n) || 0);
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const when = v => v ? new Date(v).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-";

    const STATUSES = ["Pending", "Processing", "Shipping", "Completed", "Cancelled"];
    const safeStatus = s => STATUSES.includes(s) ? s : "Pending";
    const badge = s => `<span class="badge badge-${safeStatus(s).toLowerCase()}">${safeStatus(s)}</span>`;

    // ---------- API ----------
    async function call(path, options = {}) {
        const headers = { Accept: "application/json" };
        const token = localStorage.getItem("techgear_token");
        if (token) headers.Authorization = `Bearer ${token}`;
        if (options.body) headers["Content-Type"] = "application/json";

        let response;
        try {
            response = await fetch(API + path, { ...options, headers });
        } catch {
            const e = new Error("Cannot reach the server. Please try again.");
            e.status = 0;
            throw e;
        }

        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const e = new Error(data?.message || data?.title || `Request failed (${response.status})`);
            e.status = response.status;
            throw e;
        }
        return data;
    }

    // ---------- Shared rendering ----------
    function timelineHTML(t) {
        if (!t) return "";
        if (t.is_cancelled) return `<div class="cancelled-note">This order was cancelled.</div>`;
        const items = (t.steps || []).map(s =>
            `<li class="${s.is_completed ? "done" : ""} ${s.is_current ? "current" : ""}">${esc(safeStatus(s.status))}</li>`
        ).join("");
        return `<ol class="timeline" aria-label="Order progress">${items}</ol>`;
    }

    function detailHTML(o) {
        const rows = (o.order_items || []).map(i => {
            const img = i.image_url ? `<img src="${esc(window.TechGearAPI.normalizeImageUrl(i.image_url))}" alt="" loading="lazy">` : "";
            return `<tr>
                <td><div class="item-name">${img}<span>${esc(i.product_name || "Product #" + i.product_id)}</span></div></td>
                <td class="num">${money(i.unit_price)}</td>
                <td class="num">x ${Number(i.quantity)}</td>
                <td class="num">${money(i.line_total)}</td></tr>`;
        }).join("");

        const discount = Number(o.discount_amount) > 0
            ? `<div class="sum-row"><span>Discount${o.coupon_code ? " (" + esc(o.coupon_code) + ")" : ""}</span><span>-${money(o.discount_amount)}</span></div>` : "";

        return `
        <section class="panel">
            <h2>Order #${Number(o.order_id)} ${badge(o.order_status)}</h2>
            ${timelineHTML(o.tracking)}
        </section>
        <section class="panel">
            <h2>Delivery &amp; payment</h2>
            <dl class="info-grid">
                <div><dt>Placed on</dt><dd>${when(o.created_at)}</dd></div>
                <div><dt>Recipient</dt><dd>${esc(o.customer_name)}</dd></div>
                <div><dt>Phone</dt><dd>${esc(o.phone_number)}</dd></div>
                <div><dt>Address</dt><dd>${esc(o.shipping_address)}</dd></div>
                <div><dt>Payment method</dt><dd>${esc(o.payment_method || "-")}</dd></div>
                <div><dt>Payment status</dt><dd>${esc(o.payment_status || "-")}</dd></div>
            </dl>
        </section>
        <section class="panel">
            <h2>Items</h2>
            <table class="items-table">
                <thead><tr><th>Product</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Total</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <div style="margin-top:12px">
                <div class="sum-row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
                ${discount}
                <div class="sum-row"><span>Shipping</span><span>${money(o.shipping_fee)}</span></div>
                <div class="sum-row total"><span>Total</span><span>${money(o.total_amount)}</span></div>
            </div>
        </section>`;
    }

    function showState(text, kind = "") {
        const box = $("state");
        if (!box) return;
        box.hidden = !text;
        box.className = "state-box" + (kind ? " " + kind : "");
        box.innerHTML = text;
    }

    function requireMember(returnTo) {
        const auth = window.Auth;
        if (auth && auth.isLoggedIn() && !auth.isAdmin()) return true;
        if (auth && auth.isAdmin()) {
            showState("<h2>Members only</h2><p>Order history is available for member accounts.</p>", "error");
        } else {
            window.location.replace("account.html?redirect=" + encodeURIComponent(returnTo));
        }
        return false;
    }

    function handleError(e, returnTo) {
        if (e.status === 401) {
            window.Auth && window.Auth.clearSession();
            window.location.replace("account.html?redirect=" + encodeURIComponent(returnTo));
            return;
        }
        const msg = e.status === 404 ? "<h2>Order not found</h2><p>This order does not exist or is not in your account.</p>"
            : e.status === 403 ? "<h2>Members only</h2><p>Order history is available for member accounts.</p>"
            : `<h2>Something went wrong</h2><p>${esc(e.message)}</p>`;
        showState(msg + `<a class="primary-button" href="orders.html">Back to My Orders</a>`, "error");
    }

    // ---------- Order history ----------
    function initHistory() {
        if (!requireMember("orders.html")) return;
        let page = 1, pages = 1;

        async function load() {
            showState("Loading your orders...");
            $("ordersList").innerHTML = "";
            $("pager").hidden = true;
            const status = $("statusFilter").value;
            try {
                const d = await call(`/my-orders?page=${page}&page_size=10${status ? "&status=" + encodeURIComponent(status) : ""}`);
                pages = Math.max(1, d.total_pages || 1);
                if (!d.orders.length) {
                    showState(`<h2>No orders yet</h2><p>${status ? "No " + esc(status) + " orders found." : "When you place an order it will show up here."}</p><a class="primary-button" href="products.html">Start shopping</a>`);
                    return;
                }
                showState("");
                $("ordersList").innerHTML = d.orders.map(o => `
                    <a class="order-card" href="orderdetails.html?id=${Number(o.order_id)}" style="color:inherit">
                        <div><h3>Order #${Number(o.order_id)} ${badge(o.order_status)}</h3>
                            <p class="meta">${when(o.created_at)} · ${Number(o.item_count)} item(s) · ${esc(o.payment_method || "")}</p></div>
                        <div class="total">${money(o.total_amount)}<br><span class="order-link">View details &rarr;</span></div>
                    </a>`).join("");
                $("pager").hidden = pages <= 1;
                $("pageInfo").textContent = `Page ${page} of ${pages}`;
                $("prevPage").disabled = page <= 1;
                $("nextPage").disabled = page >= pages;
            } catch (e) { handleError(e, "orders.html"); }
        }

        $("statusFilter").addEventListener("change", () => { page = 1; load(); });
        $("prevPage").addEventListener("click", () => { if (page > 1) { page--; load(); } });
        $("nextPage").addEventListener("click", () => { if (page < pages) { page++; load(); } });
        load();
    }

    // ---------- Order details ----------
    async function initDetails() {
        const id = new URLSearchParams(location.search).get("id");
        const back = "orderdetails.html" + (/^\d+$/.test(id || "") ? "?id=" + id : "");
        if (!requireMember(back)) return;
        if (!/^[1-9]\d*$/.test(id || "")) {
            showState("<h2>Order not found</h2><p>The order number in the link is not valid.</p>", "error");
            return;
        }
        try {
            const o = await call(`/my-orders/${id}`);
            $("detailTitle").textContent = `Order #${Number(o.order_id)}`;
            showState("");
            $("detail").innerHTML = detailHTML(o);
        } catch (e) { handleError(e, back); }
    }

    // ---------- Header cart badge (no side effects for new visitors) ----------
    function cartBadge() {
        const el = $("cartCount");
        const api = window.TechGearAPI;
        const hasCart = localStorage.getItem("techgear_token") || localStorage.getItem("techgear_cart_session");
        if (!el || !api || !hasCart) return;
        api.getCart().then(c => { el.textContent = Number(c.total_items) || 0; }).catch(() => {});
    }

    window.TGOrders = { call, detailHTML, showState, esc };

    document.addEventListener("DOMContentLoaded", () => {
        const y = $("currentYear");
        if (y) y.textContent = new Date().getFullYear();
        cartBadge();
        const page = document.body.dataset.page;
        if (page === "history") initHistory();
        else if (page === "details") initDetails();
    });
})();
