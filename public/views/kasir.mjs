// views/kasir.mjs — layar Order Process: daftar pesanan, menu, keranjang,
// dan pemesanan lewat suara.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { $, $$, icon, esc, toast, timeAgo, formatClock } from '../ui.mjs';
import { formatRupiah, RULES } from '../../model.mjs';
import { openPayment, openNoteDialog, openCustomerDialog, openDiscountDialog, openOrderDetail, openCartNote, activePaymentVoice } from '../modals.mjs';
import { voice } from '../voice.mjs';
import { requireStaff } from '../auth.mjs';

let sari = { text: 'Selamat datang di Warung Mbak Sari. Mau makan di sini atau dibungkus, Kak?', tone: 'idle' };
let voiceBound = false;
// Salam pembuka hanya diputar sekali per sesi, saat tombol mic pertama kali ditekan.
let greeted = false;

export function render(root) {
  const data = store.data;
  const openOrders = (data.orders || []).filter((o) => ['open', 'in_process', 'ready'].includes(o.status));

  root.innerHTML = `
    <div class="pos">
      <div class="pos-main">
        ${renderTabs(openOrders)}
        ${renderOrderStrip(openOrders)}
        ${renderSari()}
        ${renderMenu()}
      </div>
      ${renderCart()}
    </div>
    <div class="save-bar" id="save-bar"></div>
  `;

  bind(root, openOrders);
  bindVoice();
  renderSaveBar(root);
}

function renderSaveBar(root) {
  const bar = root.querySelector('#save-bar');
  if (!bar) return;
  const count = store.draft.items.reduce((s, i) => s + i.qty, 0);
  // Kelas di wadah view dipakai CSS untuk menyisakan ruang bawah, supaya
  // save-bar mengambang tidak menutupi tombol Diskon/Catatan/Tahan.
  root.classList.toggle('has-savebar', count > 0);
  if (!count) {
    bar.className = 'save-bar';
    bar.innerHTML = '';
    return;
  }
  const staff = Boolean(store.staff);
  bar.className = 'save-bar has-items';
  bar.innerHTML = `
    <div class="sum"><span>${count} item</span><b>${formatRupiah(store.totals().total)}</b></div>
    <button class="btn primary" data-save-pay>${staff ? 'Proses Pembayaran' : 'Masuk untuk bayar'}</button>`;
  bar.querySelector('[data-save-pay]').addEventListener('click', () => openPayment());
}

// ---------------------------------------------------------------------------
// Tab tipe pesanan
// ---------------------------------------------------------------------------
function renderTabs(orders) {
  const counts = {
    all: orders.length,
    'dine-in': orders.filter((o) => o.type === 'dine-in').length,
    takeaway: orders.filter((o) => o.type === 'takeaway').length,
    delivery: orders.filter((o) => o.type === 'delivery').length,
  };
  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'dine-in', label: 'Dine in' },
    { id: 'takeaway', label: 'Take Away' },
    { id: 'delivery', label: 'Delivery' },
  ];
  return `<div class="seg" id="order-tabs">
    ${tabs.map((t) => `
      <button data-tab="${t.id}" class="${store.ui.orderTab === t.id ? 'active' : ''}">
        ${t.label}${counts[t.id] ? `<span class="badge">${counts[t.id]}</span>` : ''}
      </button>`).join('')}
  </div>`;
}

// ---------------------------------------------------------------------------
// Daftar pesanan berjalan
// ---------------------------------------------------------------------------
function renderOrderStrip(allOrders) {
  const filter = store.ui.orderTab;
  const orders = filter === 'all' ? allOrders : allOrders.filter((o) => o.type === filter);

  return `
    <div class="section-head">
      <h2>Order line</h2>
      <div class="spacer"></div>
      <button class="btn sm ghost" data-orders-refresh>${icon('refresh', 15)} Perbarui</button>
      <button class="btn sm outline" data-orders-all>Lihat semua</button>
    </div>
    <div class="order-strip">
      ${orders.length ? orders.map(orderCard).join('') : `
        <div class="empty-strip">
          Belum ada pesanan berjalan. Tambahkan menu dari katalog, lalu tekan <b>Tahan</b> untuk menyimpan pesanan.
        </div>`}
    </div>`;
}

