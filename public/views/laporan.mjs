// views/laporan.mjs — laporan penjualan, menu terlaris, dan rekap shift kasir.

import { store } from '../store.mjs';
import { transport, localDateKey } from '../transport.mjs';
import { icon, esc, toast, formatDay, formatDateTime } from '../ui.mjs';
import { formatRupiah, formatNumber, RULES } from '../../model.mjs';
import { openShiftDialog, closeShiftDialog } from '../auth.mjs';

export function render(root) {
  const tab = store.ui.reportTab || 'sales';
  const today = localDateKey();
  const weekAgo = localDateKey(new Date(Date.now() - 6 * 86400000));
  const from = store.ui.reportFrom || weekAgo;
  const to = store.ui.reportTo || today;

  root.innerHTML = `
    <div class="section-head">
      <h2>${tab === 'shift' ? 'Rekap shift kasir' : 'Laporan penjualan'}</h2>
      <div class="spacer"></div>
      ${tab === 'sales' ? `
        <div class="search-row" style="gap:8px">
          <label class="search" style="max-width:170px;padding:6px 12px">
            <span style="font-size:11px;font-weight:700;color:var(--ink-2)">Dari</span>
            <input type="date" id="report-from" value="${from}" style="font-size:12px" />
          </label>
          <label class="search" style="max-width:170px;padding:6px 12px">
            <span style="font-size:11px;font-weight:700;color:var(--ink-2)">Sampai</span>
            <input type="date" id="report-to" value="${to}" style="font-size:12px" />
          </label>
          <button class="btn sm primary" id="report-apply">Terapkan</button>
        </div>` : `
        <button class="btn sm primary" id="shift-action">${icon('shift', 15)} ${store.shift ? 'Tutup Shift' : 'Buka Shift'}</button>`}
    </div>

    <div class="seg" id="report-tabs">
      <button data-tab="sales" class="${tab === 'sales' ? 'active' : ''}">Penjualan</button>
      <button data-tab="shift" class="${tab === 'shift' ? 'active' : ''}">Shift Kasir</button>
    </div>

    <div id="report-body">
      <div class="card card-pad"><p class="muted">Memuat laporan…</p></div>
    </div>
  `;

  root.querySelector('#report-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    store.ui.reportTab = btn.dataset.tab;
    store.emit();
  });

  if (tab === 'sales') {
    root.querySelector('#report-apply').addEventListener('click', () => {
      const fromValue = root.querySelector('#report-from').value;
      const toValue = root.querySelector('#report-to').value;
      if (!fromValue || !toValue) {
        toast('Isi tanggal dari dan sampai.', 'error');
        return;
      }
      if (fromValue > toValue) {
        toast('Tanggal “dari” harus lebih awal.', 'error');
        return;
      }
      store.ui.reportFrom = fromValue;
      store.ui.reportTo = toValue;
      loadSales(root, fromValue, toValue);
    });
    loadSales(root, from, to);
  } else {
    root.querySelector('#shift-action').addEventListener('click', () => {
      if (store.shift) closeShiftDialog();
      else openShiftDialog();
    });
    renderShift(root);
  }
}

async function loadSales(root, from, to) {
  const body = root.querySelector('#report-body');
  if (!body) return;
  if (!store.staff) {
    body.innerHTML = `
      <div class="card card-pad" style="text-align:center;padding:34px">
        <div style="font-size:32px">🔒</div>
        <h3 style="margin:8px 0 4px">Laporan terkunci</h3>
        <p class="muted">Masuk sebagai staf untuk melihat laporan penjualan.</p>
      </div>`;
    return;
  }
  try {
    const report = await transport.report({ from, to });
    if (!body.isConnected) return;
    body.innerHTML = salesBody(report);
    body.querySelectorAll('[data-quick-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.quickRange);
        const toKey = localDateKey();
        const fromKey = localDateKey(new Date(Date.now() - (days - 1) * 86400000));
        store.ui.reportFrom = fromKey;
        store.ui.reportTo = toKey;
        store.emit();
      });
    });
  } catch (err) {
    body.innerHTML = `<div class="card card-pad"><p class="muted">Gagal memuat laporan: ${esc(err.message)}</p></div>`;
  }
}

