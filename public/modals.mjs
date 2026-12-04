// modals.mjs — dialog pembayaran (termasuk split bill & diskon), struk,
// catatan item, dan detail pesanan.

import { store } from './store.mjs';
import { transport } from './transport.mjs';
import { modal, toast, icon, esc, confirmDialog, formatDateTime } from './ui.mjs';
import { formatRupiah, RULES, normalizeText, parseCashAmount, detectPaymentMethod } from '../model.mjs';
import { requireStaff } from './auth.mjs';
import { voice } from './voice.mjs';

// Sesi suara yang aktif selama dialog pembayaran terbuka. Kasir mengarahkan
// ucapan ke sini lebih dulu, supaya "tunai" atau "lima puluh ribu" tidak
// dianggap pesanan baru.
let paymentVoice = null;

export function activePaymentVoice() {
  return paymentVoice;
}

// ---------------------------------------------------------------------------
// Diskon
// ---------------------------------------------------------------------------
export function openDiscountDialog(onDone = () => {}) {
  const current = store.draft.discount;
  const promos = store.data?.promos || RULES.promos;
  const m = modal({
    title: 'Diskon pesanan',
    size: 'narrow',
    body: `
      <div class="quick-cash">
        ${promos.map((p) => `<button data-promo="${p.id}">${esc(p.label)}</button>`).join('')}
      </div>
      <div class="form-row">
        <div class="field">
          <label>Jenis</label>
          <select class="input" id="disc-type">
            <option value="percent" ${current?.type === 'percent' ? 'selected' : ''}>Persen (%)</option>
            <option value="nominal" ${current?.type === 'nominal' ? 'selected' : ''}>Nominal (Rp)</option>
          </select>
        </div>
        <div class="field">
          <label>Nilai</label>
          <input class="input" id="disc-value" inputmode="numeric" value="${current ? current.value : ''}" placeholder="10" />
        </div>
      </div>
      <p class="hint">Diskon dihitung dari subtotal sebelum pajak dan service.</p>
    `,
    footer: `
      <button class="btn ghost" data-clear>Hapus diskon</button>
      <button class="btn primary" data-ok>Terapkan</button>`,
  });

  m.root.querySelectorAll('[data-promo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const promo = promos.find((p) => p.id === btn.dataset.promo);
      store.setDraft({ discount: { type: promo.type, value: promo.value, label: promo.label } });
      m.close();
      onDone();
    });
  });

  m.root.querySelector('[data-clear]').addEventListener('click', () => {
    store.setDraft({ discount: null });
    m.close();
    onDone();
  });

  m.root.querySelector('[data-ok]').addEventListener('click', () => {
    const type = m.root.querySelector('#disc-type').value;
    const value = Number(String(m.root.querySelector('#disc-value').value).replace(/[^\d]/g, '')) || 0;
    if (!value) {
      store.setDraft({ discount: null });
    } else {
      store.setDraft({ discount: { type, value, label: type === 'percent' ? `Diskon ${value}%` : 'Potongan' } });
    }
    m.close();
    onDone();
  });
}

// ---------------------------------------------------------------------------
// Catatan item
// ---------------------------------------------------------------------------
export function openNoteDialog(index) {
  const line = store.draft.items[index];
  if (!line) return;
  const presets = ['Pedes', 'Tidak pedes', 'Es sedikit', 'Kurang manis', 'Tanpa nasi', 'Dibungkus'];
  const m = modal({
    title: `Catatan · ${line.name}`,
    size: 'narrow',
    body: `
      <div class="quick-cash">
        ${presets.map((p) => `<button data-preset="${p}">${p}</button>`).join('')}
      </div>
      <div class="field">
        <label>Catatan untuk dapur</label>
        <input class="input" id="note-input" value="${esc(line.note || '')}" placeholder="mis. pedes, tanpa sambal" />
      </div>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan</button>',
  });

  const input = m.root.querySelector('#note-input');
  input.focus();
  m.root.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.preset;
      input.value = input.value ? `${input.value}, ${value}` : value;
    });
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', () => {
    store.setNote(index, input.value.trim());
    m.close();
  });
}

// ---------------------------------------------------------------------------
// Catatan pesanan (bukan per item)
// ---------------------------------------------------------------------------
export function openCartNote() {
  const m = modal({
    title: 'Catatan pesanan',
    size: 'narrow',
    body: `
      <div class="field">
        <label>Catatan untuk dapur / kasir</label>
        <textarea class="textarea" id="order-note" placeholder="mis. semua dibungkus, tanpa sambal">${esc(store.draft.note || '')}</textarea>
      </div>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Simpan</button>',
  });
  m.root.querySelector('[data-cancel]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-ok]').addEventListener('click', () => {
    store.setDraft({ note: m.root.querySelector('#order-note').value.trim().slice(0, 120) });
    m.close();
  });
}