function orderCard(order) {
  const active = store.draft.orderId === order.id;
  const status = RULES.orderStatus[order.status] || { label: order.status, tone: 'muted' };
  const table = store.data.tables.find((t) => t.id === order.tableId);
  const count = order.items.reduce((s, i) => s + i.qty, 0);
  return `
    <article class="order-card ${active ? 'active' : ''}" data-order="${order.id}">
      <div class="oc-head">
        <span class="oc-id">Order <b>#${esc(order.code || order.id.slice(-3))}</b></span>
        <span class="pill ${status.tone}">${status.label}</span>
      </div>
      <div class="oc-meta">
        <span>${RULES.orderTypes[order.type]?.label || order.type}${table ? ` · ${esc(table.name)}` : ''}</span>
        <span class="when">${icon('clock', 12)} ${timeAgo(order.createdAt)}</span>
      </div>
      <div class="oc-foot">
        <button class="oc-items" data-open="${order.id}">
          <span>${count} items</span>${icon('expand', 14)}
        </button>
        <button class="oc-done" data-done="${order.id}">
          ${order.status === 'ready' ? 'Bayar' : "It's Done"} ${icon('check', 14)}
        </button>
      </div>
    </article>`;
}

// ---------------------------------------------------------------------------
// Kartu suara Mbak Sari
// ---------------------------------------------------------------------------
function renderSari() {
  return `
    <div class="sari card" id="sari-card">
      <div class="sari-avatar ${voice.listening ? 'listening' : ''}">👩‍🍳</div>
      <div class="sari-body">
        <div class="sari-name">Mbak Sari <span class="muted" id="sari-state">${voice.listening ? 'mendengarkan…' : 'siap menerima pesanan'}</span></div>
        <div class="sari-text" id="sari-text">${esc(sari.text)}</div>
        <div class="sari-chips">
          <button data-say="Rendang dua yang pedes">“Rendang dua yang pedes”</button>
          <button data-say="Paket rendang satu, es teh dua">“Paket rendang 1, es teh 2”</button>
          <button data-say="Bungkus">“Bungkus”</button>
          <button data-say="Sudah, cukup">“Sudah, cukup”</button>
        </div>
      </div>
      <form class="sari-form" id="sari-form">
        <input class="input" id="sari-input" placeholder="Ketik pesanan, mis. rendang dua" autocomplete="off" />
        <button type="button" class="mic-btn ${voice.listening ? 'on' : ''}" id="sari-mic" title="Bicara">${icon('mic', 18)}</button>
        <button type="submit" class="btn primary sm">Kirim</button>
      </form>
    </div>`;
}

// ---------------------------------------------------------------------------
// Katalog menu
// ---------------------------------------------------------------------------
function renderMenu() {
  const data = store.data;
  const search = store.ui.menuSearch.toLowerCase().trim();
  const category = store.ui.category;
  const products = data.catalog
    .filter((p) => p.active)
    .filter((p) => (category === 'all' ? true : p.category === category))
    .filter((p) => (search ? p.name.toLowerCase().includes(search) : true));

  const counts = Object.fromEntries(data.categories.map((c) => [c.id, data.catalog.filter((p) => p.active && p.category === c.id).length]));
  const total = data.catalog.filter((p) => p.active).length;

  return `
    <div class="section-head">
      <h2>Menu</h2>
      <div class="spacer"></div>
      <div class="search-row" style="flex:1;justify-content:flex-end;max-width:520px">
        <label class="search">
          ${icon('search', 16)}
          <input id="menu-search" placeholder="Cari menu…" value="${esc(store.ui.menuSearch)}" />
        </label>
        <select class="select" id="menu-sort">
          <option value="popular">Terlaris</option>
          <option value="name">Nama A-Z</option>
          <option value="price">Harga</option>
        </select>
      </div>
    </div>

    <div class="menu-filters" id="menu-cats">
      <button data-cat="all" class="${category === 'all' ? 'active' : ''}">All <span class="count">${total}</span></button>
      ${data.categories.map((c) => `
        <button data-cat="${c.id}" class="${category === c.id ? 'active' : ''}">
          ${esc(c.name)}${counts[c.id] ? `<span class="count">${counts[c.id]}</span>` : ''}
        </button>`).join('')}
    </div>

    <div class="menu-grid" id="menu-grid">
      ${products.length ? products.map(menuCard).join('') : '<p class="muted">Menu tidak ditemukan.</p>'}
    </div>`;
}

