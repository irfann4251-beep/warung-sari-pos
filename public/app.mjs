// app.mjs — kerangka aplikasi: sidebar, topbar, navigasi, dan router tampilan.

import { store } from './store.mjs';
import { $, $$, icon, esc, toast, initials } from './ui.mjs';
import { formatRupiah } from '../model.mjs';

import * as dashboard from './views/dashboard.mjs';
import * as kasir from './views/kasir.mjs';
import * as dapur from './views/dapur.mjs';
import * as meja from './views/meja.mjs';
import * as menu from './views/menu.mjs';
import * as pelanggan from './views/pelanggan.mjs';
import * as stok from './views/stok.mjs';
import * as laporan from './views/laporan.mjs';
import * as riwayat from './views/riwayat.mjs';
import * as pengaturan from './views/pengaturan.mjs';

const VIEWS = {
  dashboard: { title: 'Dashboard', sub: 'Ringkasan penjualan hari ini', render: dashboard.render },
  kasir: { title: 'Order Process', sub: 'Buat dan kelola pesanan', render: kasir.render },
  dapur: { title: 'Kitchen Display', sub: 'Tiket yang sedang dikerjakan', render: dapur.render },
  meja: { title: 'Manage Table', sub: 'Status meja dan pesanan aktif', render: meja.render },
  menu: { title: 'Manage Dish', sub: 'Menu, harga, dan kategori', render: menu.render },
  pelanggan: { title: 'Pelanggan', sub: 'Member, poin, dan riwayat belanja', render: pelanggan.render },
  stok: { title: 'Stok & Bahan', sub: 'Restok, opname, dan kartu stok', render: stok.render },
  laporan: { title: 'Revenue Stats', sub: 'Laporan penjualan dan shift', render: laporan.render },
  riwayat: { title: 'Riwayat Transaksi', sub: 'Pesanan yang sudah dibayar', render: riwayat.render },
  pengaturan: { title: 'Settings', sub: 'Profil warung, pajak, dan struk', render: pengaturan.render },
};

const NAV = [
  { id: 'dashboard', label: 'Dashboard', ic: 'dashboard' },
  {
    id: 'kasir',
    label: 'Order Process',
    ic: 'order',
    subs: [
      { label: 'Semua Pesanan', tab: 'all' },
      { label: 'Dine in', tab: 'dine-in' },
      { label: 'Take Away', tab: 'takeaway' },
      { label: 'Delivery', tab: 'delivery' },
    ],
  },
  { id: 'dapur', label: 'Kitchen', ic: 'kitchen', badge: 'kitchen' },
  { id: 'meja', label: 'Manage Table', ic: 'table' },
  { id: 'riwayat', label: 'Riwayat', ic: 'receipt' },
  { id: 'menu', label: 'Manage Dish', ic: 'dish' },
  { id: 'pelanggan', label: 'Pelanggan', ic: 'users' },
  {
    id: 'stok',
    label: 'Stok & Bahan',
    ic: 'box',
    subs: [
      { label: 'Restok', tab: 'restok' },
      { label: 'Stok Opname', tab: 'opname' },
      { label: 'Kartu Stok', tab: 'kartu' },
    ],
  },
  {
    id: 'laporan',
    label: 'Revenue Stats',
    ic: 'chart',
    subs: [
      { label: 'Penjualan', tab: 'sales' },
      { label: 'Shift Kasir', tab: 'shift' },
    ],
  },
  { id: 'pengaturan', label: 'Settings', ic: 'settings' },
];

const MOBILE_NAV = [
  { id: 'dashboard', label: 'Home', ic: 'dashboard' },
  { id: 'kasir', label: 'Kasir', ic: 'order' },
  { id: 'dapur', label: 'Dapur', ic: 'kitchen' },
  { id: 'laporan', label: 'Laporan', ic: 'chart' },
  { id: 'menu', label: 'Menu', ic: 'dish' },
];

let openGroups = new Set(['kasir', 'stok', 'laporan']);

