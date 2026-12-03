// views/pelanggan.mjs — member warung: poin, kunjungan, total belanja.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, toast, modal, initials, formatDay, timeAgo } from '../ui.mjs';
import { formatRupiah, formatNumber } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';
import { go } from '../app.mjs';

export function render(root) {
  if (!store.staff) {
    root.innerHTML = lockedPanel();
    root.querySelector('[data-login]')?.addEventListener('click', () => requireStaff('Masuk untuk membuka data pelanggan.'));
    return;
  }

  const data = store.data;
  const customers = data.customers || [];
  const orders = (data.orders || []).filter((o) => o.status === 'paid');
  const query = (store.ui.customerQuery || '').toLowerCase().trim();

  const filtered = customers
    .filter((c) => (query ? `${c.name} ${c.phone || ''}`.toLowerCase().includes(query) : true))
    .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));

  const totalSpent = customers.reduce((s, c) => s + (c.totalSpent || 0), 0);
  const totalPoints = customers.reduce((s, c) => s + (c.points || 0), 0);
  const visits = customers.reduce((s, c) => s + (c.visits || 0), 0);

  root.innerHTML = `
    <div class="grid-4">
      <div class="stat-card accent">
        <span class="lbl">${icon('users', 14)} Total member</span>
        <span class="val">${formatNumber(customers.length)}</span>
        <span class="sub">${formatNumber(visits)} kunjungan tercatat</span>
      </div>
      <div class="stat-card lime">
        <span class="lbl">${icon('wallet', 14)} Total belanja member</span>
        <span class="val">${formatRupiah(totalSpent)}</span>
        <span class="sub">Sepanjang waktu</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('bookmark', 14)} Poin beredar</span>
        <span class="val">${formatNumber(totalPoints)}</span>
        <span class="sub">1 poin per Rp1.000 belanja</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('order', 14)} Rata-rata belanja</span>
        <span class="val">${formatRupiah(visits ? Math.round(totalSpent / visits) : 0)}</span>
        <span class="sub">Per kunjungan</span>
      </div>
    </div>

    <div class="section-head">
      <h2>Daftar pelanggan</h2>
      <div class="spacer"></div>
      <label class="search" style="max-width:280px">
        ${icon('search', 16)}
        <input id="customer-search" placeholder="Cari nama / nomor HP" value="${esc(store.ui.customerQuery || '')}" />
      </label>
      <button class="btn primary sm" id="add-customer">${icon('plus', 15)} Member baru</button>
    </div>

    <div class="card table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Pelanggan</th><th>Kontak</th><th class="r">Kunjungan</th>
            <th class="r">Total belanja</th><th class="r">Poin</th><th>Terakhir</th><th></th>
          </tr>
        </thead>
        <tbody id="customer-body">
          ${filtered.length ? filtered.map((c) => customerRow(c, orders)).join('')
            : `<tr><td colspan="7" class="muted">Belum ada member. Tekan “Member baru” untuk menambahkan.</td></tr>`}
        </tbody>
      </table>
    </div>

    <div class="dash-grid">
      <div class="card">
        <div class="card-head"><h3>Member paling sering datang</h3></div>
        <div class="list">
          ${customers.length ? [...customers].sort((a, b) => (b.visits || 0) - (a.visits || 0)).slice(0, 5).map((c) => `
            <button class="list-item" data-detail="${c.id}">
              <span class="thumb">${esc(initials(c.name))}</span>
              <span class="grow"><span class="name">${esc(c.name)}</span><span class="sub">${c.visits || 0} kunjungan · ${formatNumber(c.points || 0)} poin</span></span>
              <b>${formatRupiah(c.totalSpent || 0)}</b>
            </button>`).join('') : '<p class="muted">Belum ada data.</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Poin teratas</h3></div>
        <div class="list">
          ${customers.length ? [...customers].sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 5).map((c) => `
            <button class="list-item" data-detail="${c.id}">
              <span class="thumb">⭐</span>
              <span class="grow"><span class="name">${esc(c.name)}</span><span class="sub">${formatNumber(c.points || 0)} poin tersedia</span></span>
              <span class="pill lime">${formatNumber(c.points || 0)}</span>
            </button>`).join('') : '<p class="muted">Belum ada poin.</p>'}
        </div>
      </div>
    </div>
  `;

  const search = root.querySelector('#customer-search');
  search.addEventListener('input', () => {
    store.ui.customerQuery = search.value;
    const q = search.value.toLowerCase().trim();
    root.querySelectorAll('#customer-body tr[data-row]').forEach((row) => {
      row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  root.querySelector('#add-customer').addEventListener('click', () => customerForm());

  root.querySelectorAll('[data-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const customer = customers.find((c) => c.id === btn.dataset.detail);
      if (customer) customerDetail(customer, orders);
    });
  });
  root.querySelectorAll('[data-edit-customer]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const customer = customers.find((c) => c.id === btn.dataset.editCustomer);
      if (customer) customerForm(customer);
    });
  });
  root.querySelectorAll('[data-order-customer]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const customer = customers.find((c) => c.id === btn.dataset.orderCustomer);
      if (!customer) return;
      store.setDraft({ customerId: customer.id });
      go('kasir');
      toast(`${customer.name} dipilih untuk pesanan ini.`, 'success');
    });
  });
}

function lockedPanel() {
  return `
    <div class="card card-pad" style="max-width:520px;margin:40px auto;text-align:center">
      <div style="font-size:36px">👥</div>
      <h2 style="margin:8px 0 4px">Data pelanggan terkunci</h2>
      <p class="muted">Masuk sebagai staf untuk melihat member, poin, dan riwayat belanja.</p>
      <button class="btn primary" data-login style="margin-top:16px">Masuk sebagai staf</button>
    </div>`;
}