// ---------------------------------------------------------------------------
// Pemilihan pelanggan
// ---------------------------------------------------------------------------
export function openCustomerDialog() {
  if (!requireStaff('Masuk untuk memilih atau menambah pelanggan.')) return;
  const customers = store.data?.customers || [];
  const m = modal({
    title: 'Pilih pelanggan',
    body: `
      <div class="field">
        <label>Nama baru</label>
        <div style="display:flex;gap:8px">
          <input class="input" id="cust-name" placeholder="Nama pelanggan" />
          <button class="btn outline" id="cust-save">Tambah</button>
        </div>
      </div>
      <div class="list" style="padding:0;max-height:300px;overflow:auto">
        <button class="list-item" data-pick="">
          <span class="thumb">👤</span>
          <span class="grow"><span class="name">Pelanggan umum</span><span class="sub">Tanpa member</span></span>
        </button>
        ${customers.map((c) => `
          <button class="list-item" data-pick="${c.id}">
            <span class="thumb">🙋</span>
            <span class="grow">
              <span class="name">${esc(c.name)}</span>
              <span class="sub">${c.points || 0} poin · ${c.visits || 0} kunjungan</span>
            </span>
            <span class="price-chip">${formatRupiah(c.totalSpent || 0)}</span>
          </button>`).join('')}
      </div>
      <p class="error" id="cust-error"></p>
    `,
  });

  m.root.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setDraft({ customerId: btn.dataset.pick || null });
      m.close();
    });
  });

  m.root.querySelector('#cust-save').addEventListener('click', async () => {
    const name = m.root.querySelector('#cust-name').value.trim();
    if (!name) return;
    try {
      const { customer } = await transport.saveCustomer({ name });
      await store.refresh();
      store.setDraft({ customerId: customer.id });
      m.close();
      toast(`Pelanggan ${customer.name} dipilih.`, 'success');
    } catch (err) {
      m.root.querySelector('#cust-error').textContent = err.message;
    }
  });
}