// ---------------------------------------------------------------------------
// Navigasi
// ---------------------------------------------------------------------------
export function go(view, patch = {}) {
  store.view = VIEWS[view] ? view : 'kasir';
  Object.assign(store.ui, patch);
  if (location.hash !== `#/${store.view}`) {
    location.hash = `#/${store.view}`;
  }
  render();
  closeSidebar();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

function parseHash() {
  const raw = (location.hash || '#/kasir').replace(/^#\/?/, '');
  const [name] = raw.split(/[?/]/);
  return VIEWS[name] ? name : 'kasir';
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------
function renderSidebar() {
  const data = store.data;
  const shift = data?.shift;
  const kitchenCount = (data?.kitchen || []).filter((o) => !o.kitchenDone).length;
  const openCount = (data?.orders || []).filter((o) => ['open', 'in_process', 'ready'].includes(o.status)).length;

  const shiftBlock = shift
    ? `<div class="shift-card">
         <span class="label">Shift aktif</span>
         <strong>${formatRupiah(shift.summary?.revenue || 0)}</strong>
         <div class="row"><span>${shift.summary?.orders || 0} transaksi</span><span>Kas ${formatRupiah(shift.openingCash || 0)}</span></div>
         <button data-shift="close">Tutup Shift</button>
       </div>`
    : `<button class="sidebar-card closed" data-shift="open">
         <span class="dot"></span> Shift belum dibuka · Buka
       </button>`;

  const nav = NAV.map((item) => {
    const active = store.view === item.id;
    const badge = item.badge === 'kitchen' && kitchenCount ? `<span class="count">${kitchenCount}</span>` : '';
    if (!item.subs) {
      return `<button class="nav-item ${active ? 'active' : ''}" data-nav="${item.id}">
        ${icon(item.ic, 18)}<span>${item.label}</span>${badge}
      </button>`;
    }
    const open = openGroups.has(item.id);
    const subActive = item.subs.some((s) => active && (store.ui[subKey(item.id)] === s.tab));
    return `<div class="nav-group">
      <button class="nav-head ${subActive ? 'active-text' : ''}" data-group="${item.id}">
        ${icon(item.ic, 18)}<span>${item.label}</span>
        ${badge}
        ${icon('chevron', 14, `chev ${open ? 'open' : ''}`)}
      </button>
      ${open ? `<div class="nav-sub">${item.subs.map((sub) => `
        <button data-nav="${item.id}" data-tab="${sub.tab}"
          class="${active && store.ui[subKey(item.id)] === sub.tab ? 'active' : ''}">${sub.label}</button>`).join('')}
      </div>` : ''}
    </div>`;
  }).join('');

  $('#sidebar').innerHTML = `
    <div class="brand">
      <span class="brand-mark">WS</span>
      <div class="brand-text">
        <strong>${esc(data?.settings?.storeName || 'Warung Sari')}</strong>
        <span>Point of Sale</span>
      </div>
    </div>
    ${shiftBlock}
    <nav class="nav">${nav}</nav>
    <div class="sidebar-bottom">
      <button class="user-card" data-staff>
        <span class="avatar">${esc(initials(store.staff?.user || 'Kasir'))}</span>
        <span class="who">
          <strong>${esc(store.staff?.user || 'Kasir')}</strong>
          <span>${store.staff ? 'Staf aktif' : 'Belum masuk'}</span>
        </span>
        ${icon('chevron', 14)}
      </button>
      <div class="version">v2.0 · ${openCount} pesanan aktif</div>
    </div>
  `;

  $('#sidebar').querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.nav;
      const tab = btn.dataset.tab;
      if (tab) go(view, { [subKey(view)]: tab });
      else go(view);
    });
  });
  $('#sidebar').querySelectorAll('[data-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.group;
      if (openGroups.has(id)) openGroups.delete(id);
      else openGroups.add(id);
      renderSidebar();
    });
  });
  $('#sidebar').querySelector('[data-staff]')?.addEventListener('click', () => {
    import('./auth.mjs').then((m) => m.toggleStaff());
  });
  $('#sidebar').querySelector('[data-shift]')?.addEventListener('click', (e) => {
    const action = e.currentTarget.dataset.shift;
    import('./auth.mjs').then((m) => (action === 'open' ? m.openShiftDialog() : m.closeShiftDialog()));
  });
}

