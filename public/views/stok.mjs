// views/stok.mjs — restok, stok opname, kartu stok, dan supplier.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, toast, modal, formatDay, formatDateTime } from '../ui.mjs';
import { formatRupiah, formatNumber } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';

const MOVE_LABEL = {
  sale: 'Penjualan',
  purchase: 'Restok',
  opname: 'Opname',
  void: 'Pesanan batal',
  refund: 'Refund',
  adjust: 'Penyesuaian',
};

export function render(root) {
  const data = store.data;
  const products = (data.catalog || []).filter((p) => p.active);
  const tab = store.ui.stockTab || 'restok';
  const low = data.lowStock || [];
  const stockValue = products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.cost) || 0), 0);

  root.innerHTML = `
    <div class="grid-4">
      <div class="stat-card accent">
        <span class="lbl">${icon('box', 14)} Total SKU aktif</span>
        <span class="val">${formatNumber(products.length)}</span>
        <span class="sub">${low.length} item perlu restok</span>
      </div>
      <div class="stat-card lime">
        <span class="lbl">${icon('wallet', 14)} Nilai stok</span>
        <span class="val">${formatRupiah(stockValue)}</span>
        <span class="sub">Harga pokok × stok fisik</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('warning', 14)} Stok menipis</span>
        <span class="val">${formatNumber(low.length)}</span>
        <span class="sub">${low.slice(0, 2).map((p) => p.name).join(', ') || 'Semua aman'}</span>
      </div>
      <div class="stat-card">
        <span class="lbl">${icon('users', 14)} Supplier</span>
        <span class="val">${formatNumber((data.suppliers || []).length)}</span>
        <span class="sub">${(data.purchases || []).length} pembelian tercatat</span>
      </div>
    </div>

    <div class="seg" id="stock-tabs" style="margin-top:16px">
      <button data-tab="restok" class="${tab === 'restok' ? 'active' : ''}">Restok</button>
      <button data-tab="opname" class="${tab === 'opname' ? 'active' : ''}">Stok Opname</button>
      <button data-tab="kartu" class="${tab === 'kartu' ? 'active' : ''}">Kartu Stok</button>
    </div>

    <div id="stock-panel">
      ${tab === 'restok' ? restokPanel(products, low) : tab === 'opname' ? opnamePanel(products) : kartuPanel(products)}
    </div>
  `;

  root.querySelector('#stock-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    store.ui.stockTab = btn.dataset.tab;
    store.emit();
  });

  if (tab === 'restok') bindRestok(root, products);
  if (tab === 'opname') bindOpname(root);
  if (tab === 'kartu') bindKartu(root, products);
}

// ---------------------------------------------------------------------------
// Restok
// ---------------------------------------------------------------------------
function restokPanel(products, low) {
  const purchases = store.data.purchases || [];
  const suppliers = store.data.suppliers || [];

  return `
    <div class="section-head">
      <h2>Restok bahan & menu</h2>
      <div class="spacer"></div>
      <button class="btn sm ghost" id="new-supplier">${icon('plus', 15)} Supplier</button>
      <button class="btn primary sm" id="new-purchase">${icon('plus', 15)} Restok baru</button>
    </div>

    <div class="dash-grid" style="margin-top:0">
      <div class="card">
        <div class="card-head"><h3>Pembelian terakhir</h3><div class="spacer"></div><span class="pill blue">${purchases.length} transaksi</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Waktu</th><th>Supplier</th><th class="r">Item</th><th class="r">Total</th></tr></thead>
            <tbody>
              ${purchases.length ? purchases.slice(0, 12).map((p) => `
                <tr>
                  <td>${formatDateTime(p.at)}</td>
                  <td>${esc(p.supplierName || '—')}${p.note ? `<div class="muted">${esc(p.note)}</div>` : ''}</td>
                  <td class="r">${p.items.reduce((s, i) => s + i.qty, 0)}</td>
                  <td class="r"><b>${formatRupiah(p.total)}</b></td>
                </tr>`).join('') : '<tr><td colspan="4" class="muted">Belum ada pembelian.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Perlu restok</h3></div>
        <div class="list">
          ${low.length ? low.slice(0, 8).map((p) => `
            <div class="list-item">
              <span class="thumb">${esc(p.emoji || '📦')}</span>
              <span class="grow"><span class="name">${esc(p.name)}</span><span class="sub">tersedia ${p.available}</span></span>
              <span class="pill ${p.stock <= 0 ? 'red' : 'amber'}">${p.stock} porsi</span>
            </div>`).join('') : '<p class="muted">Semua stok di atas ambang aman.</p>'}
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Supplier</h3><div class="spacer"></div><span class="muted">${suppliers.length} terdaftar</span></div>
      <div class="list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
        ${suppliers.length ? suppliers.map((s) => `
          <div class="list-item">
            <span class="thumb">🏪</span>
            <span class="grow"><span class="name">${esc(s.name)}</span><span class="sub">${esc(s.phone || s.note || 'Tanpa kontak')}</span></span>
            <button class="icon-btn plain" data-edit-supplier="${s.id}" title="Ubah supplier">${icon('edit', 15)}</button>
          </div>`).join('') : '<p class="muted">Belum ada supplier.</p>'}
      </div>
    </div>
  `;
}