// ---------------------------------------------------------------------------
// Pembayaran
// ---------------------------------------------------------------------------
export async function openPayment() {
  if (!store.draft.items.length) {
    toast('Keranjang masih kosong.', 'error');
    return;
  }
  if (!requireStaff('Masuk sebagai staf untuk menerima pembayaran.')) return;

  if (!store.shift) {
    const lanjut = await confirmDialog('Shift belum dibuka. Buka shift dulu supaya kas tercatat?', { okLabel: 'Buka shift' });
    if (lanjut) {
      const { openShiftDialog } = await import('./auth.mjs');
      openShiftDialog();
    }
    return;
  }

  const totals = store.totals();
  let payments = [{ method: 'cash', amount: totals.total }];
  let split = false;
  let activeIndex = 0;

  const m = modal({
    title: 'Pembayaran',
    body: `
      <div class="pay-total"><span>TOTAL TAGIHAN</span><b>${formatRupiah(totals.total)}</b></div>

      <div class="list" style="padding:0;gap:6px" id="pay-breakdown">
        <div class="list-item"><span class="grow">Subtotal</span><b>${formatRupiah(totals.subtotal)}</b></div>
        ${totals.discountAmount ? `<div class="list-item"><span class="grow">Diskon</span><b style="color:var(--green)">-${formatRupiah(totals.discountAmount)}</b></div>` : ''}
        ${totals.service ? `<div class="list-item"><span class="grow">Service</span><b>${formatRupiah(totals.service)}</b></div>` : ''}
        ${totals.tax ? `<div class="list-item"><span class="grow">Pajak</span><b>${formatRupiah(totals.tax)}</b></div>` : ''}
        ${totals.rounding ? `<div class="list-item"><span class="grow">Pembulatan</span><b>${formatRupiah(totals.rounding)}</b></div>` : ''}
        <div class="list-item">
          <span class="grow">Diskon</span>
          <button class="btn sm ghost" id="pay-discount">${store.draft.discount ? esc(store.draft.discount.label || 'Diskon') : '+ Tambah'}</button>
        </div>
      </div>

      <div id="pay-simple">
        <div class="pay-methods" id="pay-methods">
          ${Object.entries(RULES.paymentMethods).map(([id, p]) => `
            <button data-method="${id}" class="${id === 'cash' ? 'active' : ''}">
              <span class="emoji">${p.icon}</span>${p.label}
            </button>`).join('')}
        </div>
        <div id="cash-block" style="margin-top:12px;display:flex;flex-direction:column;gap:10px">
          <div class="field">
            <label>Uang diterima</label>
            <input class="input big" id="pay-cash" inputmode="numeric" value="${totals.total}" />
          </div>
          <div class="quick-cash" id="pay-quick">
            <button data-cash="exact">Uang pas</button>
            <button data-cash="20000">20rb</button>
            <button data-cash="50000">50rb</button>
            <button data-cash="100000">100rb</button>
            <button data-cash="150000">150rb</button>
            <button data-cash="200000">200rb</button>
          </div>
        </div>
        ${store.info?.qrisImage ? `
          <div id="qris-block" class="hidden" style="margin-top:12px;text-align:center">
            <img src="/assets/qris.png" alt="QRIS merchant" style="width:100%;max-width:220px;border:1px solid var(--line);border-radius:14px" />
            <p class="muted" style="margin-top:6px">Pindai QRIS, lalu konfirmasi setelah dana masuk.</p>
          </div>` : ''}
      </div>

      <div id="pay-split" class="hidden" style="display:flex;flex-direction:column;gap:8px"></div>

      <div style="display:flex;align-items:center;gap:8px">
        <button class="btn sm ghost" id="pay-toggle-split">Bayar terpisah</button>
        <div class="spacer" style="flex:1"></div>
        <span class="muted" id="pay-remaining"></span>
      </div>
      <p class="error" id="pay-error"></p>
    `,
    footer: '<button class="btn ghost" data-cancel>Batal</button><button class="btn primary" data-ok>Proses Pembayaran</button>',
    onClose: null,
  });

  const root = m.root;
  const cashInput = () => root.querySelector('#pay-cash');
  const errorEl = root.querySelector('#pay-error');
  const remainingEl = root.querySelector('#pay-remaining');

  function currentTotal() {
    return store.totals().total;
  }

  function refresh() {
    const total = currentTotal();
    root.querySelector('.pay-total b').textContent = formatRupiah(total);
    if (!split) {
      const cash = Number(String(cashInput().value).replace(/\D/g, '')) || 0;
      const method = payments[activeIndex].method;
      const paid = method === 'cash' ? cash : total;
      payments[activeIndex].amount = method === 'cash' ? cash : total;
      const change = paid - total;
      remainingEl.textContent = method === 'cash'
        ? (change >= 0 ? `Kembalian ${formatRupiah(change)}` : `Kurang ${formatRupiah(Math.abs(change))}`)
        : '';
      remainingEl.style.color = change < 0 && method === 'cash' ? 'var(--red)' : 'var(--muted)';
      root.querySelector('#cash-block').style.display = method === 'cash' ? 'flex' : 'none';
      const qrisBlock = root.querySelector('#qris-block');
      if (qrisBlock) qrisBlock.style.display = method === 'qris' ? 'block' : 'none';
      root.querySelector('[data-ok]').disabled = method === 'cash' && paid < total;
    } else {
      const paid = payments.reduce((s, p) => s + p.amount, 0);
      const diff = total - paid;
      remainingEl.textContent = diff > 0 ? `Sisa ${formatRupiah(diff)}` : diff < 0 ? `Kembalian ${formatRupiah(-diff)}` : 'Lunas';
      remainingEl.style.color = diff > 0 ? 'var(--red)' : 'var(--green)';
      root.querySelector('[data-ok]').disabled = diff > 0;
    }
  }

  function renderSplit() {
    const container = root.querySelector('#pay-split');
    container.innerHTML = payments.map((p, i) => `
      <div class="split-line">
        <select class="input method" data-method-index="${i}">
          ${Object.entries(RULES.paymentMethods).map(([id, m2]) => `<option value="${id}" ${p.method === id ? 'selected' : ''}>${m2.label}</option>`).join('')}
        </select>
        <input class="input amount" data-amount-index="${i}" inputmode="numeric" value="${p.amount}" />
        <button class="icon-btn" data-remove-index="${i}" ${payments.length <= 1 ? 'disabled' : ''}>${icon('x', 15)}</button>
      </div>`).join('') + '<button class="btn sm ghost" id="pay-add-line">+ Tambah metode</button>';

    container.querySelectorAll('[data-method-index]').forEach((sel) => {
      sel.addEventListener('change', () => {
        payments[Number(sel.dataset.methodIndex)].method = sel.value;
        refresh();
        if (!silentSelect) ackMethod(sel.value);
      });
    });
    container.querySelectorAll('[data-amount-index]').forEach((input) => {
      input.addEventListener('input', () => {
        payments[Number(input.dataset.amountIndex)].amount = Number(input.value.replace(/\D/g, '')) || 0;
        refresh();
      });
    });
    container.querySelectorAll('[data-remove-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        payments.splice(Number(btn.dataset.removeIndex), 1);
        renderSplit();
        refresh();
      });
    });
    container.querySelector('#pay-add-line')?.addEventListener('click', () => {
      const paidNow = payments.reduce((s, p) => s + p.amount, 0);
      payments.push({ method: 'qris', amount: Math.max(0, currentTotal() - paidNow) });
      renderSplit();
      refresh();
    });
  }

  root.querySelectorAll('[data-method]').forEach((btn) => {
    if (!btn.dataset.method) return;
    btn.addEventListener('click', () => {
      activeIndex = 0;
      payments = [{ method: btn.dataset.method, amount: btn.dataset.method === 'cash' ? Number(String(cashInput().value).replace(/\D/g, '')) || currentTotal() : currentTotal() }];
      root.querySelectorAll('[data-method]').forEach((b) => b.classList.toggle('active', b === btn));
      refresh();
      if (!silentSelect) ackMethod(btn.dataset.method);
    });
  });

  cashInput().addEventListener('input', refresh);
  root.querySelector('#pay-quick').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cash]');
    if (!btn) return;
    cashInput().value = btn.dataset.cash === 'exact' ? currentTotal() : btn.dataset.cash;
    refresh();
  });

  root.querySelector('#pay-toggle-split').addEventListener('click', () => {
    split = !split;
    root.querySelector('#pay-simple').classList.toggle('hidden', split);
    const splitBox = root.querySelector('#pay-split');
    splitBox.classList.toggle('hidden', !split);
    splitBox.style.display = split ? 'flex' : 'none';
    root.querySelector('#pay-toggle-split').textContent = split ? 'Bayar tunggal' : 'Bayar terpisah';
    if (split) {
      const total = currentTotal();
      const first = Number(String(cashInput().value).replace(/\D/g, '')) || total;
      payments = [{ method: 'cash', amount: Math.min(first, total) }];
      if (total - payments[0].amount > 0) payments.push({ method: 'qris', amount: total - payments[0].amount });
      renderSplit();
    } else {
      payments = [{ method: 'cash', amount: currentTotal() }];
      cashInput().value = currentTotal();
    }
    refresh();
  });

  root.querySelector('#pay-discount').addEventListener('click', () => {
    m.close();
    openDiscountDialog(() => openPayment());
  });

  root.querySelector('[data-cancel]').addEventListener('click', () => m.close());

  async function submit() {
    errorEl.textContent = '';
    try {
      const list = payments
        .map((p) => ({ method: p.method, amount: Math.round(Number(p.amount) || 0) }))
        .filter((p) => p.amount > 0);
      const result = await store.pay(list);
      m.close();
      showReceipt(result.receipt);
    } catch (err) {
      errorEl.textContent = err.message;
    }
  }

  root.querySelector('[data-ok]').addEventListener('click', submit);

  // ------------------------------------------------------------------
  // Suara selama pembayaran: metode & nominal bisa diucapkan.
  // ------------------------------------------------------------------
  // Saat metode dipilih lewat ucapan, balasannya sudah satu paket dengan
  // nominal; jadi klik tombol yang dipicu program tidak perlu bersuara lagi.
  let silentSelect = false;

  function selectMethod(id) {
    if (split) {
      payments[0].method = id;
      renderSplit();
      refresh();
      return;
    }
    const btn = root.querySelector(`[data-method="${id}"]`);
    if (!btn) return;
    silentSelect = true;
    try { btn.click(); } finally { silentSelect = false; }
  }

  const say = (text, plan) => {
    voice.say(text, { plan }).catch(() => {});
  };

  // Jawaban singkat saat metode bayar dipilih dengan menekan tombol.
  const METHOD_ACK = {
    cash: { text: 'Baik, bayar pakai tunai, ya.', clip: 'tpl-tunai' },
    qris: { text: 'Baik, bayar pakai QRIS, ya Kak. Silakan pindai kodenya.', clip: 'tpl-qris' },
    debit: { text: 'Baik, bayar pakai kartu, ya.', clip: 'tpl-kartu' },
    edc: { text: 'Baik, bayar pakai EDC, ya.', clip: 'tpl-edc' },
  };

  function ackMethod(id) {
    const ack = METHOD_ACK[id];
    if (ack) say(ack.text, [{ clip: ack.clip }]);
  }

  const session = {
    handle(text) {
      if (!root.isConnected) return false;
      const t = normalizeText(text);
      if (!t) return false;

      if (/\b(batal|tutup|kembali|gajadi|gak jadi|enggak jadi)\b/.test(t)) {
        m.close();
        return true;
      }

      const method = detectPaymentMethod(text);
      // Nominal yang benar-benar diucapkan selalu menang. Kata "pas" hanya
      // dipakai bila tidak ada nominal sama sekali ("uang pas", "pas aja").
      let amount = parseCashAmount(text);
      if (!amount && /\b(uang\s*pas|uangnya\s*pas|pas|pasnya)\b/.test(t)) {
        amount = currentTotal();
      }

      // Metode/nominal diperiksa lebih dulu supaya "bayar tunai" tidak langsung
      // memproses pembayaran sebelum metode dipilih.
      if (!method && !amount) {
        if (/\b(proses|proseskan|bayar|lanjut|selesai|beres)\b/.test(t)) {
          submit();
          return true;
        }
        return false;
      }

      if (method) selectMethod(method);
      if (amount) {
        if (!method) selectMethod('cash');
        cashInput().value = String(amount);
        refresh();
      }

      const total = currentTotal();
      const plan = [];
      let spoken = '';

      if (method === 'qris') {
        plan.push({ clip: 'tpl-qris' });
        spoken = 'Baik, bayar pakai QRIS, ya Kak. Silakan pindai kodenya.';
      } else if (method === 'debit') {
        plan.push({ clip: 'tpl-kartu' });
        spoken = 'Baik, bayar pakai kartu, ya.';
      } else if (method === 'edc') {
        plan.push({ clip: 'tpl-edc' });
        spoken = 'Baik, bayar pakai EDC, ya.';
      } else if (method || amount) {
        plan.push({ clip: 'tpl-tunai' });
        spoken = 'Baik, bayar pakai tunai, ya.';
      }

      // Rincian uang hanya untuk tunai. "Uang pas" diucapkan hanya kalau
      // nominalnya benar-benar sama dengan total.
      if (amount && (method === 'cash' || !method)) {
        if (amount < total) {
          plan.push({ pause: 100 }, { clip: 'tpl-kurang' }, { num: total - amount }, { clip: 'tpl-rupiah' });
          spoken += ` Uangnya masih kurang ${formatRupiah(total - amount)}.`;
        } else if (amount > total) {
          plan.push(
            { pause: 100 }, { num: amount }, { clip: 'tpl-rupiah' },
            { pause: 120 }, { clip: 'tpl-kembali' }, { num: amount - total }, { clip: 'tpl-rupiah' },
          );
          spoken += ` ${formatRupiah(amount)}. Kembaliannya ${formatRupiah(amount - total)}.`;
        } else {
          plan.push({ pause: 100 }, { clip: 'tpl-uang-pas' });
          spoken += ' Uangnya pas, ya.';
        }
      }

      if (plan.length) say(spoken.trim(), plan);
      return true;
    },
  };

  paymentVoice = session;
  m.root.addEventListener('close', () => {
    if (paymentVoice === session) paymentVoice = null;
  });

  // Tetap mendengarkan selama pembayaran berlangsung.
  if (voice.supported) {
    try { voice.start(); } catch { /* mikrofon tidak tersedia */ }
  }

  refresh();
}