function subKey(view) {
  if (view === 'kasir') return 'orderTab';
  if (view === 'stok') return 'stockTab';
  if (view === 'laporan') return 'reportTab';
  return 'tab';
}

// ---------------------------------------------------------------------------
// Topbar
// ---------------------------------------------------------------------------
function renderTopbar() {
  const view = VIEWS[store.view];
  const shift = store.data?.shift;
  const offline = store.info?.offline;

  $('#topbar').innerHTML = `
    <button class="icon-btn hamburger" id="btn-menu" aria-label="Menu">${icon('filter', 18)}</button>
    <div>
      <h1>${esc(view.title)}</h1>
      <div class="sub">${esc(view.sub)}</div>
    </div>
    <div class="spacer"></div>
    <span class="chip-status ${offline ? 'offline' : shift ? '' : 'warn'}">
      <span class="dot"></span>
      ${offline ? 'Mode luring' : shift ? 'Shift aktif' : 'Shift tutup'}
    </span>
    <button class="icon-btn" id="btn-kitchen" aria-label="Dapur">${icon('bell', 18)}</button>
    <button class="icon-btn" id="btn-login-top" aria-label="Akun">${icon('user', 18)}</button>
  `;

  $('#btn-menu').addEventListener('click', openSidebar);
  $('#btn-kitchen').addEventListener('click', () => go('dapur'));
  $('#btn-login-top').addEventListener('click', () => import('./auth.mjs').then((m) => m.toggleStaff()));
}

function renderMobileNav() {
  const nav = $('#mobile-nav');
  nav.innerHTML = MOBILE_NAV.map((item) => `
    <button data-mnav="${item.id}" class="${store.view === item.id ? 'active' : ''}">
      ${icon(item.ic, 19)}<span>${item.label}</span>
    </button>`).join('');
  nav.querySelectorAll('[data-mnav]').forEach((btn) => {
    btn.addEventListener('click', () => go(btn.dataset.mnav));
  });
}

function openSidebar() {
  $('#sidebar').classList.add('open');
  $('#scrim').classList.add('show');
}
function closeSidebar() {
  $('#sidebar').classList.remove('open');
  $('#scrim').classList.remove('show');
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function render() {
  if (!store.data) return;
  renderSidebar();
  renderTopbar();
  renderMobileNav();

  const root = $('#view');
  root.innerHTML = '';
  // Kelas sisa dari halaman kasir (save-bar mengambang) harus dibersihkan
  // agar padding bawah tidak terbawa ke halaman lain.
  root.classList.remove('has-savebar');
  const view = VIEWS[store.view];
  try {
    view.render(root);
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="card card-pad"><p class="muted">Gagal menampilkan halaman: ${esc(err.message)}</p></div>`;
  }
  document.body.classList.toggle('body-pad', window.innerWidth <= 900);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function boot() {
  $('#scrim').addEventListener('click', closeSidebar);

  try {
    await store.init();
  } catch (err) {
    document.body.innerHTML = `<div style="padding:40px;font-family:system-ui">
      <h2>Tidak bisa memuat aplikasi</h2><p>${esc(err.message)}</p></div>`;
    return;
  }

  store.view = parseHash();
  store.subscribe(render);

  window.addEventListener('hashchange', () => {
    const next = parseHash();
    if (next !== store.view) {
      store.view = next;
      render();
    }
  });

  window.addEventListener('resize', () => {
    document.body.classList.toggle('body-pad', window.innerWidth <= 900);
  });

  // Muat ulang data berkala supaya layar dapur & kasir sinkron.
  setInterval(() => {
    if (document.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
    if (store.draft.items.length) return; // jangan ganggu keranjang yang sedang diisi
    store.refresh().catch(() => {});
  }, 20000);

  render();

  if (store.info?.offline) {
    toast('Server tidak terhubung. Data disimpan di browser ini.');
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/pos-sw.js', { updateViaCache: 'none' })
      .then((reg) => { reg.update?.().catch(() => {}); })
      .catch(() => {});
  }
}

boot();
