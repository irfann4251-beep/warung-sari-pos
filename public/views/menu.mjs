// views/menu.mjs — Manage Dish: daftar menu, tambah/ubah/hapus, kategori.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, toast, modal, confirmDialog } from '../ui.mjs';
import { formatRupiah } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';

export function render(root) {
  const products = (store.data.catalog || []).filter((p) => p.active || store.staff);
  const categories = store.data.categories || [];
  const query = store.ui.menuQuery || '';
  const filterCat = store.ui.menuCat || 'all';

  const filtered = products
    .filter((p) => (filterCat === 'all' ? true : p.category === filterCat))
    .filter((p) => (query ? p.name.toLowerCase().includes(query.toLowerCase()) : true));

  root.innerHTML = `
    <div class="section-head">
      <h2>Menu &amp; kategori</h2>
      <div class="spacer"></div>
      <label class="search" style="max-width:260px">
        ${icon('search', 16)}
        <input id="dish-search" placeholder="Cari menu" value="${esc(query)}" />
      </label>
      <button class="btn sm ghost" id="add-category">${icon('plus', 15)} Kategori</button>
      <button class="btn primary sm" id="add-dish">${icon('plus', 15)} Menu baru</button>
    </div>

    <div class="menu-filters" id="dish-cats">
      <button data-cat="all" class="${filterCat === 'all' ? 'active' : ''}">Semua <span class="count">${products.length}</span></button>
      ${categories.map((c) => {
        const count = products.filter((p) => p.category === c.id).length;
        return `<button data-cat="${c.id}" class="${filterCat === c.id ? 'active' : ''}">${esc(c.name)} <span class="count">${count}</span></button>`;
      }).join('')}
    </div>

    <div class="card table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Menu</th><th>Kategori</th><th class="r">Harga jual</th><th class="r">Harga pokok</th>
            <th class="r">Margin</th><th class="r">Stok</th><th>Status</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${filtered.length ? filtered.map((p) => {
            const margin = p.price - (p.cost || 0);
            const cat = categories.find((c) => c.id === p.category)?.name || p.category;
            return `<tr data-row="${p.id}">
              <td>
                <div style="display:flex;align-items:center;gap:9px">
                  <span class="mc-thumb ${p.image ? 'has-img' : ''}" style="width:32px;height:32px;font-size:15px">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy" decoding="async" />` : (p.emoji || '🍽️')}</span>
                  <div><b>${esc(p.name)}</b><div class="muted">${esc((p.aliases || []).slice(0, 3).join(', '))}</div></div>
                </div>
              </td>
              <td>${esc(cat)}</td>
              <td class="r">${formatRupiah(p.price)}</td>
              <td class="r">${formatRupiah(p.cost || 0)}</td>
              <td class="r">${formatRupiah(margin)}</td>
              <td class="r">${p.stock}</td>
              <td><span class="pill ${p.active ? 'green' : 'red'}">${p.active ? 'Aktif' : 'Nonaktif'}</span></td>
              <td class="r"><button class="icon-btn plain" data-edit="${p.id}">${icon('edit', 15)}</button></td>
            </tr>`;
          }).join('') : '<tr><td colspan="8" class="muted">Tidak ada menu.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  root.querySelector('#dish-cats').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    store.ui.menuCat = btn.dataset.cat;
    store.emit();
  });

  const search = root.querySelector('#dish-search');
  search.addEventListener('input', () => {
    store.ui.menuQuery = search.value;
    const q = search.value.toLowerCase();
    root.querySelectorAll('tbody tr[data-row]').forEach((row) => {
      row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  root.querySelector('#add-dish').addEventListener('click', () => dishForm());
  root.querySelector('#add-category').addEventListener('click', () => categoryForm());
  root.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const product = products.find((p) => p.id === btn.dataset.edit);
      dishForm(product);
    });
  });
}

function dishForm(product = null) {
  if (!requireStaff('Masuk untuk mengubah menu.')) return;
  const categories = store.data.categories || [];
  const isEdit = Boolean(product);

  const m = modal({
    title: isEdit ? `Ubah ${product.name}` : 'Menu baru',
    body: `
      <div class="form-row">
        <div class="field"><label>Nama menu</label><input class="input" id="p-name" value="${esc(product?.name || '')}" placeholder="Rendang Daging" /></div>
        <div class="field"><label>Emoji</label><input class="input" id="p-emoji" value="${esc(product?.emoji || '🍽️')}" maxlength="4" /></div>
      </div>
      <div class="form-row">
        <div class="field"><label>Harga jual</label><input class="input" id="p-price" inputmode="numeric" value="${product?.price || ''}" placeholder="18000" /></div>
        <div class="field"><label>Harga pokok</label><input class="input" id="p-cost" inputmode="numeric" value="${product?.cost || ''}" placeholder="11000" /></div>
      </div>
      <div class="form-row">
        <div class="field">
          <label>Kategori</label>
          <select class="input" id="p-category">
            ${categories.map((c) => `<option value="${c.id}" ${product?.category === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Status</label>
          <select class="input" id="p-active">
            <option value="1" ${product?.active !== false ? 'selected' : ''}>Aktif</option>
            <option value="0" ${product?.active === false ? 'selected' : ''}>Nonaktif</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label>Kata kunci suara (pisahkan koma)</label>
        <input class="input" id="p-alias" value="${esc((product?.aliases || []).join(', '))}" placeholder="rendang, randang" />
      </div>
      <p class="hint">Kata kunci dipakai Mbak Sari untuk mengenali ucapan pelanggan.</p>
      <p class="error" id="p-error"></p>
    `,
    footer: `${isEdit ? '<button class="btn danger" data-delete>Nonaktifkan</button>' : ''}
      <button class="btn ghost" data-cancel>Batal</button>
      <button class="btn primary" data-ok>Simpan</button>`,
  });

  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());

  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    const payload = {
      id: product?.id,
      name: m.root.querySelector('#p-name').value.trim(),
      emoji: m.root.querySelector('#p-emoji').value.trim(),
      price: Number(String(m.root.querySelector('#p-price').value).replace(/\D/g, '')) || 0,
      cost: Number(String(m.root.querySelector('#p-cost').value).replace(/\D/g, '')) || 0,
      category: m.root.querySelector('#p-category').value,
      active: m.root.querySelector('#p-active').value === '1',
      aliases: m.root.querySelector('#p-alias').value.split(',').map((s) => s.trim()).filter(Boolean),
    };
    try {
      await transport.saveProduct(payload);
      m.close();
      await store.refresh();
      toast('Menu disimpan.', 'success');
    } catch (err) {
      m.root.querySelector('#p-error').textContent = err.message;
    }
  });

  m.root.querySelector('[data-delete]')?.addEventListener('click', async () => {
    const ok = await confirmDialog(`Nonaktifkan ${product.name}?`, { okLabel: 'Nonaktifkan', danger: true });
    if (!ok) return;
    try {
      await transport.deleteProduct(product.id);
      m.close();
      await store.refresh();
      toast('Menu dinonaktifkan.');
    } catch (err) {
      m.root.querySelector('#p-error').textContent = err.message;
    }
  });
}

function categoryForm() {
  if (!requireStaff('Masuk untuk menambah kategori.')) return;
  const m = modal({
    title: 'Kategori baru',
    size: 'narrow',
    body: `
      <div class="form-row">
        <div class="field"><label>Nama kategori</label><input class="input" id="c-name" placeholder="Gorengan" /></div>
        <div class="field"><label>Emoji</label><input class="input" id="c-emoji" value="🍢" maxlength="4" /></div>
      </div>
      <p class="error" id="c-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan</button>',
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    try {
      await transport.saveCategory({
        name: m.root.querySelector('#c-name').value.trim(),
        emoji: m.root.querySelector('#c-emoji').value.trim(),
      });
      m.close();
      await store.refresh();
      toast('Kategori ditambahkan.', 'success');
    } catch (err) {
      m.root.querySelector('#c-error').textContent = err.message;
    }
  });
}