function menuCard(product) {
  const available = product.available ?? product.stock;
  const out = available <= 0;
  const low = !out && available <= (store.settings.lowStockThreshold || 5);
  const inCart = store.draft.items.filter((l) => l.id === product.id).reduce((s, l) => s + l.qty, 0);
  const catName = store.data.categories.find((c) => c.id === product.category)?.name || product.category;

  return `
    <button class="menu-card ${inCart ? 'selected' : ''} ${product.image ? 'has-img' : ''}" data-cat="${esc(product.category)}" data-add="${product.id}" ${out ? 'disabled' : ''}>
      ${product.image ? `<span class="mc-photo"><img src="${esc(product.image)}" alt="${esc(product.name)}" loading="lazy" decoding="async" /></span>` : ''}
      <div class="mc-top">
        ${product.image ? '' : `<span class="mc-thumb">${product.emoji || '🍽️'}</span>`}
        <div class="mc-info">
          <div class="mc-name">${esc(product.name)}</div>
          <div class="mc-cat">${esc(catName)}</div>
        </div>
      </div>
      <div class="mc-bottom">
        <span class="price-chip">${formatRupiah(product.price)}</span>
        <span class="mc-stock ${low || out ? 'low' : ''}">${out ? 'Habis' : `Sisa ${available}`}</span>
        <span class="mc-add">${out ? '—' : icon('plus', 16)}</span>
      </div>
    </button>`;
}

