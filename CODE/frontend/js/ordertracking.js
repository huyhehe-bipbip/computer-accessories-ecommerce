"use strict";

/* TechGear - Guest Order Tracking. Needs js/orders.js (window.TGOrders). */
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("lookupForm");
    const result = document.getElementById("result");
    const button = document.getElementById("lookupButton");
    const { call, detailHTML, esc } = window.TGOrders;

    const box = (html, error) => { result.innerHTML = `<div class="state-box${error ? " error" : ""}">${html}</div>`; };

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const orderId = document.getElementById("orderId").value.trim();
        const phone = document.getElementById("phone").value.trim();

        if (!/^[1-9]\d{0,8}$/.test(orderId)) return box("Please enter a valid order number.", true);
        if (!/^0[0-9]{9}$/.test(phone)) return box("Phone number must have 10 digits and start with 0.", true);

        button.disabled = true;
        button.textContent = "Searching...";
        box("Looking up your order...");

        try {
            const order = await call("/guest/lookup", {
                method: "POST",
                body: JSON.stringify({ order_id: Number(orderId), phone_number: phone })
            });
            result.innerHTML = detailHTML(order);
            result.scrollIntoView?.({ behavior: "smooth", block: "start" });
        } catch (e) {
            if (e.status === 404) {
                box(`<h2>Order not found</h2><p>Check the order number and phone number used at checkout. If you ordered while signed in, <a class="order-link" href="orders.html">open My Orders</a>.</p>`, true);
            } else if (e.status === 429) {
                box(`<h2>Too many attempts</h2><p>Please wait about 15 minutes and try again.</p>`, true);
            } else {
                box(esc(e.message), true);
            }
        } finally {
            button.disabled = false;
            button.textContent = "Track order";
        }
    });
});
