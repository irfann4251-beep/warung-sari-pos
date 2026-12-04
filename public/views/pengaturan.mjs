// views/pengaturan.mjs — profil warung, pajak, struk, staf, dan data.

import { store } from '../store.mjs';
import { transport } from '../transport.mjs';
import { icon, esc, toast, confirmDialog, formatDateTime, initials } from '../ui.mjs';
import { formatRupiah } from '../../model.mjs';
import { requireStaff } from '../auth.mjs';
import { phrases } from '../phrase.mjs';

export function render(root) {
  const s = store.settings;
  const shift = store.shift;
  const offline = Boolean(store.info?.offline);

  root.innerHTML = `
    <div class="settings-top">
      <div class="card">
        <div class="card-head"><h3>Profil warung</h3><div class="spacer"></div><span class="pill blue">Tampil di struk</span></div>
        <div class="card-pad">
          <div class="form-row">
            <div class="field"><label>Nama warung</label><input class="input" id="set-name" value="${esc(s.storeName)}" /></div>
            <div class="field"><label>Tagline</label><input class="input" id="set-tagline" value="${esc(s.tagline || '')}" placeholder="Masakan Padang" /></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Alamat</label><input class="input" id="set-address" value="${esc(s.address || '')}" /></div>
            <div class="field"><label>Nomor HP</label><input class="input" id="set-phone" value="${esc(s.phone || '')}" /></div>
          </div>
          <div class="field" style="margin-top:12px">
            <label>Catatan penutup struk</label>
            <textarea class="textarea" id="set-footer" rows="2">${esc(s.receiptFooter || '')}</textarea>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Akun staf</h3></div>
        <div class="list">
          <div class="list-item">
            <span class="thumb" style="background:var(--blue-soft);color:var(--blue);font-weight:800;font-size:12px">${esc(initials(store.staff?.user || 'K'))}</span>
            <span class="grow"><span class="name">${esc(store.staff?.user || 'Belum masuk')}</span><span class="sub">${store.staff ? 'Sesi staf aktif' : 'Mode lihat saja'}</span></span>
            <button class="btn sm ${store.staff ? 'ghost' : 'primary'}" id="staff-toggle">${store.staff ? 'Keluar' : 'Masuk'}</button>
          </div>
          <div class="list-item">
            <span class="thumb">🕘</span>
            <span class="grow"><span class="name">${shift ? 'Shift aktif' : 'Shift belum dibuka'}</span>
              <span class="sub">${shift ? `Sejak ${formatDateTime(shift.openedAt)}` : 'Buka shift sebelum transaksi'}</span></span>
            <button class="btn sm ${shift ? 'ghost' : 'outline'}" id="shift-toggle">${shift ? 'Tutup' : 'Buka'}</button>
          </div>
          <div class="list-item">
            <span class="thumb">${offline ? '📴' : '🌐'}</span>
            <span class="grow"><span class="name">${offline ? 'Mode luring' : 'Server lokal'}</span>
              <span class="sub">${offline ? 'Data disimpan di browser ini' : 'Data tersimpan di warung-data.json'}</span></span>
            <span class="pill ${offline ? 'amber' : 'green'}">v2.0</span>
          </div>
          <div class="list-item">
            <span class="thumb">🤖</span>
            <span class="grow"><span class="name">Mbak Sari AI</span><span class="sub">${store.info?.aiEnabled ? 'Gemini aktif' : 'Pemahaman lokal aktif'}</span></span>
            <span class="pill ${store.info?.aiEnabled ? 'green' : 'blue'}">${store.info?.aiEnabled ? 'AI' : 'Lokal'}</span>
          </div>
          <div class="list-item">
            <span class="thumb">🔊</span>
            <span class="grow"><span class="name">Suara Mbak Sari</span><span class="sub">${store.info?.voiceEnabled ? 'ElevenLabs aktif' : 'Suara browser'}</span></span>
            <span class="pill ${store.info?.voiceEnabled ? 'green' : 'blue'}">${store.info?.voiceEnabled ? 'TTS' : 'Web'}</span>
          </div>
          <div class="list-item">
            <span class="thumb">🎙️</span>
            <span class="grow">
              <span class="name">Suara rekaman</span>
              <span class="sub" id="clip-sub">Memeriksa klip…</span>
            </span>
            <button class="pill" id="clip-test" type="button">Coba</button>
            <a class="pill blue" id="clip-pill" href="/alat-potong" target="_blank" rel="noopener">Atur</a>
          </div>
        </div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="card">
        <div class="card-head"><h3>Pajak, biaya & stok</h3></div>
        <div class="card-pad">
          <div class="form-row">
            <div class="field"><label>Pajak / PB1 (%)</label><input class="input" id="set-tax" inputmode="decimal" value="${percent(s.taxRate)}" placeholder="0" /></div>
            <div class="field"><label>Service charge (%)</label><input class="input" id="set-service" inputmode="decimal" value="${percent(s.serviceRate)}" placeholder="0" /></div>
          </div>
          <div class="form-row" style="margin-top:12px">
            <div class="field">
              <label>Pembulatan total</label>
              <select class="input" id="set-round">
                ${[0, 100, 500, 1000].map((v) => `<option value="${v}" ${Number(s.roundTo) === v ? 'selected' : ''}>${v === 0 ? 'Tanpa pembulatan' : `Ke atas ${formatRupiah(v, false)}`}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>Ambang stok menipis</label><input class="input" id="set-low" inputmode="numeric" value="${s.lowStockThreshold || 5}" /></div>
          </div>
          <div class="field" style="margin-top:12px">
            <label>Poin per Rp1.000 belanja</label>
            <input class="input" id="set-points" inputmode="numeric" value="${s.pointsPerThousand ?? 1}" />
            <span class="hint">Contoh: 1 artinya belanja Rp50.000 dapat 50 poin.</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Struk & dapur</h3></div>
        <div class="list">
          <label class="list-item" style="cursor:pointer">
            <span class="thumb">🖨️</span>
            <span class="grow"><span class="name">Cetak salinan dapur</span><span class="sub">Tiket dapur ikut tercetak</span></span>
            <input type="checkbox" id="set-kitchen" ${s.kitchenCopy ? 'checked' : ''} style="width:18px;height:18px" />
          </label>
          <label class="list-item" style="cursor:pointer">
            <span class="thumb">🧾</span>
            <span class="grow"><span class="name">Cetak struk otomatis</span><span class="sub">Setelah pembayaran berhasil</span></span>
            <input type="checkbox" id="set-autoprint" ${s.autoPrint ? 'checked' : ''} style="width:18px;height:18px" />
          </label>
          <div class="list-item">
            <span class="thumb">📱</span>
            <span class="grow"><span class="name">Gambar QRIS</span><span class="sub">${store.info?.qrisImage ? 'public/assets/qris.png tersedia' : 'Belum ada file qris.png'}</span></span>
            <span class="pill ${store.info?.qrisImage ? 'green' : 'amber'}">${store.info?.qrisImage ? 'Siap' : 'Belum'}</span>
          </div>
          <div class="list-item">
            <span class="thumb">🎙️</span>
            <span class="grow"><span class="name">Pemesanan suara</span><span class="sub">Gunakan mikrofon di layar kasir</span></span>
            <span class="pill blue">Aktif</span>
          </div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Data & pemeliharaan</h3></div>
      <div class="list">
        <div class="list-item">
          <span class="thumb">💾</span>
          <span class="grow"><span class="name">Ekspor data</span><span class="sub">Unduh seluruh data warung sebagai JSON</span></span>
          <button class="btn sm outline" id="export-data">${icon('receipt', 14)} Unduh</button>
        </div>
        <div class="list-item">
          <span class="thumb">🔄</span>
          <span class="grow"><span class="name">Muat ulang data</span><span class="sub">Ambil data terbaru dari penyimpanan</span></span>
          <button class="btn sm ghost" id="refresh-data">${icon('refresh', 14)} Muat</button>
        </div>
        ${offline ? `
          <div class="list-item">
            <span class="thumb">🧹</span>
            <span class="grow"><span class="name">Reset data demo</span><span class="sub">Hapus semua data di browser ini</span></span>
            <button class="btn sm danger" id="reset-data">Reset</button>
          </div>` : ''}
        <div class="list-item">
          <span class="thumb">ℹ️</span>
          <span class="grow"><span class="name">Tentang aplikasi</span><span class="sub">Warung Mbak Sari POS v2 · Node.js tanpa dependensi</span></span>
          <span class="pill blue">POS</span>
        </div>
      </div>
      <div class="card-pad" style="border-top:1px solid var(--line-2);display:flex;justify-content:flex-end;gap:8px">
        <button class="btn ghost" id="reset-form">Kembalikan</button>
        <button class="btn primary" id="save-settings">${icon('check', 15)} Simpan pengaturan</button>
      </div>
    </div>
  `;

  root.querySelector('#staff-toggle').addEventListener('click', () => {
    import('../auth.mjs').then((m) => m.toggleStaff());
  });
  root.querySelector('#shift-toggle').addEventListener('click', () => {
    import('../auth.mjs').then((m) => (store.shift ? m.closeShiftDialog() : m.openShiftDialog()));
  });

  // Status klip diperiksa asinkron supaya kartu tidak berbohong saat aset belum ada.
  phrases.probe().then(async (ready) => {
    const sub = root.querySelector('#clip-sub');
    const pill = root.querySelector('#clip-pill');
    if (!sub || !pill) return;
    const total = ready ? await phrases.total() : 0;
    sub.textContent = ready
      ? `${total} klip siap dipakai`
      : 'Belum ada klip — memakai suara HP';
    pill.className = `pill ${ready ? 'green' : 'amber'}`;
    pill.textContent = ready ? 'Siap' : 'Atur';
  });

  // Contoh frasa untuk menilai kecepatan dan sambungan klip tanpa ke Kasir.
  const clipTest = root.querySelector('#clip-test');
  if (clipTest) {
    clipTest.addEventListener('click', () => {
      phrases.play([
        { clip: 'tpl-siap' },
        { pause: 220 },
        { menu: 'rendang', gap: 80 },
        { num: 2 },
        { pause: 240 },
        { clip: 'tpl-totalnya' },
        { total: 36000, tail: 'tpl-rupiah' },
        { pause: 200 },
        { clip: 'tpl-tambah' },
      ]);
    });
  }

  root.querySelector('#save-settings').addEventListener('click', async () => {
    if (!requireStaff('Masuk untuk mengubah pengaturan.')) return;
    const payload = {
      storeName: root.querySelector('#set-name').value.trim(),
      tagline: root.querySelector('#set-tagline').value.trim(),
      address: root.querySelector('#set-address').value.trim(),
      phone: root.querySelector('#set-phone').value.trim(),
      receiptFooter: root.querySelector('#set-footer').value.trim(),
      taxRate: (Number(root.querySelector('#set-tax').value) || 0) / 100,
      serviceRate: (Number(root.querySelector('#set-service').value) || 0) / 100,
      roundTo: Number(root.querySelector('#set-round').value) || 0,
      lowStockThreshold: Number(root.querySelector('#set-low').value) || 0,
      pointsPerThousand: Number(root.querySelector('#set-points').value) || 0,
      kitchenCopy: root.querySelector('#set-kitchen').checked,
      autoPrint: root.querySelector('#set-autoprint').checked,
    };
    try {
      await transport.saveSettings(payload);
      await store.refresh();
      toast('Pengaturan disimpan.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  root.querySelector('#refresh-data').addEventListener('click', async () => {
    await store.refresh();
    toast('Data dimuat ulang.');
  });

  root.querySelector('#reset-form').addEventListener('click', () => {
    store.emit();
  });

  root.querySelector('#export-data').addEventListener('click', async () => {
    if (transport.mode === 'server') {
      window.location.href = '/api/export';
      return;
    }
    const blob = new Blob([JSON.stringify(store.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warung-sari-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Data demo diunduh.', 'success');
  });

  root.querySelector('#reset-data')?.addEventListener('click', async () => {
    const ok = await confirmDialog('Hapus semua data demo di browser ini? Tindakan ini tidak bisa dibatalkan.', {
      okLabel: 'Hapus semua', danger: true,
    });
    if (!ok) return;
    await transport.resetLocal();
    location.reload();
  });
}

function percent(rate) {
  const value = (Number(rate) || 0) * 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}