// ---------------------------------------------------------------------------
// Keranjang
// ---------------------------------------------------------------------------
function renderCart() {
  const draft = store.draft;
  const totals = store.totals();
  const count = draft.items.reduce((s, i) => s + i.qty, 0);
  const table = store.data.tables.find((t) => t.id === draft.tableId);
  const staff = Boolean(store.staff);

  return `
    <aside class="cart-panel" id="cart-panel">
      <div class="cart-scroll">
      <div class="cart-head">
        <div class="title-row">
          <h2>${draft.orderId ? `Pesanan #${esc(draft.code || '')}` : 'Pesanan Baru'}</h2>
          <button class="icon-btn plain" data-cart-clear title="Kosongkan">${icon('trash', 17)}</button>
        </div>
        <div class="meta">
          <span>${RULES.orderTypes[draft.type]?.label || draft.type}${table ? ` · <b>${esc(table.name)}</b>` : ''}</span>
          <span>${count} items</span>
        </div>
      </div>

      <div class="cart-toolbar">
        <div class="type-switch">
          ${Object.entries(RULES.orderTypes).map(([id, t]) => `
            <button data-type="${id}" class="${draft.type === id ? 'active' : ''}">${t.icon} ${t.label}</button>`).join('')}
        </div>
        <div class="cart-tools">
          <button class="btn sm ghost" data-pick-table>${icon('table', 14)} ${table ? esc(table.name) : 'Meja'}</button>
          <button class="btn sm ghost" data-pick-customer>${icon('user', 14)} ${draft.customerId ? esc(store.data.customers.find((c) => c.id === draft.customerId)?.name || 'Member') : 'Pelanggan'}</button>
        </div>
      </div>

      <div class="cart-body">
        ${draft.items.length ? draft.items.map((line, i) => cartItem(line, i)).join('') : `
          <div class="cart-empty">
            <span class="big">🧾</span>
            <span>Belum ada item. Ketuk menu atau sebut pesanan ke Mbak Sari.</span>
          </div>`}
        ${draft.note ? `<div class="ci"><div class="ci-name">Catatan pesanan</div><div class="ci-note">${esc(draft.note)}</div></div>` : ''}
      </div>
      </div>

      <div class="cart-totals">
        <div class="row"><span>Subtotal</span><b>${formatRupiah(totals.subtotal)}</b></div>
        ${totals.discountAmount ? `<div class="row discount"><span>Diskon</span><b>-${formatRupiah(totals.discountAmount)}</b></div>` : ''}
        ${totals.service ? `<div class="row"><span>Service (${Math.round((store.settings.serviceRate || 0) * 100)}%)</span><b>${formatRupiah(totals.service)}</b></div>` : ''}
        ${totals.tax ? `<div class="row"><span>Pajak (${Math.round((store.settings.taxRate || 0) * 100)}%)</span><b>${formatRupiah(totals.tax)}</b></div>` : ''}
        ${totals.rounding ? `<div class="row"><span>Pembulatan</span><b>${formatRupiah(totals.rounding)}</b></div>` : ''}
        <div class="total"><span>Total</span><b>${formatRupiah(totals.total)}</b></div>
      </div>

      <div class="cart-actions">
        <div class="row">
          <button class="btn ghost" data-discount ${draft.items.length ? '' : 'disabled'}>${icon('filter', 14)} Diskon</button>
          <button class="btn ghost" data-cart-note ${draft.items.length ? '' : 'disabled'}>${icon('edit', 14)} Catatan</button>
        </div>
        <div class="row">
          <button class="btn outline" data-hold ${draft.items.length ? '' : 'disabled'}>Tahan</button>
          <button class="btn primary pay" data-pay ${draft.items.length ? '' : 'disabled'}>
            ${staff ? 'Proses Pembayaran' : 'Masuk untuk bayar'}
          </button>
        </div>
      </div>
    </aside>`;
}

function cartItem(line, index) {
  return `
    <div class="ci">
      <div class="ci-head">
        ${line.image
          ? `<span class="mc-thumb has-img" style="width:38px;height:38px"><img src="${esc(line.image)}" alt="" loading="lazy" decoding="async" /></span>`
          : `<span class="mc-thumb" style="width:34px;height:34px;font-size:16px">${line.emoji || '🍽️'}</span>`}
        <div style="flex:1;min-width:0">
          <div class="ci-name">${esc(line.name)}</div>
          ${line.note ? `<div class="ci-note">📝 ${esc(line.note)}</div>` : ''}
          <div class="ci-price">${formatRupiah(line.price)} × ${line.qty} = ${formatRupiah(line.price * line.qty)}</div>
        </div>
        <button class="ci-remove" data-remove="${index}" aria-label="Hapus">${icon('x', 15)}</button>
      </div>
      <div class="ci-row">
        <div class="stepper">
          <button data-dec="${index}">−</button>
          <span class="qty">${line.qty}</span>
          <button data-inc="${index}">+</button>
        </div>
        <button class="btn sm ghost" data-line-note="${index}">${icon('edit', 13)}</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Interaksi
// ---------------------------------------------------------------------------
function bind(root, openOrders) {
  // Tab pesanan
  root.querySelector('#order-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    store.ui.orderTab = btn.dataset.tab;
    store.emit();
  });

  root.querySelector('[data-orders-refresh]')?.addEventListener('click', async () => {
    await store.refresh();
    toast('Daftar pesanan diperbarui.');
  });
  root.querySelector('[data-orders-all]')?.addEventListener('click', () => {
    store.ui.orderTab = 'all';
    store.emit();
  });

  // Kartu pesanan
  root.querySelector('#view')?.addEventListener('click', () => {});
  root.querySelectorAll('[data-order]').forEach((card) => {
    card.addEventListener('click', (e) => {
      const doneBtn = e.target.closest('[data-done]');
      const openBtn = e.target.closest('[data-open]');
      const id = doneBtn?.dataset.done || openBtn?.dataset.open;
      const order = openOrders.find((o) => o.id === id);
      if (!order) return;
      if (doneBtn) {
        store.loadOrder(order);
        if (!requireStaff('Masuk untuk menyelesaikan pesanan.')) return;
        openPayment();
      } else {
        store.loadOrder(order);
        toast(`Pesanan #${order.code || ''} dibuka di keranjang.`);
      }
    });
  });

  // Kategori & pencarian
  root.querySelector('#menu-cats').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    store.ui.category = btn.dataset.cat;
    store.emit();
  });

  const searchInput = root.querySelector('#menu-search');
  searchInput.addEventListener('input', () => {
    store.ui.menuSearch = searchInput.value;
    filterGrid(root);
  });

  root.querySelector('#menu-sort').addEventListener('change', (e) => {
    const grid = root.querySelector('#menu-grid');
    const cards = Array.from(grid.querySelectorAll('.menu-card'));
    const products = store.data.catalog.filter((p) => p.active);
    const mode = e.target.value;
    cards.sort((a, b) => {
      const pa = products.find((p) => p.id === a.dataset.add);
      const pb = products.find((p) => p.id === b.dataset.add);
      if (mode === 'name') return pa.name.localeCompare(pb.name);
      if (mode === 'price') return pa.price - pb.price;
      return (pb.stock || 0) - (pa.stock || 0);
    });
    cards.forEach((c) => grid.appendChild(c));
  });

  // Klik menu
  root.querySelector('#menu-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const result = store.addItem(btn.dataset.add, 1);
    if (!result.ok) toast(result.message, 'error');
  });

  // Keranjang
  const cart = root.querySelector('#cart-panel');
  cart.addEventListener('click', (e) => {
    const target = e.target.closest('button');
    if (!target) return;

    if (target.dataset.inc !== undefined) {
      const i = Number(target.dataset.inc);
      store.setQty(i, store.draft.items[i].qty + 1);
      return;
    }
    if (target.dataset.dec !== undefined) {
      const i = Number(target.dataset.dec);
      store.setQty(i, store.draft.items[i].qty - 1);
      return;
    }
    if (target.dataset.remove !== undefined) {
      store.setQty(Number(target.dataset.remove), 0);
      return;
    }
    if (target.dataset.lineNote !== undefined) {
      openNoteDialog(Number(target.dataset.lineNote));
      return;
    }
    if (target.dataset.type) {
      store.setDraft({ type: target.dataset.type, tableId: target.dataset.type === 'dine-in' ? store.draft.tableId : null });
      return;
    }
    if (target.hasAttribute('data-pick-table')) {
      pickTable();
      return;
    }
    if (target.hasAttribute('data-pick-customer')) {
      openCustomerDialog();
      return;
    }
    if (target.hasAttribute('data-cart-clear')) {
      if (!store.draft.items.length) return;
      store.clearCart();
      return;
    }
    if (target.hasAttribute('data-discount')) {
      openDiscountDialog(() => store.emit());
      return;
    }
    if (target.hasAttribute('data-cart-note')) {
      openCartNote();
      return;
    }
    if (target.hasAttribute('data-hold')) {
      holdOrder();
      return;
    }
    if (target.hasAttribute('data-pay')) {
      openPayment();
    }
  });
}

