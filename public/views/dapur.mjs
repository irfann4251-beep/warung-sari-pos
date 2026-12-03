// views/dapur.mjs — Kitchen Display System.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, formatClock, minutesSince, toast } from '../ui.mjs';
import { formatRupiah, RULES } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';

let autoTimer = null;

export function render(root) {
  const tickets = (store.data.kitchen || []);
  const query = store.ui.kitchenQuery.toLowerCase().trim();
  const filtered = query
    ? tickets.filter((t) => `${t.code || ''}`.includes(query) || t.items.some((i) => i.name.toLowerCase().includes(query)))
    : tickets;

  const columns = [
    { id: 'in_process', label: 'Sedang dibuat', tone: 'amber' },
    { id: 'ready', label: 'Siap disajikan', tone: 'blue' },
    { id: 'paid', label: 'Sudah dibayar', tone: 'green' },
  ];

  root.innerHTML = `
    <div class="section-head">
      <h2>Antrean dapur</h2>
      <div class="spacer"></div>
      <label class="search" style="max-width:280px">
        ${icon('search', 16)}
        <input id="kitchen-search" placeholder="Cari nomor / menu" value="${esc(store.ui.kitchenQuery)}" />
      </label>
      <label class="chip-status" style="cursor:pointer">
        <input type="checkbox" id="kitchen-auto" ${autoTimer ? 'checked' : ''} style="margin:0" /> Muat otomatis
      </label>
      <button class="btn sm ghost" id="kitchen-refresh">${icon('refresh', 15)} Segarkan</button>
    </div>

    ${filtered.length ? `
      <div class="kitchen-grid">
        ${filtered.map(ticketCard).join('')}
      </div>` : `
      <div class="card card-pad">
        <p class="muted">Belum ada tiket. Tiket muncul setelah pesanan dikirim ke dapur atau dibayar.</p>
      </div>`}
  `;

  const search = root.querySelector('#kitchen-search');
  search.addEventListener('input', () => {
    store.ui.kitchenQuery = search.value;
    const q = search.value.toLowerCase().trim();
    root.querySelectorAll('.ticket').forEach((node) => {
      const text = node.textContent.toLowerCase();
      node.style.display = !q || text.includes(q) ? '' : 'none';
    });
  });

  root.querySelector('#kitchen-auto').addEventListener('change', (e) => {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (e.target.checked) {
      autoTimer = setInterval(() => {
        if (store.view !== 'dapur') {
          clearInterval(autoTimer);
          autoTimer = null;
          return;
        }
        store.refresh().catch(() => {});
      }, 12000);
    }
  });

  root.querySelector('#kitchen-refresh').addEventListener('click', async () => {
    await store.refresh();
    toast('Antrean diperbarui.');
  });

  root.querySelectorAll('[data-ready]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!requireStaff('Masuk untuk mengubah status tiket.')) return;
      try {
        await transport.kitchenDone(btn.dataset.ready);
        await store.refresh();
        toast('Tiket ditandai siap.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

function ticketCard(order) {
  const wait = minutesSince(order.createdAt);
  const late = wait >= 10;
  const type = RULES.orderTypes[order.type] || { label: order.type, icon: '🍽️' };
  const statusTone = order.kitchenDone ? 'green' : order.status === 'ready' ? 'blue' : 'amber';
  const statusLabel = order.kitchenDone ? 'Selesai' : order.status === 'ready' ? 'Siap' : 'Diproses';

  return `
    <article class="ticket ${order.kitchenDone ? 'done' : order.status === 'ready' ? 'ready' : ''}">
      <div class="ticket-head">
        <span class="ticket-code">#${esc(order.code || order.id.slice(-3))}</span>
        <span class="pill ${statusTone}">${statusLabel}</span>
      </div>
      <div class="oc-meta">
        <span>${type.icon} ${type.label}</span>
        <span class="when">${formatClock(order.createdAt)}</span>
      </div>
      <ul class="ticket-items">
        ${order.items.map((i) => `
          <li>
            <span class="q">${i.qty}×</span>
            <span>${esc(i.name)}${i.note ? `<div class="ticket-note">📝 ${esc(i.note)}</div>` : ''}</span>
          </li>`).join('')}
      </ul>
      ${order.note ? `<div class="ticket-note">Catatan: ${esc(order.note)}</div>` : ''}
      <div class="ticket-foot">
        <span class="ticket-wait ${late ? 'late' : ''}">${late ? '⚠️ ' : ''}${wait} menit</span>
        <div class="spacer" style="flex:1"></div>
        ${order.kitchenDone ? '<span class="pill green">Diantar</span>'
          : `<button class="btn sm primary" data-ready="${order.id}">${icon('check', 14)} Tandai siap</button>`}
      </div>
    </article>`;
}