function customerRow(c, orders) {
  const last = orders.find((o) => o.customerId === c.id);
  return `
    <tr data-row="${c.id}">
      <td>
        <div style="display:flex;align-items:center;gap:9px">
          <span class="mc-thumb" style="width:32px;height:32px;font-size:12px;font-weight:800;color:var(--blue)">${esc(initials(c.name))}</span>
          <div><b>${esc(c.name)}</b>${c.note ? `<div class="muted">${esc(c.note)}</div>` : ''}</div>
        </div>
      </td>
      <td>${esc(c.phone || '—')}</td>
      <td class="r">${formatNumber(c.visits || 0)}</td>
      <td class="r">${formatRupiah(c.totalSpent || 0)}</td>
      <td class="r"><span class="pill lime">${formatNumber(c.points || 0)}</span></td>
      <td class="muted">${c.lastVisit ? timeAgo(c.lastVisit) : last ? timeAgo(last.paidAt || last.createdAt) : '—'}</td>
      <td class="r" style="white-space:nowrap">
        <button class="icon-btn plain" title="Pesan untuk member" data-order-customer="${c.id}">${icon('order', 15)}</button>
        <button class="icon-btn plain" title="Ubah" data-edit-customer="${c.id}">${icon('edit', 15)}</button>
      </td>
    </tr>`;
}

function customerDetail(customer, orders) {
  const history = orders.filter((o) => o.customerId === customer.id).slice(0, 8);
  const m = modal({
    title: customer.name,
    body: `
      <div class="grid-4" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr));margin-bottom:12px">
        <div class="stat-card"><span class="lbl">Kunjungan</span><span class="val">${formatNumber(customer.visits || 0)}</span></div>
        <div class="stat-card"><span class="lbl">Total belanja</span><span class="val" style="font-size:17px">${formatRupiah(customer.totalSpent || 0)}</span></div>
        <div class="stat-card lime"><span class="lbl">Poin</span><span class="val">${formatNumber(customer.points || 0)}</span></div>
      </div>
      <div class="list" style="padding:0">
        <div class="list-item"><span class="grow"><div class="name">Nomor HP</div><div class="sub">${esc(customer.phone || 'Belum diisi')}</div></span></div>
        <div class="list-item"><span class="grow"><div class="name">Catatan</div><div class="sub">${esc(customer.note || '—')}</div></span></div>
        <div class="list-item"><span class="grow"><div class="name">Member sejak</div><div class="sub">${customer.createdAt ? formatDay(customer.createdAt) : '—'}</div></span></div>
      </div>
      <h4 style="margin:14px 0 8px;font-size:13px">Riwayat transaksi</h4>
      <div class="list" style="padding:0">
        ${history.length ? history.map((o) => `
          <div class="list-item">
            <span class="thumb">${esc(o.items?.[0]?.emoji || '🧾')}</span>
            <span class="grow"><span class="name">#${esc(o.code || o.id.slice(-3))}</span><span class="sub">${formatDay(o.paidAt || o.createdAt)} · ${o.items.reduce((s, i) => s + i.qty, 0)} item</span></span>
            <b>${formatRupiah(o.total)}</b>
          </div>`).join('') : '<p class="muted">Belum ada transaksi.</p>'}
      </div>
    `,
    footer: `
      <button class="btn ghost" data-cancel>Tutup</button>
      <button class="btn outline" data-edit>${icon('edit', 14)} Ubah</button>
      <button class="btn primary" data-order>${icon('order', 14)} Pesan sekarang</button>`,
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-edit]').addEventListener('click', () => {
    m.close();
    customerForm(customer);
  });
  m.root.querySelector('[data-order]').addEventListener('click', () => {
    m.close();
    store.setDraft({ customerId: customer.id });
    go('kasir');
    toast(`${customer.name} dipilih untuk pesanan ini.`, 'success');
  });
}

function customerForm(customer = null) {
  if (!requireStaff('Masuk untuk menyimpan data pelanggan.')) return;
  const isEdit = Boolean(customer);
  const m = modal({
    title: isEdit ? `Ubah ${customer.name}` : 'Member baru',
    size: 'narrow',
    body: `
      <div class="field"><label>Nama pelanggan</label><input class="input" id="c-name" value="${esc(customer?.name || '')}" placeholder="Ibu Rina" /></div>
      <div class="form-row">
        <div class="field"><label>Nomor HP</label><input class="input" id="c-phone" inputmode="tel" value="${esc(customer?.phone || '')}" placeholder="0812…" /></div>
        <div class="field"><label>Poin awal</label><input class="input" id="c-points" inputmode="numeric" value="${customer?.points || 0}" ${isEdit ? '' : 'disabled title="Poin bertambah otomatis dari transaksi"'} /></div>
      </div>
      <div class="field"><label>Catatan</label><input class="input" id="c-note" value="${esc(customer?.note || '')}" placeholder="mis. alergi pedas, langganan rendang" /></div>
      <p class="hint">Poin didapat otomatis saat pesanan member dibayar.</p>
      <p class="error" id="c-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan</button>',
  });

  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    try {
      await transport.saveCustomer({
        id: customer?.id,
        name: m.root.querySelector('#c-name').value.trim(),
        phone: m.root.querySelector('#c-phone').value.trim(),
        note: m.root.querySelector('#c-note').value.trim(),
      });
      m.close();
      await store.refresh();
      toast('Pelanggan disimpan.', 'success');
    } catch (err) {
      m.root.querySelector('#c-error').textContent = err.message;
    }
  });
}