// ---------------------------------------------------------------------------
// Struk
// ---------------------------------------------------------------------------
export function showReceipt(receipt) {
  if (!receipt) return;
  const s = receipt.store || store.settings;
  const when = new Date(receipt.at || Date.now());
  const typeLabel = RULES.orderTypes[receipt.type]?.label || receipt.type;

  const rows = receipt.items.map((i) => `
    <tr><td colspan="2">${esc(i.name)}${i.note ? `<br><small>${esc(i.note)}</small>` : ''}</td></tr>
    <tr><td>&nbsp;&nbsp;${i.qty} × ${Number(i.price).toLocaleString('id-ID')}</td><td class="r">${(i.price * i.qty).toLocaleString('id-ID')}</td></tr>
  `).join('');

  const payments = (receipt.payments || []).map((p) => `
    <tr><td>${RULES.paymentMethods[p.method]?.label || p.method}</td><td class="r">${Number(p.amount).toLocaleString('id-ID')}</td></tr>
  `).join('');

  const m = modal({
    title: 'Struk pesanan',
    size: 'narrow',
    body: `
      <div class="receipt" id="receipt-print">
        <h4>${esc(s.storeName)}</h4>
        <div class="c">${esc(s.tagline || '')}</div>
        <div class="c">${esc(s.address || '')}</div>
        <div class="c">${esc(s.phone || '')}</div>
        <div class="sep"></div>
        <div class="c">Nomor Antrean</div>
        <div class="queue">${esc(receipt.code || '—')}</div>
        <div class="sep"></div>
        <div class="c">${when.toLocaleDateString('id-ID')} ${when.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</div>
        <div class="c">${esc(typeLabel)}${receipt.table ? ` · ${esc(receipt.table)}` : ''}</div>
        ${receipt.customer ? `<div class="c">Pelanggan: ${esc(receipt.customer)}</div>` : ''}
        <div class="sep"></div>
        <table>${rows}</table>
        <div class="sep"></div>
        <table>
          <tr><td>Subtotal</td><td class="r">${Number(receipt.subtotal).toLocaleString('id-ID')}</td></tr>
          ${receipt.discount ? `<tr><td>Diskon</td><td class="r">-${Number(receipt.discount).toLocaleString('id-ID')}</td></tr>` : ''}
          ${receipt.service ? `<tr><td>Service</td><td class="r">${Number(receipt.service).toLocaleString('id-ID')}</td></tr>` : ''}
          ${receipt.tax ? `<tr><td>Pajak</td><td class="r">${Number(receipt.tax).toLocaleString('id-ID')}</td></tr>` : ''}
          <tr class="total"><td>TOTAL</td><td class="r">${Number(receipt.total).toLocaleString('id-ID')}</td></tr>
        </table>
        <div class="sep"></div>
        <table>
          ${payments}
          ${receipt.change ? `<tr><td>Kembalian</td><td class="r">${Number(receipt.change).toLocaleString('id-ID')}</td></tr>` : ''}
        </table>
        <div class="sep"></div>
        <div class="c">${esc(s.receiptFooter || 'Terima kasih!')}</div>
      </div>
    `,
    footer: '<button class="btn ghost" data-close>Tutup</button><button class="btn primary" data-print>Cetak Struk</button>',
  });

  m.root.querySelector('[data-close]').addEventListener('click', () => m.close());
  m.root.querySelector('[data-print]').addEventListener('click', () => window.print());

  // Penutup transaksi lalu salam penutup, dalam satu rangkaian supaya tidak
  // saling memotong. Bila klipnya belum ada, suara HP membacakan teksnya.
  voice.say(
    'Transaksi selesai, terima kasih. Terima kasih sudah beli di Warung Titut. '
    + 'Hati-hati di jalan, dan jangan lupa beli lagi di sini.',
    { plan: [{ clip: 'tpl-lunas' }, { pause: 220 }, { clip: 'salam-penutup' }] },
  ).catch(() => {});
}

