// auth.mjs — login staf, buka/tutup shift, dan penjaga aksi terbatas.

import { store } from './store.mjs';
import { transport } from './transport.mjs';
import { modal, toast, icon, esc } from './ui.mjs';
import { formatRupiah } from '../model.mjs';

export function requireStaff(message = 'Masuk sebagai staf dulu untuk melakukan ini.') {
  if (store.staff) return true;
  openLogin(message);
  return false;
}

export function openLogin(message = '') {
  const m = modal({
    title: 'Masuk staf',
    size: 'narrow',
    body: `
      <p class="muted">${esc(message || 'PIN tercetak di terminal saat server pertama kali dijalankan.')}</p>
      <div class="field"><label>Username</label><input class="input" id="login-user" value="${esc(store.info?.staffUser || 'admin')}" autocomplete="username" /></div>
      <div class="field"><label>PIN</label><input class="input" id="login-pin" type="password" inputmode="numeric" autocomplete="current-password" /></div>
      <p class="error" id="login-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Masuk</button>',
  });

  const pinInput = m.root.querySelector('#login-pin');
  pinInput.focus();

  const submit = async () => {
    const user = m.root.querySelector('#login-user').value.trim();
    const pin = pinInput.value.trim();
    try {
      await transport.login(user, pin);
      m.close();
      toast('Masuk sebagai staf.', 'success');
      await store.refresh();
    } catch (err) {
      m.root.querySelector('#login-error').textContent = err.message;
      pinInput.select();
    }
  };

  m.root.querySelector('[data-ok]').addEventListener('click', submit);
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  pinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
}

export async function toggleStaff() {
  if (!store.staff) {
    openLogin();
    return;
  }
  const m = modal({
    title: 'Akun staf',
    size: 'narrow',
    body: `<p class="muted">Masuk sebagai <b>${esc(store.staff.user)}</b>.</p>`,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn danger" data-logout>Keluar</button>',
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-logout]').addEventListener('click', async () => {
    await transport.logout();
    m.close();
    toast('Keluar dari akun staf.');
    await store.refresh();
  });
}

// ---------------------------------------------------------------------------
// Shift kasir
// ---------------------------------------------------------------------------
export function openShiftDialog() {
  if (!requireStaff('Masuk sebagai staf untuk membuka shift.')) return;

  const m = modal({
    title: 'Buka shift',
    size: 'narrow',
    body: `
      <p class="muted">Masukkan uang modal awal di laci kasir.</p>
      <div class="field">
        <label>Kas awal</label>
        <input class="input big" id="shift-opening" inputmode="numeric" placeholder="200000" value="200000" />
      </div>
      <div class="quick-cash" id="shift-quick">
        <button data-cash="100000">100rb</button>
        <button data-cash="200000">200rb</button>
        <button data-cash="500000">500rb</button>
      </div>
      <p class="error" id="shift-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Buka Shift</button>',
  });

  m.root.querySelector('#shift-quick').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cash]');
    if (btn) m.root.querySelector('#shift-opening').value = btn.dataset.cash;
  });

  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    const value = Number(String(m.root.querySelector('#shift-opening').value).replace(/\D/g, '')) || 0;
    try {
      await transport.openShift(value);
      m.close();
      toast('Shift dibuka.', 'success');
      await store.refresh();
    } catch (err) {
      m.root.querySelector('#shift-error').textContent = err.message;
    }
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
}

export function closeShiftDialog() {
  const shift = store.shift;
  if (!shift) return;
  if (!requireStaff()) return;

  const summary = shift.summary || {};
  const m = modal({
    title: 'Tutup shift',
    body: `
      <div class="list" style="padding:0">
        <div class="list-item"><span class="grow"><div class="name">Omzet shift</div><div class="sub">${summary.orders || 0} transaksi</div></span><b class="amount">${formatRupiah(summary.revenue || 0)}</b></div>
        <div class="list-item"><span class="grow"><div class="name">Tunai</div><div class="sub">Masuk laci</div></span><b class="amount">${formatRupiah(summary.cashSales || 0)}</b></div>
        <div class="list-item"><span class="grow"><div class="name">Non-tunai</div><div class="sub">QRIS / kartu</div></span><b class="amount">${formatRupiah(summary.nonCashSales || 0)}</b></div>
        <div class="list-item"><span class="grow"><div class="name">Kas seharusnya</div><div class="sub">Kas awal + tunai - refund</div></span><b class="amount">${formatRupiah(summary.expectedCash || 0)}</b></div>
      </div>
      <div class="field">
        <label>Uang di laci saat dihitung</label>
        <input class="input big" id="shift-closing" inputmode="numeric" value="${summary.expectedCash || 0}" />
      </div>
      <div class="field">
        <label>Catatan (opsional)</label>
        <input class="input" id="shift-note" placeholder="mis. selisih karena tips" />
      </div>
      <p class="error" id="shift-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Tutup Shift</button>',
  });

  m.root.querySelector('[data-ok]').addEventListener('click', async () => {
    const closing = Number(String(m.root.querySelector('#shift-closing').value).replace(/\D/g, '')) || 0;
    const note = m.root.querySelector('#shift-note').value;
    try {
      const result = await transport.closeShift(closing, note);
      m.close();
      await store.refresh();
      showShiftReport(result.summary, result.shift);
    } catch (err) {
      m.root.querySelector('#shift-error').textContent = err.message;
    }
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
}

export function showShiftReport(summary, shift) {
  const diff = summary.difference || 0;
  modal({
    title: 'Laporan tutup shift',
    body: `
      <div class="receipt">
        <h4>${esc(store.settings.storeName)}</h4>
        <div class="c">Tutup shift · ${new Date(shift?.closedAt || Date.now()).toLocaleString('id-ID')}</div>
        <div class="sep"></div>
        <table>
          <tr><td>Transaksi</td><td class="r">${summary.orders || 0}</td></tr>
          <tr><td>Omzet</td><td class="r">${formatRupiah(summary.revenue || 0)}</td></tr>
          <tr><td>Tunai</td><td class="r">${formatRupiah(summary.cashSales || 0)}</td></tr>
          <tr><td>Non-tunai</td><td class="r">${formatRupiah(summary.nonCashSales || 0)}</td></tr>
          <tr><td>Pajak</td><td class="r">${formatRupiah(summary.tax || 0)}</td></tr>
          <tr><td>Service</td><td class="r">${formatRupiah(summary.service || 0)}</td></tr>
          <tr><td>Diskon</td><td class="r">${formatRupiah(summary.discount || 0)}</td></tr>
          <tr><td>Kas seharusnya</td><td class="r">${formatRupiah(summary.expectedCash || 0)}</td></tr>
        </table>
        <div class="sep"></div>
        <table>
          <tr class="total"><td>Selisih kas</td><td class="r">${diff >= 0 ? '+' : '-'}${formatRupiah(Math.abs(diff))}</td></tr>
        </table>
      </div>
    `,
    footer: '<button class="btn ghost" data-print>Cetak</button><button class="btn primary" data-ok>Selesai</button>',
  }).root.querySelector('[data-print]')?.addEventListener('click', () => window.print());
}
