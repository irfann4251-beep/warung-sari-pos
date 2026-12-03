// views/meja.mjs — manajemen meja: status, tambah, ubah, hapus.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, toast, modal, confirmDialog, timeAgo } from '../ui.mjs';
import { formatRupiah } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';
import { go } from '../app.mjs';

export function render(root) {
  const tables = store.data.tables || [];
  const openOrders = (store.data.orders || []).filter((o) => ['open', 'in_process', 'ready'].includes(o.status));
  const zones = [...new Set(tables.map((t) => t.zone).filter(Boolean))];
  const busy = tables.filter((t) => t.occupied).length;

  root.innerHTML = `
    <div class="grid-4" style="margin-bottom:16px">
      <div class="stat-card"><span class="lbl">Total meja</span><span class="val">${tables.length}</span><span class="sub">${zones.length} area</span></div>
      <div class="stat-card accent"><span class="lbl">Terisi</span><span class="val">${busy}</span><span class="sub">${tables.length - busy} meja kosong</span></div>
      <div class="stat-card lime"><span class="lbl">Nilai pesanan berjalan</span><span class="val">${formatRupiah(openOrders.reduce((s, o) => s + o.total, 0))}</span><span class="sub">${openOrders.length} pesanan</span></div>
      <div class="stat-card"><span class="lbl">Rata-rata per meja</span><span class="val">${formatRupiah(openOrders.length ? Math.round(openOrders.reduce((s, o) => s + o.total, 0) / openOrders.length) : 0)}</span><span class="sub">Pesanan aktif</span></div>
    </div>

    <div class="section-head">
      <h2>Daftar meja</h2>
      <div class="spacer"></div>
      <button class="btn primary sm" id="add-table">${icon('plus', 15)} Tambah meja</button>
    </div>

    <div class="table-grid">
      ${tables.map(tableCard).join('')}
    </div>
  `;

  root.querySelector('#add-table').addEventListener('click', () => tableForm());

  root.querySelectorAll('[data-table]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-table]')) return;
      const table = tables.find((t) => t.id === card.dataset.table);
      if (!table) return;
      if (table.occupied) {
        const order = (store.data.orders || []).find((o) => o.id === table.orderId);
        if (order) {
          store.loadOrder(order);
          toast(`Pesanan ${table.name} dibuka.`);
          go('kasir');
        }
      } else {
        store.setDraft({ type: 'dine-in', tableId: table.id, orderId: null, code: null, items: [], customerId: null, note: '', discount: null });
        go('kasir');
      }
    });
  });

  root.querySelectorAll('[data-edit-table]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const table = tables.find((t) => t.id === btn.dataset.editTable);
      tableForm(table);
    });
  });
}

function tableCard(table) {
  const order = (store.data.orders || []).find((o) => o.id === table.orderId);
  return `
    <div class="table-card ${table.occupied ? 'busy' : 'free'}" data-table="${table.id}" role="button" tabindex="0">
      <div style="display:flex;align-items:center;gap:8px">
        <span class="tname">${esc(table.name)}</span>
        <div class="spacer" style="flex:1"></div>
        <button class="icon-btn plain" data-edit-table="${table.id}" aria-label="Ubah meja">${icon('edit', 15)}</button>
      </div>
      <span class="tmeta">${table.seats} kursi · ${esc(table.zone || 'Tanpa area')}</span>
      <div class="tstate">
        ${table.occupied
          ? `<span class="amount">${formatRupiah(table.orderTotal)}</span><span class="pill blue">${order ? timeAgo(order.createdAt) : 'Terisi'}</span>`
          : '<span class="pill green">Kosong</span><span class="muted">Ketuk untuk pesan</span>'}
      </div>
    </div>`;
}

function tableForm(table = null) {
  if (!requireStaff('Masuk untuk mengubah meja.')) return;
  const isEdit = Boolean(table);
  const m = modal({
    title: isEdit ? `Ubah ${table.name}` : 'Tambah meja',
    size: 'narrow',
    body: `
      <div class="field"><label>Nama meja</label><input class="input" id="t-name" value="${esc(table?.name || '')}" placeholder="Meja 9" /></div>
      <div class="form-row">
        <div class="field"><label>Kursi</label><input class="input" id="t-seats" type="number" min="1" value="${table?.seats || 4}" /></div>
        <div class="field"><label>Area</label><input class="input" id="t-zone" value="${esc(table?.zone || '')}" placeholder="Depan / Tengah" /></div>
      </div>
      <p class="error" id="t-error"></p>
    `,
    footer: `${isEdit ? '<button class="btn danger" data-delete>Hapus</button>' : ''}
      <button class="btn ghost" data-cancel>Batal</button>
      <button class="btn primary" data-ok>Simpan</button>`,
  });

  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    const payload = {
      id: table?.id,
      name: m.root.querySelector('#t-name').value.trim(),
      seats: Number(m.root.querySelector('#t-seats').value) || 1,
      zone: m.root.querySelector('#t-zone').value.trim(),
    };
    try {
      await transport.saveTable(payload);
      m.close();
      await store.refresh();
      toast('Meja disimpan.', 'success');
    } catch (err) {
      m.root.querySelector('#t-error').textContent = err.message;
    }
  });

  m.root.querySelector('[data-delete]')?.addEventListener('click', async () => {
    const ok = await confirmDialog(`Hapus ${table.name}?`, { okLabel: 'Hapus', danger: true });
    if (!ok) return;
    try {
      await transport.deleteTable(table.id);
      m.close();
      await store.refresh();
      toast('Meja dihapus.');
    } catch (err) {
      m.root.querySelector('#t-error').textContent = err.message;
    }
  });
}