// ---------------------------------------------------------------------------
// Detail pesanan & void
// ---------------------------------------------------------------------------
export function openOrderDetail(order, { onEdit = null } = {}) {
  if (!order) return;
  const totals = order;
  const m = modal({
    title: `Pesanan #${order.code || order.id.slice(-4)}`,
    body: `
      <div class="list" style="padding:0">
        <div class="list-item"><span class="grow"><div class="name">${RULES.orderTypes[order.type]?.label || order.type}</div><div class="sub">${formatDateTime(order.createdAt)}</div></span>
          <span class="pill ${order.status === 'paid' ? 'green' : order.status === 'void' ? 'red' : 'blue'}">${RULES.orderStatus[order.status]?.label || order.status}</span></div>
        ${order.items.map((i) => `
          <div class="list-item">
            <span class="thumb">${i.emoji || '🍽️'}</span>
            <span class="grow"><span class="name">${esc(i.name)}</span><span class="sub">${i.qty} × ${formatRupiah(i.price)}${i.note ? ` · ${esc(i.note)}` : ''}</span></span>
            <b>${formatRupiah(i.price * i.qty)}</b>
          </div>`).join('')}
        <div class="list-item"><span class="grow"><b>Total</b></span><b>${formatRupiah(totals.total)}</b></div>
        ${order.payments?.length ? `<div class="list-item"><span class="grow">Dibayar</span><b>${formatRupiah(order.paidTotal)}</b></div>` : ''}
      </div>
    `,
    footer: `
      ${order.status === 'paid' ? '<button class="btn ghost" data-refund>Refund</button>' : ''}
      ${['open', 'in_process', 'ready'].includes(order.status) ? '<button class="btn danger" data-void>Batalkan</button>' : ''}
      ${['open', 'in_process', 'ready'].includes(order.status) ? '<button class="btn primary" data-edit>Ubah pesanan</button>' : ''}
    `,
  });

  m.root.querySelector('[data-edit]')?.addEventListener('click', () => {
    store.loadOrder(order);
    m.close();
    if (onEdit) onEdit(order);
  });

  m.root.querySelector('[data-void]')?.addEventListener('click', async () => {
    if (!requireStaff()) return;
    const ok = await confirmDialog('Batalkan pesanan ini? Stok yang dicadangkan akan dilepas.', { okLabel: 'Batalkan pesanan', danger: true });
    if (!ok) return;
    try {
      await transport.voidOrder(order.id, 'Dibatalkan kasir');
      m.close();
      await store.refresh();
      toast('Pesanan dibatalkan.');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  m.root.querySelector('[data-refund]')?.addEventListener('click', async () => {
    if (!requireStaff()) return;
    const ok = await confirmDialog('Refund seluruh pesanan? Stok akan dikembalikan.', { okLabel: 'Refund', danger: true });
    if (!ok) return;
    try {
      await transport.refundOrder(order.id, 'Refund kasir');
      m.close();
      await store.refresh();
      toast('Pesanan direfund.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}