function bindRestok(root, products) {
  const suppliers = store.data.suppliers || [];

  root.querySelector('#new-purchase').addEventListener('click', () => purchaseDialog(products, suppliers));
  root.querySelector('#new-supplier').addEventListener('click', () => supplierDialog());
  root.querySelectorAll('[data-edit-supplier]').forEach((btn) => {
    btn.addEventListener('click', () => supplierDialog(suppliers.find((s) => s.id === btn.dataset.editSupplier)));
  });
}

function productOptions(products, selected = '') {
  return products.map((p) => `<option value="${p.id}" data-cost="${Number(p.cost) || 0}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)} · sisa ${p.stock}</option>`).join('');
}

function purchaseDialog(products, suppliers) {
  if (!requireStaff('Masuk untuk mencatat restok.')) return;
  if (!products.length) {
    toast('Belum ada menu aktif untuk direstok.', 'error');
    return;
  }

  const m = modal({
    title: 'Restok baru',
    body: `
      <div class="form-row">
        <div class="field">
          <label>Supplier</label>
          <select class="input" id="po-supplier">
            <option value="">Tanpa supplier</option>
            ${suppliers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Catatan</label><input class="input" id="po-note" placeholder="mis. belanja pasar pagi" /></div>
      </div>
      <div class="section-head" style="margin:14px 0 8px">
        <h3 style="font-size:13px">Barang yang dibeli</h3>
        <div class="spacer"></div>
        <button class="btn sm ghost" type="button" id="po-add">${icon('plus', 14)} Baris</button>
      </div>
      <div id="po-lines" style="display:flex;flex-direction:column;gap:8px"></div>
      <p class="error" id="po-error"></p>
      <p class="hint">Jumlah stok bertambah otomatis setelah disimpan.</p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan restok</button>',
  });

  const lines = m.root.querySelector('#po-lines');

  const addLine = () => {
    const row = document.createElement('div');
    row.className = 'po-line form-row';
    row.style.gridTemplateColumns = 'minmax(0,2fr) 74px 108px 32px';
    row.style.alignItems = 'end';
    row.innerHTML = `
      <div class="field"><label>Menu / bahan</label><select class="input po-product">${productOptions(products)}</select></div>
      <div class="field"><label>Qty</label><input class="input po-qty" inputmode="numeric" value="1" /></div>
      <div class="field"><label>Harga beli</label><input class="input po-cost" inputmode="numeric" value="${Number(products[0].cost) || 0}" /></div>
      <button class="icon-btn plain po-del" type="button" title="Hapus baris">${icon('trash', 15)}</button>
    `;
    row.querySelector('.po-product').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      row.querySelector('.po-cost').value = opt?.dataset.cost || 0;
    });
    row.querySelector('.po-del').addEventListener('click', () => {
      if (lines.children.length > 1) row.remove();
    });
    lines.appendChild(row);
  };

  addLine();
  m.root.querySelector('#po-add').addEventListener('click', addLine);
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());

  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    const items = Array.from(lines.querySelectorAll('.po-line')).map((row) => ({
      id: row.querySelector('.po-product').value,
      qty: Number(String(row.querySelector('.po-qty').value).replace(/\D/g, '')) || 0,
      cost: Number(String(row.querySelector('.po-cost').value).replace(/\D/g, '')) || 0,
    })).filter((i) => i.qty > 0);

    if (!items.length) {
      m.root.querySelector('#po-error').textContent = 'Isi jumlah barang minimal satu baris.';
      return;
    }
    try {
      await transport.purchase({
        supplierId: m.root.querySelector('#po-supplier').value || null,
        note: m.root.querySelector('#po-note').value.trim(),
        items,
      });
      m.close();
      await store.refresh();
      toast('Restok disimpan, stok bertambah.', 'success');
    } catch (err) {
      m.root.querySelector('#po-error').textContent = err.message;
    }
  });
}

function supplierDialog(supplier = null) {
  if (!requireStaff('Masuk untuk mengelola supplier.')) return;
  const m = modal({
    title: supplier ? `Ubah ${supplier.name}` : 'Supplier baru',
    size: 'narrow',
    body: `
      <div class="field"><label>Nama supplier</label><input class="input" id="s-name" value="${esc(supplier?.name || '')}" placeholder="Pasar Pagi" /></div>
      <div class="field"><label>Nomor HP</label><input class="input" id="s-phone" value="${esc(supplier?.phone || '')}" placeholder="0812…" /></div>
      <div class="field"><label>Catatan</label><input class="input" id="s-note" value="${esc(supplier?.note || '')}" placeholder="Barang yang biasa dipasok" /></div>
      <p class="error" id="s-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan</button>',
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    try {
      await transport.saveSupplier({
        id: supplier?.id,
        name: m.root.querySelector('#s-name').value.trim(),
        phone: m.root.querySelector('#s-phone').value.trim(),
        note: m.root.querySelector('#s-note').value.trim(),
      });
      m.close();
      await store.refresh();
      toast('Supplier disimpan.', 'success');
    } catch (err) {
      m.root.querySelector('#s-error').textContent = err.message;
    }
  });
}

