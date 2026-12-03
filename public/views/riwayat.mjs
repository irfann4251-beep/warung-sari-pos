// views/riwayat.mjs — riwayat transaksi: cari, lihat struk, refund, ekspor CSV.

import { store } from '../store.mjs';
import { icon, esc, toast, formatDay, formatClock, modal } from '../ui.mjs';
import { formatRupiah, formatNumber, RULES } from '../../model.mjs';
import { showReceipt, openOrderDetail } from '../modals.mjs';
import { requireStaff } from '../auth.mjs';

export function render(root) {
  if (!store.staff) {
    root.innerHTML = `
      <div class="card card-pad" style="max-width:520px;margin:40px auto;text-align:center">
        <div style="font-size:36px">🧾</div>
        <h2 style="margin:8px 0 4px">Riwayat terkunci</h2>
        <p class="muted">Masuk sebagai staf untuk melihat transaksi yang sudah dibayar.</p>
        <button class="btn primary" data-login style="margin-top:16px">Masuk sebagai staf</button>
      </div>`;
    root.querySelector('[data-login]').addEventListener('click', () => requireStaff('Masuk untuk membuka riwayat transaksi.'));
    return;
  }

  const orders = (store.data.orders || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const paid = orders.filter((o) => o.status === 'paid');
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const refunded = orders.filter((o) => o.status === 'refunded');
  const filter = store.ui.historyStatus || 'all';

  root.innerHTML = `
    <div class="grid-4">
      <div class="stat-card accent">
        <span class="lbl">${icon('wallet', 14)} Omzet tercatat</span>
        <span class="val">${formatRupiah(revenue)}</span>
        <span class="sub">${paid.length} transaksi lunas</span>
      </div>
      <div class="stat-card lime">
        <span class="lbl">${icon('receipt', 14)} Rata-rata</span>
        <span class="val">${formatRupiah(paid.length ? Math.round(revenue / paid.length) : 0)}</span>
        <span class="sub">Per transaksi lunas</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('order', 14)} Total pesanan</span>
        <span class="val">${formatNumber(orders.length)}</span>
        <span class="sub">Termasuk pesanan berjalan</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('warning', 14)} Refund</span>
        <span class="val">${formatNumber(refunded.length)}</span>
        <span class="sub">${formatRupiah(refunded.reduce((s, o) => s + o.total, 0))}</span>
      </div>
    </div>

    <div class="section-head">
      <h2>Transaksi</h2>
      <div class="spacer"></div>
      <label class="search" style="max-width:280px">
        ${icon('search', 16)}
        <input id="history-search" placeholder="Cari nomor, menu, pelanggan" value="${esc(store.ui.historyQuery || '')}" />
      </label>
      <select class="select" id="history-status">
        <option value="all" ${filter === 'all' ? 'selected' : ''}>Semua status</option>
        <option value="paid" ${filter === 'paid' ? 'selected' : ''}>Lunas</option>
        <option value="open" ${filter === 'open' ? 'selected' : ''}>Berjalan</option>
        <option value="void" ${filter === 'void' ? 'selected' : ''}>Dibatalkan</option>
        <option value="refunded" ${filter === 'refunded' ? 'selected' : ''}>Refund</option>
      </select>
      <button class="btn sm ghost" id="export-csv">${icon('receipt', 15)} Ekspor CSV</button>
    </div>

    <div class="card table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Nomor</th><th>Waktu</th><th>Tipe</th><th>Pelanggan</th>
            <th class="r">Item</th><th>Bayar</th><th class="r">Total</th><th>Status</th><th></th>
          </tr>
        </thead>
        <tbody id="history-body">
          ${orders.length ? orders.map((o) => orderRow(o)).join('')
            : '<tr><td colspan="9" class="muted">Belum ada transaksi. Pesanan yang dibayar akan muncul di sini.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  const search = root.querySelector('#history-search');
  const status = root.querySelector('#history-status');

  const apply = () => {
    const q = search.value.toLowerCase().trim();
    store.ui.historyQuery = search.value;
    store.ui.historyStatus = status.value;
    root.querySelectorAll('#history-body tr[data-row]').forEach((row) => {
      const statusOk = status.value === 'all' || row.dataset.status === status.value;
      const queryOk = !q || row.textContent.toLowerCase().includes(q);
      row.style.display = statusOk && queryOk ? '' : 'none';
    });
  };

  search.addEventListener('input', apply);
  status.addEventListener('change', apply);
  apply();

  root.querySelectorAll('[data-struk]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = orders.find((o) => o.id === btn.dataset.struk);
      if (order) showReceipt(toReceipt(order));
    });
  });
  root.querySelectorAll('[data-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = orders.find((o) => o.id === btn.dataset.detail);
      if (!order) return;
      openOrderDetail(order, {
        onEdit: () => {
          import('../app.mjs').then((m) => m.go('kasir'));
        },
      });
    });
  });

  root.querySelector('#export-csv').addEventListener('click', () => {
    const rows = [['Nomor', 'Waktu', 'Tipe', 'Pelanggan', 'Item', 'Metode bayar', 'Total', 'Status']];
    for (const o of orders) {
      rows.push([
        o.code || o.id,
        new Date(o.paidAt || o.createdAt).toLocaleString('id-ID'),
        RULES.orderTypes[o.type]?.label || o.type,
        o.customerName || '',
        o.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
        (o.payments || []).map((p) => RULES.paymentMethods[p.method]?.label || p.method).join(' + '),
        o.total,
        RULES.orderStatus[o.status]?.label || o.status,
      ]);
    }
    const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transaksi-warung-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV transaksi diunduh.', 'success');
  });
}

function orderRow(order) {
  const status = RULES.orderStatus[order.status] || { label: order.status, tone: 'muted' };
  const payments = (order.payments || []).map((p) => RULES.paymentMethods[p.method]?.label || p.method);
  const items = order.items.reduce((s, i) => s + i.qty, 0);
  return `
    <tr data-row="${order.id}" data-status="${order.status}">
      <td><b>#${esc(order.code || order.id.slice(-4))}</b></td>
      <td>${formatDay(order.createdAt)}<div class="muted">${formatClock(order.createdAt)}</div></td>
      <td>${RULES.orderTypes[order.type]?.icon || '🍽️'} ${RULES.orderTypes[order.type]?.label || order.type}</td>
      <td>${esc(order.customerName || '—')}</td>
      <td class="r">${items}</td>
      <td class="muted">${payments.join(' + ') || '—'}</td>
      <td class="r"><b>${formatRupiah(order.total)}</b></td>
      <td><span class="pill ${status.tone}">${status.label}</span></td>
      <td class="r" style="white-space:nowrap">
        ${order.status === 'paid' ? `<button class="icon-btn plain" title="Struk" data-struk="${order.id}">${icon('printer', 15)}</button>` : ''}
        <button class="icon-btn plain" title="Detail" data-detail="${order.id}">${icon('expand', 15)}</button>
      </td>
    </tr>`;
}

function toReceipt(order) {
  return {
    store: store.settings,
    code: order.code,
    at: order.paidAt || order.createdAt,
    type: order.type,
    table: store.data.tables.find((t) => t.id === order.tableId)?.name || '',
    customer: order.customerName,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discountAmount,
    service: order.service,
    tax: order.tax,
    total: order.total,
    payments: order.payments,
    paidTotal: order.paidTotal,
    change: order.change,
  };
}