function salesBody(report) {
  const maxDay = Math.max(1, ...report.byDay.map((d) => d.total));
  const maxItem = Math.max(1, ...report.topItems.map((i) => i.qty));
  const paymentEntries = Object.entries(report.byPayment || {});
  const paymentTotal = paymentEntries.reduce((s, [, v]) => s + v, 0);

  return `
    <div class="grid-4">
      <div class="stat-card accent">
        <span class="lbl">${icon('wallet', 14)} Omzet</span>
        <span class="val">${formatRupiah(report.revenue)}</span>
        <span class="sub">${formatDay(`${report.from}T00:00:00`)} – ${formatDay(`${report.to}T00:00:00`)}</span>
      </div>
      <div class="stat-card lime">
        <span class="lbl">${icon('order', 14)} Transaksi</span>
        <span class="val">${formatNumber(report.orders)}</span>
        <span class="sub">${report.refunds} refund · ${formatRupiah(report.refundTotal)}</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('chart', 14)} Rata-rata / transaksi</span>
        <span class="val">${formatRupiah(report.average)}</span>
        <span class="sub">Diskon ${formatRupiah(report.discount)} · Pajak ${formatRupiah(report.tax)}</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('box', 14)} Pembelian / restok</span>
        <span class="val">${formatRupiah(report.purchaseTotal)}</span>
        <span class="sub">${report.purchases.length} pembelian</span>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head">
        <h3>Omzet per hari</h3>
        <div class="spacer"></div>
        <button class="btn sm ghost" data-quick-range="1">Hari ini</button>
        <button class="btn sm ghost" data-quick-range="7">7 hari</button>
        <button class="btn sm ghost" data-quick-range="30">30 hari</button>
      </div>
      ${report.byDay.length ? `
        <div class="bars" style="overflow-x:auto;gap:${report.byDay.length > 14 ? 4 : 8}px">
          ${report.byDay.map((d) => `
            <div class="bar ${d.date === localDateKey() ? 'today' : 'hot'}" title="${formatDay(`${d.date}T00:00:00`)}: ${formatRupiah(d.total)}">
              <div class="fill" style="height:${Math.max(4, Math.round((d.total / maxDay) * 100))}%"></div>
              <span>${d.date.slice(8)}/${d.date.slice(5, 7)}</span>
            </div>`).join('')}
        </div>` : '<p class="muted" style="padding:20px 16px">Belum ada penjualan pada rentang ini.</p>'}
    </div>

    <div class="dash-grid">
      <div class="card">
        <div class="card-head"><h3>Menu terlaris</h3><div class="spacer"></div><span class="pill blue">Top ${report.topItems.length}</span></div>
        <div class="list">
          ${report.topItems.length ? report.topItems.map((item) => `
            <div class="list-item">
              <span class="thumb">${esc(item.emoji || '🍽️')}</span>
              <span class="grow">
                <span class="name">${esc(item.name)}</span>
                <span class="sub">${item.qty} terjual</span>
                <span style="display:block;height:5px;border-radius:99px;background:var(--line-2);margin-top:5px">
                  <span style="display:block;height:100%;border-radius:99px;background:var(--blue);width:${Math.round((item.qty / maxItem) * 100)}%"></span>
                </span>
              </span>
              <b>${formatRupiah(item.total)}</b>
            </div>`).join('') : '<p class="muted">Belum ada penjualan.</p>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Metode bayar</h3></div>
        <div class="list">
          ${paymentEntries.length ? paymentEntries.map(([method, amount]) => `
            <div class="list-item">
              <span class="thumb">${RULES.paymentMethods[method]?.icon || '💳'}</span>
              <span class="grow"><span class="name">${RULES.paymentMethods[method]?.label || method}</span>
                <span class="sub">${paymentTotal ? Math.round((amount / paymentTotal) * 100) : 0}% dari pembayaran</span></span>
              <b>${formatRupiah(amount)}</b>
            </div>`).join('') : '<p class="muted">Belum ada pembayaran.</p>'}
        </div>
        <div class="card-head" style="border-top:1px solid var(--line-2)"><h3>Kategori</h3></div>
        <div class="list">
          ${(report.byCategory || []).length ? report.byCategory.map((c) => `
            <div class="list-item">
              <span class="grow"><span class="name">${esc(c.category)}</span><span class="sub">${c.qty} item</span></span>
              <b>${formatRupiah(c.total)}</b>
            </div>`).join('') : '<p class="muted">Belum ada data kategori.</p>'}
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Pembelian pada rentang ini</h3></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Waktu</th><th>Supplier</th><th>Catatan</th><th class="r">Item</th><th class="r">Total</th></tr></thead>
          <tbody>
            ${report.purchases.length ? report.purchases.map((p) => `
              <tr>
                <td>${formatDateTime(p.at)}</td>
                <td>${esc(p.supplierName || '—')}</td>
                <td class="muted">${esc(p.note || '—')}</td>
                <td class="r">${p.items.reduce((s, i) => s + i.qty, 0)}</td>
                <td class="r"><b>${formatRupiah(p.total)}</b></td>
              </tr>`).join('') : '<tr><td colspan="5" class="muted">Tidak ada pembelian pada rentang ini.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Shift
// ---------------------------------------------------------------------------
function renderShift(root) {
  const body = root.querySelector('#report-body');
  if (!body) return;
  if (!store.staff) {
    body.innerHTML = `
      <div class="card card-pad" style="text-align:center;padding:34px">
        <div style="font-size:32px">🔒</div>
        <h3 style="margin:8px 0 4px">Shift terkunci</h3>
        <p class="muted">Masuk sebagai staf untuk membuka atau menutup shift.</p>
      </div>`;
    return;
  }

  const shift = store.shift;
  const summary = shift?.summary || {};
  const history = store.data.shifts || [];

  body.innerHTML = `
    ${shift ? `
      <div class="grid-4">
        <div class="stat-card accent">
          <span class="lbl">${icon('shift', 14)} Shift aktif</span>
          <span class="val">${formatRupiah(summary.revenue || 0)}</span>
          <span class="sub">Sejak ${formatDateTime(shift.openedAt)}</span>
        </div>
        <div class="stat-card lime">
          <span class="lbl">${icon('order', 14)} Transaksi</span>
          <span class="val">${formatNumber(summary.orders || 0)}</span>
          <span class="sub">Rata-rata ${formatRupiah(summary.average || 0)}</span>
        </div>
        <div class="stat-card">
          <span class="lbl">${icon('wallet', 14)} Tunai di laci</span>
          <span class="val">${formatRupiah(summary.expectedCash || 0)}</span>
          <span class="sub">Kas awal ${formatRupiah(shift.openingCash || 0)}</span>
        </div>
        <div class="stat-card">
          <span class="lbl">${icon('qr', 14)} Non-tunai</span>
          <span class="val">${formatRupiah(summary.nonCashSales || 0)}</span>
          <span class="sub">QRIS / kartu / EDC</span>
        </div>
      </div>

      <div class="dash-grid">
        <div class="card">
          <div class="card-head"><h3>Rincian shift berjalan</h3><div class="spacer"></div>
            <button class="btn sm outline" data-shift-close>Tutup shift</button></div>
          <div class="list">
            <div class="list-item"><span class="grow"><div class="name">Kas awal</div><div class="sub">Modal di laci</div></span><b>${formatRupiah(shift.openingCash || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Penjualan tunai</div><div class="sub">Masuk laci</div></span><b>${formatRupiah(summary.cashSales || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Penjualan non-tunai</div><div class="sub">QRIS / kartu</div></span><b>${formatRupiah(summary.nonCashSales || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Refund tunai</div><div class="sub">${summary.refundedOrders || 0} pesanan</div></span><b>-${formatRupiah(summary.refundCash || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Kas seharusnya</div><div class="sub">Kas awal + tunai - refund</div></span><b>${formatRupiah(summary.expectedCash || 0)}</b></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Ringkasan pajak & diskon</h3></div>
          <div class="list">
            <div class="list-item"><span class="grow"><div class="name">Diskon diberikan</div></span><b>${formatRupiah(summary.discount || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Service charge</div></span><b>${formatRupiah(summary.service || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Pajak</div></span><b>${formatRupiah(summary.tax || 0)}</b></div>
            <div class="list-item"><span class="grow"><div class="name">Omzet bersih tercatat</div></span><b>${formatRupiah(summary.revenue || 0)}</b></div>
          </div>
        </div>
      </div>` : `
      <div class="card card-pad" style="text-align:center;padding:34px">
        <div style="font-size:32px">🕘</div>
        <h3 style="margin:8px 0 4px">Belum ada shift terbuka</h3>
        <p class="muted">Buka shift dengan mengisi kas awal sebelum mulai menerima pembayaran.</p>
        <button class="btn primary" data-shift-open style="margin-top:14px">${icon('shift', 15)} Buka shift</button>
      </div>`}

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Riwayat shift</h3><div class="spacer"></div><span class="muted">${history.length} shift</span></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Buka</th><th>Tutup</th><th class="r">Transaksi</th><th class="r">Omzet</th><th class="r">Kas awal</th><th class="r">Setoran</th><th class="r">Selisih</th></tr></thead>
          <tbody>
            ${history.length ? history.map((s) => {
              const sum = s.summary || (shift && s.id === shift.id ? summary : null);
              return `<tr>
                <td>${formatDateTime(s.openedAt)}</td>
                <td>${s.closedAt ? formatDateTime(s.closedAt) : '<span class="pill green">Aktif</span>'}</td>
                <td class="r">${sum?.orders ?? '—'}</td>
                <td class="r">${sum ? formatRupiah(sum.revenue || 0) : '—'}</td>
                <td class="r">${formatRupiah(s.openingCash || 0)}</td>
                <td class="r">${s.closedAt ? formatRupiah(s.closingCash || 0) : '—'}</td>
                <td class="r">${s.closedAt ? `<span class="pill ${(sum?.difference || 0) === 0 ? 'green' : 'red'}">${formatRupiah(sum?.difference || 0)}</span>` : '—'}</td>
              </tr>`;
            }).join('') : '<tr><td colspan="7" class="muted">Belum ada shift.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  body.querySelector('[data-shift-close]')?.addEventListener('click', () => closeShiftDialog());
  body.querySelector('[data-shift-open]')?.addEventListener('click', () => openShiftDialog());
}