function filterGrid(root) {
  const search = store.ui.menuSearch.toLowerCase().trim();
  root.querySelectorAll('#menu-grid .menu-card').forEach((card) => {
    const name = card.querySelector('.mc-name').textContent.toLowerCase();
    card.style.display = !search || name.includes(search) ? '' : 'none';
  });
}

function pickTable() {
  const tables = store.data.tables || [];
  import('../ui.mjs').then(({ modal }) => {
    const m = modal({
      title: 'Pilih meja',
      body: `
        <div class="table-grid" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">
          <button class="table-card free" data-pick="">
            <span class="tname">Tanpa meja</span>
            <span class="tmeta">Take away / delivery</span>
          </button>
          ${tables.map((t) => `
            <button class="table-card ${t.occupied ? 'busy' : 'free'}" data-pick="${t.id}" ${t.occupied ? 'disabled' : ''}>
              <span class="tname">${esc(t.name)}</span>
              <span class="tmeta">${t.seats} kursi · ${esc(t.zone || '—')}</span>
              <span class="pill ${t.occupied ? 'blue' : 'green'}">${t.occupied ? 'Terisi' : 'Kosong'}</span>
            </button>`).join('')}
        </div>`,
    });
    m.root.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setDraft({ tableId: btn.dataset.pick || null, type: btn.dataset.pick ? 'dine-in' : store.draft.type });
        m.close();
      });
    });
  });
}