// ---------------------------------------------------------------------------
// Stok opname
// ---------------------------------------------------------------------------
function opnamePanel(products) {
  const history = store.data.opnames || [];
  return `
    <div class="section-head">
      <h2>Stok opname</h2>
      <div class="spacer"></div>
      <span class="muted">Hitung fisik, sistem menyesuaikan selisihnya.</span>
    </div>

    <div class="card">
      <div class="card-head"><h3>Hitung stok hari ini</h3><div class="spacer"></div><button class="btn primary sm" id="save-opname">Simpan opname</button></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Menu / bahan</th><th class="r">Stok sistem</th><th class="r">Hitung fisik</th><th class="r">Selisih</th></tr></thead>
          <tbody>
            ${products.map((p) => `
              <tr data-opname-row="${p.id}" data-system="${p.stock}">
                <td><div style="display:flex;align-items:center;gap:8px"><span class="mc-thumb" style="width:30px;height:30px;font-size:14px">${esc(p.emoji || '📦')}</span><b>${esc(p.name)}</b></div></td>
                <td class="r">${p.stock}</td>
                <td class="r"><input class="input" style="max-width:100px;margin-left:auto;text-align:right" data-counted="${p.id}" inputmode="numeric" value="${p.stock}" /></td>
                <td class="r" data-diff>0</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="card-pad" style="border-top:1px solid var(--line-2)">
        <div class="form-row">
          <div class="field"><label>Catatan opname</label><input class="input" id="opname-note" placeholder="mis. selisih karena tumpah" /></div>
          <div class="field" style="justify-content:flex-end"><span class="muted">Total selisih</span><b id="opname-total">0</b></div>
        </div>
        <p class="error" id="opname-error"></p>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Riwayat opname</h3></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Waktu</th><th>Catatan</th><th class="r">Item dihitung</th><th class="r">Selisih</th><th></th></tr></thead>
          <tbody>
            ${history.length ? history.map((op) => {
              const diff = op.lines.reduce((s, l) => s + l.diff, 0);
              return `<tr>
                <td>${formatDateTime(op.at)}</td>
                <td>${esc(op.note || '—')}</td>
                <td class="r">${op.lines.length}</td>
                <td class="r"><span class="pill ${diff === 0 ? 'green' : diff < 0 ? 'red' : 'amber'}">${diff > 0 ? '+' : ''}${diff}</span></td>
                <td class="r"><button class="btn sm ghost" data-opname-detail="${op.id}">Lihat</button></td>
              </tr>`;
            }).join('') : '<tr><td colspan="5" class="muted">Belum ada opname.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function bindOpname(root) {
  const inputs = Array.from(root.querySelectorAll('[data-counted]'));
  const total = root.querySelector('#opname-total');

  const refresh = () => {
    let sum = 0;
    for (const input of inputs) {
      const row = input.closest('[data-opname-row]');
      const system = Number(row.dataset.system) || 0;
      const counted = Number(String(input.value).replace(/\D/g, ''));
      const diff = Number.isFinite(counted) ? counted - system : 0;
      sum += diff;
      const cell = row.querySelector('[data-diff]');
      cell.textContent = diff > 0 ? `+${diff}` : String(diff);
      cell.style.color = diff === 0 ? 'var(--muted)' : diff < 0 ? 'var(--red)' : 'var(--green)';
      cell.style.fontWeight = diff === 0 ? '400' : '700';
    }
    total.textContent = sum > 0 ? `+${sum}` : String(sum);
    total.style.color = sum === 0 ? 'var(--ink)' : sum < 0 ? 'var(--red)' : 'var(--green)';
  };

  inputs.forEach((input) => input.addEventListener('input', refresh));
  refresh();

  root.querySelector('#save-opname').addEventListener('click', async () => {
    if (!requireStaff('Masuk untuk menyimpan opname.')) return;
    const items = inputs.map((input) => ({
      id: input.dataset.counted,
      counted: Number(String(input.value).replace(/\D/g, '')) || 0,
    }));
    try {
      await transport.opname({ items, note: root.querySelector('#opname-note').value.trim() });
      await store.refresh();
      toast('Stok opname disimpan.', 'success');
    } catch (err) {
      root.querySelector('#opname-error').textContent = err.message;
    }
  });

  const history = store.data.opnames || [];
  root.querySelectorAll('[data-opname-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const op = history.find((o) => o.id === btn.dataset.opnameDetail);
      if (op) opnameDetail(op);
    });
  });
}

