// views/dashboard.mjs — ringkasan penjualan hari ini, meja aktif, stok menipis.

import { store } from '../store.mjs';
import { icon, esc, formatClock, timeAgo } from '../ui.mjs';
import { formatRupiah, formatNumber, RULES } from '../../model.mjs';
import { go } from '../app.mjs';

export function render(root) {
  const data = store.data;
  const today = data.today || { revenue: 0, orders: 0, average: 0, topItems: [], byHour: [] };
  const openOrders = (data.orders || []).filter((o) => ['open', 'in_process', 'ready'].includes(o.status));
  const busyTables = (data.tables || []).filter((t) => t.occupied).length;
  const low = data.lowStock || [];

  const peak = Math.max(1, ...today.byHour.map((h) => h.total));

  root.innerHTML = `
    <div class="grid-4">
      <div class="stat-card accent">
        <span class="lbl">${icon('wallet', 14)} Omzet hari ini</span>
        <span class="val">${formatRupiah(today.revenue)}</span>
        <span class="sub">${today.orders} transaksi · rata-rata ${formatRupiah(today.average)}</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('order', 14)} Pesanan aktif</span>
        <span class="val">${openOrders.length}</span>
        <span class="sub">${busyTables} meja terisi dari ${data.tables.length}</span>
      </div>
      <div class="stat-card lime">
        <span class="lbl">${icon('dish', 14)} Item terjual</span>
        <span class="val">${formatNumber(today.topItems.reduce((s, i) => s + i.qty, 0))}</span>
        <span class="sub">${today.topItems.length} menu berbeda</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('warning', 14)} Stok menipis</span>
        <span class="val">${low.length}</span>
        <span class="sub">${low.slice(0, 2).map((p) => p.name).join(', ') || 'Semua aman'}</span>
      </div>
    </div>

    <div class="dash-grid">
      <div class="card">
        <div class="card-head">
          <h3>Penjualan per jam</h3>
          <div class="spacer"></div>
          <span class="pill blue">Hari ini</span>
        </div>
        <div class="bars">
          ${(today.byHour.length ? today.byHour : placeholderHours()).map((h) => `
            <div class="bar ${h.today ? 'today' : h.total ? 'hot' : ''}">
              <div class="fill" style="height:${Math.max(4, Math.round((h.total / peak) * 100))}%"></div>
              <span>${h.hour}</span>
            </div>`).join('')}
        </div>
        <div class="card-pad" style="padding-top:4px">
          <span class="muted">${today.orders ? `Transaksi terakhir ${formatClock(new Date().toISOString())}` : 'Belum ada transaksi hari ini'}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Pesanan berjalan</h3><div class="spacer"></div>
          <button class="btn sm outline" data-go="kasir">Buka Kasir</button>
        </div>
        <div class="list">
          ${openOrders.length ? openOrders.slice(0, 5).map((o) => `
            <button class="list-item" data-order="${o.id}">
              <span class="thumb">${RULES.orderTypes[o.type]?.icon || '🍽️'}</span>
              <span class="grow">
                <span class="name">#${esc(o.code || o.id.slice(-3))} · ${RULES.orderTypes[o.type]?.label || o.type}</span>
                <span class="sub">${o.items.reduce((s, i) => s + i.qty, 0)} items · ${timeAgo(o.createdAt)}</span>
              </span>
              <b>${formatRupiah(o.total)}</b>
            </button>`).join('') : '<p class="muted">Belum ada pesanan berjalan.</p>'}
        </div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="card">
        <div class="card-head"><h3>Menu terlaris hari ini</h3></div>
        <div class="list">
          ${today.topItems.length ? today.topItems.map((item, i) => `
            <div class="list-item">
              <span class="thumb">${esc(item.emoji || '🍽️')}</span>
              <span class="grow"><span class="name">${esc(item.name)}</span><span class="sub">${item.qty} terjual</span></span>
              <b>${formatRupiah(item.total)}</b>
            </div>`).join('') : '<p class="muted">Belum ada penjualan.</p>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Stok menipis</h3><div class="spacer"></div><button class="btn sm ghost" data-go="stok">Restok</button></div>
        <div class="list">
          ${low.length ? low.slice(0, 6).map((p) => `
            <div class="list-item">
              <span class="thumb">${esc(p.emoji || '📦')}</span>
              <span class="grow"><span class="name">${esc(p.name)}</span><span class="sub">tersedia ${p.available}</span></span>
              <span class="pill ${p.stock <= 0 ? 'red' : 'amber'}">${p.stock} porsi</span>
            </div>`).join('') : '<p class="muted">Semua stok aman.</p>'}
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => go(btn.dataset.go));
  });
  root.querySelectorAll('[data-order]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = (store.data.orders || []).find((o) => o.id === btn.dataset.order);
      if (!order) return;
      store.loadOrder(order);
      go('kasir');
    });
  });
}

function placeholderHours() {
  return ['09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'].map((hour) => ({ hour, total: 0 }));
}