async function holdOrder() {
  if (!requireStaff('Masuk sebagai staf untuk menahan pesanan.')) return;
  try {
    const order = await store.commitOrder();
    store.clearCart();
    toast(`Pesanan #${order.code || order.id.slice(-3)} ditahan.`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// Suara
// ---------------------------------------------------------------------------
function bindVoice() {
  if (voiceBound) return;
  voiceBound = true;
  voice.init({
    onResult: (text) => handleUtterance(text),
    onState: (state) => {
      const label = $('#sari-state');
      const avatar = $('.sari-avatar');
      const mic = $('#sari-mic');
      if (!label) return;
      if (state === 'listening') {
        label.textContent = 'mendengarkan…';
        avatar?.classList.add('listening');
        mic?.classList.add('on');
      } else if (state === 'blocked') {
        sari = { text: 'Mikrofon diblokir. Izinkan akses mikrofon di browser, atau ketik pesanan di kotak teks.', tone: 'warn' };
        store.emit();
      } else {
        label.textContent = 'siap menerima pesanan';
        avatar?.classList.remove('listening');
        mic?.classList.remove('on');
      }
    },
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sari-card')) return;
    if (e.target.closest('#sari-mic')) {
      if (!voice.supported) {
        toast('Browser ini tidak mendukung pengenalan suara. Gunakan kotak ketik.', 'error');
        return;
      }
      if (voice.active) {
        voice.stop();
      } else {
        const listen = () => {
          voice.start();
          setSari('Silakan bicara, Kak. Contoh: “Rendang dua yang pedes”.');
        };
        if (!greeted) {
          // Pertama kali: putar salam selamat datang dulu, baru mulai mendengar
          // supaya suara Mbak Sari tidak ikut tertangkap mikrofon.
          greeted = true;
          setSari('Selamat datang, Kak. Sebentar ya…');
          voice.say(
            'Halo, selamat datang di Warung Titut. Mau pesan apa, Kak? '
            + 'Ada dua opsi pemesanan: manual dan voice order. '
            + 'Kalau pilih voice order, klik ikon speaker, ya Kak. Terus ucapkan mau pesan apa saja.',
            { plan: [{ clip: 'salam-datang' }] },
          ).catch(() => {}).finally(listen);
        } else {
          listen();
        }
      }
    }
    const chip = e.target.closest('[data-say]');
    if (chip) handleUtterance(chip.dataset.say);
  }, true);

  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'sari-form') return;
    e.preventDefault();
    const input = $('#sari-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    handleUtterance(text);
  });
}

function setSari(text) {
  sari = { text, tone: 'idle' };
  const node = $('#sari-text');
  if (node) node.textContent = text;
}

async function handleUtterance(text) {
  // Saat dialog pembayaran terbuka, ucapan diarahkan ke sana lebih dulu
  // (metode bayar, nominal uang, "proses", "batal").
  const payment = activePaymentVoice();
  if (payment && payment.handle(text)) return;

  setSari('Mbak Sari sedang memproses…');
  try {
    const result = await transport.interpret(text, store.draft.items.map((i) => ({ id: i.id, qty: i.qty, note: i.note })));

    if (result.orderType && result.orderType !== store.draft.type) {
      store.setDraft({ type: result.orderType, tableId: null });
    }

    // Pertanyaan "ada menu apa saja?" → sebutkan menu yang benar-benar tersedia.
    if (result.ask === 'menu') {
      const items = availableMenu();
      if (!items.length) {
        const reply = 'Belum ada menu yang siap, Kak. Coba tanya lagi sebentar.';
        setSari(reply);
        voice.say(reply);
        return;
      }
      const names = items.map((p) => p.name);
      const reply = `Menu yang tersedia hari ini: ${names.join(', ')}. Mau pesan yang mana, Kak?`;
      setSari(reply);
      const plan = [{ clip: 'tpl-menu' }, { pause: 150 }];
      items.forEach((p, i) => plan.push({ menu: p.id, gap: i === items.length - 1 ? 220 : 130 }));
      plan.push({ clip: 'tpl-menu-tanya' });
      voice.say(reply, { plan });
      return;
    }

    if (!result.items?.length) {
      if (result.done) {
        setSari('Baik, pesanan dianggap selesai. Silakan lanjut ke pembayaran.');
        voice.say('Baik, silakan lanjut ke pembayaran.', { plan: [{ clip: 'bayar' }] });
        openPayment();
        return;
      }
      if (result.reply) {
        // Balasan bebas (mis. dari server) tidak bisa dirakit dari klip.
        setSari(result.reply);
        voice.say(result.reply);
        return;
      }
      const reply = 'Maksudnya menu yang mana ya? Boleh sebut ulang?';
      setSari(reply);
      voice.say(reply, { plan: [{ clip: 'tidak-paham' }] });
      return;
    }

    const added = [];
    const plan = [{ clip: 'tpl-siap' }, { pause: 220 }];
    for (const item of result.items) {
      const res = store.addItem(item.id, item.qty, item.note || '');
      if (!res.ok) {
        setSari(res.message);
        voice.say(res.message, { plan: planForError(res) });
        return;
      }
      if (added.length) plan.push({ pause: 120 });
      added.push(`${res.product.name} ×${item.qty}`);
      plan.push({ menu: res.product.id, gap: 80 }, { num: item.qty });
    }

    const totals = store.totals();
    const reply = `Siap, Kak. ${added.join(', ')}. Total ${formatRupiah(totals.total)}. Mau tambah lagi?`;
    setSari(reply);
    plan.push(
      { pause: 240 },
      { clip: 'tpl-totalnya' },
      { total: totals.total, tail: 'tpl-rupiah' },
      { pause: 200 },
      { clip: 'tpl-tambah' },
    );
    voice.say(reply, { plan });
  } catch (err) {
    setSari(`Maaf Kak, ada gangguan: ${err.message}`);
  }
}

// Menu yang bisa dipesan sekarang (aktif dan stoknya masih ada).
function availableMenu() {
  const list = store.data?.catalog || [];
  return list.filter((p) => p.active !== false && (p.available ?? p.stock ?? 0) > 0);
}

// Rencana suara untuk kegagalan menambah item ke keranjang.
function planForError(res) {
  if (res.reason === 'stock' && res.productId) {
    if (!res.available) {
      // Nama menu dulu, lalu kalimat utuh "Stoknya habis, Kak. ...".
      return [{ menu: res.productId, gap: 200 }, { clip: 'tpl-habis' }];
    }
    return [
      { menu: res.productId, gap: 60 },
      { clip: 'tpl-tinggal' },
      { num: res.available },
      { clip: 'porsi-sisa' },
    ];
  }
  return [{ clip: 'menu-tidak-ada' }];
}