function opnameDetail(op) {
  const m = modal({
    title: `Opname ${formatDay(op.at)}`,
    body: `
      <p class="muted" style="margin-bottom:10px">${esc(op.note || 'Tanpa catatan')}</p>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Menu</th><th class="r">Sistem</th><th class="r">Fisik</th><th class="r">Selisih</th></tr></thead>
          <tbody>
            ${op.lines.map((l) => `
              <tr><td>${esc(l.name)}</td><td class="r">${l.system}</td><td class="r">${l.counted}</td>
              <td class="r"><span class="pill ${l.diff === 0 ? 'green' : l.diff < 0 ? 'red' : 'amber'}">${l.diff > 0 ? '+' : ''}${l.diff}</span></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `,
    footer: '<button class="btn ghost" data-close>Tutup</button>',
  });
  m.root.querySelector('[data-close]').addEventListener('click', () => m.close());
}

// ---------------------------------------------------------------------------
// Kartu stok
// ---------------------------------------------------------------------------
function kartuPanel(products) {
  const selected = store.ui.stockProduct || products[0]?.id || '';
  return `
    <div class="section-head">
      <h2>Kartu stok</h2>
      <div class="spacer"></div>
      <select class="select" id="stock-product" style="min-width:220px">
        ${products.map((p) => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
    </div>
    <div class="card">
      <div class="card-head"><h3 id="card-title">Mutasi stok</h3><div class="spacer"></div><span class="pill blue" id="card-stock">—</span></div>
      <div id="card-body" class="table-wrap">
        <p class="muted" style="padding:16px">Memuat kartu stok…</p>
      </div>
    </div>
  `;
}

function bindKartu(root, products) {
  const select = root.querySelector('#stock-product');
  const load = async (productId) => {
    const body = root.querySelector('#card-body');
    const product = products.find((p) => p.id === productId);
    root.querySelector('#card-title').textContent = product ? `Mutasi ${product.name}` : 'Mutasi stok';
    root.querySelector('#card-stock').textContent = product ? `${product.stock} porsi` : '—';

    if (!store.staff) {
      body.innerHTML = '<p class="muted" style="padding:16px">Masuk sebagai staf untuk melihat mutasi stok.</p>';
      return;
    }
    try {
      const card = await transport.stockCard(productId);
      const moves = card.moves || [];
      body.innerHTML = `
        <table class="table">
          <thead><tr><th>Waktu</th><th>Jenis</th><th>Referensi</th><th class="r">Perubahan</th><th class="r">Stok akhir</th></tr></thead>
          <tbody>
            ${moves.length ? moves.map((mv) => `
              <tr>
                <td>${formatDateTime(mv.at)}</td>
                <td><span class="pill ${mv.qty < 0 ? 'amber' : 'green'}">${MOVE_LABEL[mv.reason] || mv.reason}</span></td>
                <td>${esc(mv.ref || '—')}</td>
                <td class="r" style="color:${mv.qty < 0 ? 'var(--red)' : 'var(--green)'};font-weight:700">${mv.qty > 0 ? '+' : ''}${mv.qty}</td>
                <td class="r"><b>${mv.stockAfter}</b></td>
              </tr>`).join('') : '<tr><td colspan="5" class="muted">Belum ada mutasi untuk menu ini.</td></tr>'}
          </tbody>
        </table>`;
    } catch (err) {
      body.innerHTML = `<p class="muted" style="padding:16px">${esc(err.message)}</p>`;
    }
  };

  select.addEventListener('change', () => {
    store.ui.stockProduct = select.value;
    load(select.value);
  });
  if (select.value) load(select.value);
}