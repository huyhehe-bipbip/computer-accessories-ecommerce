"use strict";
(() => {
 const $ = id => document.getElementById(id);
 const api = window.TechGearAPI;
 const money = n => new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(n);
 const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let cart, busy=false;
 const checkout = document.querySelector('.checkout-button');
 function message(text,error=false){$('cartMessage').textContent=text;$('cartMessage').hidden=!text;$('cartMessage').classList.toggle('error',error);}
 function render(){
 const items=cart.items;
 $('cartCount').textContent=$('summaryQuantity').textContent=cart.total_items;
 $('itemCount').textContent=`${cart.total_items} items`;
 $('summarySubtotal').textContent=$('summaryTotal').textContent=money(cart.subtotal);
 $('emptyCart').hidden=items.length!==0;$('cartLayout').hidden=items.length===0;
 document.querySelector('.member-notice p').textContent=cart.is_admin?'Admin accounts do not have a shopping cart.':String(cart.customer_type).toLowerCase()==='member'?'Your member prices are applied.':'Sign in to access member pricing.';
 checkout.hidden=!cart.can_checkout;
 $('cartItems').innerHTML=items.map(i=>`<tr><td><div class="product-info"><div class="product-image"><span aria-hidden="true">📦</span></div><div class="product-description"><a class="product-name" href="product-details.html?id=${Number(i.product_id)}&source=api">${esc(i.product_name)}</a><p class="stock-label">${i.is_available?`${Number(i.stock_quantity)} available`:'Unavailable / insufficient stock'}</p></div></div></td><td data-label="Price">${money(i.unit_price)}</td><td data-label="Quantity"><div class="quantity-control"><button data-id="${Number(i.cart_id)}" data-action="minus" ${i.quantity<=1||!i.is_active?'disabled':''}>−</button><span>${Number(i.quantity)}</span><button data-id="${Number(i.cart_id)}" data-action="plus" ${i.quantity>=i.stock_quantity||!i.is_active?'disabled':''}>+</button></div></td><td class="item-subtotal" data-label="Subtotal">${money(i.subtotal)}</td><td data-label="Action"><button class="remove-button" data-id="${Number(i.cart_id)}" data-action="remove">Remove</button></td></tr>`).join('');
 items.forEach((i,n)=>{const box=$('cartItems').rows[n].querySelector('.product-image');try{if(!i.image_url)return;const url=new URL(api.normalizeImageUrl(i.image_url));if(!['http:','https:'].includes(url.protocol))return;const img=new Image();img.alt=i.product_name;img.onload=()=>box.replaceChildren(img);img.src=url.href;}catch{}});
 }
 async function load(){cart=await api.getCart();if(!Array.isArray(cart.items))throw new Error('Invalid cart response.');render();}
 async function run(action){if(busy)return;busy=true;checkout.hidden=true;message('Updating cart...');try{await action();await load();message('');}catch(e){message(e.status===401?'Please sign in again.':e.message,true);try{await load();}catch{ $('cartLayout').hidden=true;$('emptyCart').hidden=true;$('cartCount').textContent='?';}}finally{busy=false;}}
 $('cartItems').addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b||busy||!cart)return;const i=cart.items.find(x=>Number(x.cart_id)===Number(b.dataset.id));if(!i)return;run(()=>b.dataset.action==='remove'?api.removeCartItem(i.cart_id):api.updateCartItem(i.cart_id,Number(i.quantity)+(b.dataset.action==='plus'?1:-1)));});
 $('clearCart').addEventListener('click',()=>{if(!cart||busy||!confirm('Remove all items from your cart?'))return;run(async()=>{for(const i of cart.items)await api.removeCartItem(i.cart_id);});});
 checkout.addEventListener('click',e=>{if(busy||!cart?.can_checkout)e.preventDefault();});
 $('currentYear').textContent=new Date().getFullYear();
 window.addEventListener('authChanged',()=>run(async()=>{}));
 window.addEventListener('pageshow',e=>{if(e.persisted)run(async()=>{});});
 run(async()=>{});
})();
