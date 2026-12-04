// phrase.mjs — pustaka klip suara Mbak Sari.
//
// Pengenalan suara tetap memakai Web Speech API (lihat voice.mjs). Berkas ini
// hanya mengurus KELUARAN suara: menyambung klip pendek hasil rekaman
// ElevenLabs menjadi satu kalimat, tanpa memanggil API saat dipakai.
//
// Alurnya:
//   voice.say(teks, { plan })  →  phrases.play(plan)  →  sambung AudioBuffer
//
// Bila satu klip saja tidak tersedia, play() mengembalikan false dan voice.mjs
// kembali memakai suara bawaan HP. Jadi aplikasi tetap jalan walau klip belum
// lengkap.

import { CATALOG } from '../model.mjs';

// ---------------------------------------------------------------------------
// Daftar klip
// ---------------------------------------------------------------------------

// Urutan di sini adalah urutan rekaman. Alat potong (tools/potong.html)
// memakai urutan yang sama, jadi jangan mengubah urutan tanpa merekam ulang.
const STATIC_CLIPS = [
  { id: 'jadi', text: 'Jadi' },
  { id: 'ya-kak-total', text: 'ya Kak. Total' },
  { id: 'rupiah-tambah', text: 'rupiah. Mau tambah lagi?' },
  { id: 'bayar', text: 'Baik, silakan lanjut ke pembayaran.' },
  // Rekaman mengucapkan "Stoknya habis" sebagai satu tarikan napas, jadi
  // potongannya "Stok" lebih dulu, baru "nya habis, ...".
  { id: 'stok', text: 'Stok' },
  { id: 'habis', text: 'nya habis, Kak. Mau pilih menu lain?' },
  { id: 'tinggal', text: 'tinggal' },
  { id: 'porsi-sisa', text: 'porsi, Kak. Mau ambil sisanya?' },
  { id: 'menu-tidak-ada', text: 'Menu tidak tersedia.' },
  { id: 'tidak-paham', text: 'Maksudnya menu yang mana ya? Boleh sebut ulang?' },
];

// Kalimat template: satu tarikan napas per kalimat, direkam dalam satu take.
// Ini yang membuat ucapan tidak patah-patah, karena sambungan hanya terjadi
// di batas kalimat — tempat jeda memang wajar.
const TENS_CLIPS = [
  { id: 'tpl-puluh-2', unit: 'dua', text: 'dua puluh' },
  { id: 'tpl-puluh-3', unit: 'tiga', text: 'tiga puluh' },
  { id: 'tpl-puluh-4', unit: 'empat', text: 'empat puluh' },
  { id: 'tpl-puluh-5', unit: 'lima', text: 'lima puluh' },
  { id: 'tpl-puluh-6', unit: 'enam', text: 'enam puluh' },
  { id: 'tpl-puluh-7', unit: 'tujuh', text: 'tujuh puluh' },
  { id: 'tpl-puluh-8', unit: 'delapan', text: 'delapan puluh' },
  { id: 'tpl-puluh-9', unit: 'sembilan', text: 'sembilan puluh' },
];

const TEMPLATE_CLIPS = [
  { id: 'tpl-siap', text: 'Siap, Kak.' },
  { id: 'tpl-totalnya', text: 'Totalnya' },
  { id: 'tpl-rupiah', text: 'rupiah.' },
  { id: 'tpl-tambah', text: 'Mau tambah lagi?' },
  { id: 'tpl-habis', text: 'Stoknya habis, Kak. Mau pilih menu lain?' },
  { id: 'tpl-tinggal', text: 'Stoknya tinggal' },
  // Tanya-jawab menu.
  { id: 'tpl-menu', text: 'Menu yang tersedia hari ini' },
  { id: 'tpl-menu-tanya', text: 'Mau pesan yang mana, Kak?' },
  // Pembayaran. Teks di sini HARUS sama dengan isi rekaman, karena dipakai
  // untuk tulisan di layar sekaligus cadangan bila klip belum termuat.
  { id: 'tpl-tunai', text: 'Baik, bayar pakai tunai, ya.' },
  { id: 'tpl-qris', text: 'Baik, bayar pakai QRIS, ya Kak. Silakan pindai kodenya.' },
  { id: 'tpl-kartu', text: 'Baik, bayar pakai kartu, ya.' },
  { id: 'tpl-edc', text: 'Baik, bayar pakai EDC, ya.' },
  { id: 'tpl-uang-pas', text: 'Uangnya pas, ya.' },
  { id: 'tpl-kembali', text: 'Kembaliannya' },
  { id: 'tpl-kurang', text: 'Maaf, Kak. Uangnya masih kurang' },
  // Diputar saat struk muncul: penutup transaksi.
  { id: 'tpl-lunas', text: 'Transaksi selesai, terima kasih.' },
  ...TENS_CLIPS.map(({ id, text }) => ({ id, text })),
];

// Rekaman utuh di luar urutan rekaman awal (tidak dipotong alat potong):
// salam pembuka saat mic ditekan, dan salam penutup setelah struk.
const EXTRA_CLIPS = [
  { id: 'salam-datang', text: 'Salam selamat datang (satu take)' },
  { id: 'salam-penutup', text: 'Salam penutup setelah pembayaran (satu take)' },
];

const NUMBER_CLIPS = [
  'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan',
  'sepuluh', 'sebelas', 'belas', 'puluh', 'ratus', 'seratus', 'ribu', 'seribu', 'juta',
];

// Nama menu diambil dari katalog supaya menu baru otomatis masuk daftar rekaman.
const MENU_CLIPS = CATALOG.map((product) => ({ id: product.id, text: product.name }));

export const CLIP_ORDER = [
  ...STATIC_CLIPS.map((clip) => ({ ...clip, group: 'static' })),
  ...MENU_CLIPS.map((clip) => ({ ...clip, group: 'menu' })),
  ...NUMBER_CLIPS.map((id) => ({ id, text: id, group: 'num' })),
  ...TEMPLATE_CLIPS.map((clip) => ({ ...clip, group: 'tpl' })),
  ...EXTRA_CLIPS.map((clip) => ({ ...clip, group: 'extra' })),
];

export const CLIP_IDS = CLIP_ORDER.map((clip) => clip.id);

const STATIC_SET = new Set([...STATIC_CLIPS, ...TEMPLATE_CLIPS, ...EXTRA_CLIPS].map((clip) => clip.id));
const MENU_SET = new Set(MENU_CLIPS.map((clip) => clip.id));
const NUMBER_SET = new Set([...NUMBER_CLIPS, ...TENS_CLIPS.map((clip) => clip.id)]);
const TENS_BY_UNIT = new Map(TENS_CLIPS.map((clip) => [clip.unit, clip.id]));

// ---------------------------------------------------------------------------
// Angka → kata
// ---------------------------------------------------------------------------

const SATUAN = [
  'nol', 'satu', 'dua', 'tiga', 'empat', 'lima',
  'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas',
];

/**
 * Ubah angka jadi rangkaian kata yang bisa disambung dari klip.
 * 36000 → ['tiga','puluh','enam','ribu']
 * Mengembalikan null bila di luar jangkauan (biar pemanggil memakai TTS HP).
 */
export function numberToWords(value) {
  const n = Math.floor(Math.abs(Number(value)));
  if (!Number.isFinite(n)) return null;
  if (n > 999_999_999) return null;
  return words(n);
}

function words(n) {
  if (n < 12) return [SATUAN[n]];
  if (n < 20) return [...words(n - 10), 'belas'];
  if (n < 100) {
    const out = [...words(Math.floor(n / 10)), 'puluh'];
    if (n % 10) out.push(...words(n % 10));
    return out;
  }
  if (n < 200) {
    const out = ['seratus'];
    if (n % 100) out.push(...words(n % 100));
    return out;
  }
  if (n < 1000) {
    const out = [...words(Math.floor(n / 100)), 'ratus'];
    if (n % 100) out.push(...words(n % 100));
    return out;
  }
  if (n < 2000) {
    const out = ['seribu'];
    if (n % 1000) out.push(...words(n % 1000));
    return out;
  }
  if (n < 1_000_000) {
    const out = [...words(Math.floor(n / 1000)), 'ribu'];
    if (n % 1000) out.push(...words(n % 1000));
    return out;
  }
  const out = [...words(Math.floor(n / 1_000_000)), 'juta'];
  if (n % 1_000_000) out.push(...words(n % 1_000_000));
  return out;
}

// Gabungkan "dua + puluh" jadi satu klip "dua puluh" bila tersedia, supaya
// angka tidak dibacakan terputus-putus.
function packTens(list) {
  const out = [];
  for (const word of list) {
    if (word === 'puluh' && out.length) {
      const id = TENS_BY_UNIT.get(out[out.length - 1]);
      if (id) {
        out[out.length - 1] = id;
        continue;
      }
    }
    out.push(word);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rencana ucapan → daftar klip
// ---------------------------------------------------------------------------

// Jeda antar klip (milidetik). Hampir tanpa jeda: tiap klip sudah menyisakan
// sunyi tipis di tepinya, jadi kata tetap terpisah tanpa terasa dipotong.
const GAP = { static: 10, menu: 6, num: 12, word: 0, join: 0, pause: 90 };

// Kecepatan putar sedikit dinaikkan supaya ucapan tidak terasa menggantung
// (tiap klip direkam terpisah, sehingga nadanya selalu "mulai ulang").
const SPEED = 1.05;

/**
 * Ubah rencana ucapan jadi daftar { id, gap }.
 *
 * Bentuk rencana yang dikenal:
 *   { clip: 'jadi' }            klip kalimat tetap
 *   { menu: 'rendang' }         nama menu
 *   { num: 2 }                  angka (jumlah porsi)
 *   { total: 36000 }            angka + "rupiah. Mau tambah lagi?"
 *   { total: 36000, tail: 'tpl-rupiah' }  angka + "rupiah." (klip template)
 *   { pause: 200 }              jeda tanpa suara
 *
 * Mengembalikan null bila ada bagian yang tidak bisa diwakili klip.
 */
export function resolvePlan(plan) {
  if (!Array.isArray(plan) || !plan.length) return null;
  const out = [];
  for (const entry of plan) {
    if (!entry || typeof entry !== 'object') return null;

    if (entry.pause != null) {
      out.push({ id: null, gap: Math.max(0, Number(entry.pause) || GAP.pause) });
      continue;
    }

    if (entry.clip != null) {
      if (!STATIC_SET.has(entry.clip)) return null;
      out.push({ id: entry.clip, gap: entry.gap ?? GAP.static });
      continue;
    }

    if (entry.menu != null) {
      if (!MENU_SET.has(entry.menu)) return null;
      out.push({ id: entry.menu, gap: entry.gap ?? GAP.menu });
      continue;
    }

    if (entry.num != null) {
      const list = packTens(numberToWords(entry.num));
      if (!list || !list.every((id) => NUMBER_SET.has(id))) return null;
      list.forEach((id, index) => {
        const last = index === list.length - 1;
        out.push({ id, gap: last ? (entry.gap ?? GAP.num) : GAP.word });
      });
      continue;
    }

    if (entry.total != null) {
      const list = packTens(numberToWords(entry.total));
      if (!list || !list.every((id) => NUMBER_SET.has(id))) return null;
      list.forEach((id, index) => {
        const last = index === list.length - 1;
        out.push({ id, gap: last ? GAP.join : GAP.word });
      });
      // "tail" memilih penutup angka: klip template "rupiah." (utuh) atau
      // klip lama "rupiah. Mau tambah lagi?".
      const tail = entry.tail && STATIC_SET.has(entry.tail) ? entry.tail : 'rupiah-tambah';
      out.push({ id: tail, gap: 0 });
      continue;
    }

    return null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pemutaran (hanya di browser)
// ---------------------------------------------------------------------------

const BASE = '/assets/voice/';
// Naikkan bila berkas klip diganti, supaya browser tidak memakai klip lama.
const CLIP_VERSION = 10;
const clipUrl = (file) => `${BASE}${file}?v=${CLIP_VERSION}`;

let manifest = null;
let manifestLoading = null;
let audioCtx = null;
let buffers = new Map();
const missing = new Set();
let source = null;

function hasWindow() {
  return typeof window !== 'undefined' && typeof window.AudioContext === 'function';
}

function getCtx() {
  if (!hasWindow()) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/** Buka izin audio pada sentuhan pertama (Android memblokir sebelum itu). */
export function unlock() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

/** Hentikan ucapan yang sedang berjalan. */
export function stop() {
  if (source) {
    try { source.stop(); } catch { /* sudah berhenti */ }
    source = null;
  }
}

async function loadManifest() {
  if (manifest) return manifest;
  if (manifestLoading) return manifestLoading;
  manifestLoading = (async () => {
    try {
      const response = await fetch(clipUrl('manifest.json'), { cache: 'no-cache' });
      if (!response.ok) return null;
      const data = await response.json();
      if (!data || typeof data.clips !== 'object') return null;
      manifest = data;
      return manifest;
    } catch {
      return null;
    } finally {
      manifestLoading = null;
    }
  })();
  return manifestLoading;
}

async function ensureBuffers(ids) {
  const ctx = getCtx();
  if (!ctx) return false;
  const needed = ids.filter((id) => !buffers.has(id) && !missing.has(id));
  if (!needed.length) return ids.every((id) => buffers.has(id));

  await Promise.all(needed.map(async (id) => {
    const file = manifest?.clips?.[id];
    if (!file) { missing.add(id); return; }
    try {
      const response = await fetch(clipUrl(file));
      if (!response.ok) { missing.add(id); return; }
      const data = await response.arrayBuffer();
      buffers.set(id, await ctx.decodeAudioData(data));
    } catch {
      missing.add(id);
    }
  }));
  return ids.every((id) => buffers.has(id));
}

/**
 * Mainkan rencana ucapan. Mengembalikan true bila benar-benar bersuara,
 * false bila klip belum lengkap (pemanggil harus jatuh ke suara HP).
 */
export async function play(plan) {
  if (!hasWindow()) return false;
  const entries = resolvePlan(plan);
  if (!entries) return false;

  const ids = [...new Set(entries.filter((e) => e.id).map((e) => e.id))];
  if (!ids.length) return false;
  if (!(await loadManifest())) return false;
  if (!(await ensureBuffers(ids))) return false;

  const ctx = getCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try { await ctx.resume(); } catch { /* tetap dicoba */ }
  }

  const samplesFor = (ms) => Math.max(0, Math.round((ctx.sampleRate * ms) / 1000));
  let length = 0;
  for (const entry of entries) {
    if (entry.id) length += buffers.get(entry.id).length;
    length += samplesFor(entry.gap ?? 0);
  }
  if (!length) return false;

  const out = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = out.getChannelData(0);
  let offset = 0;
  for (const entry of entries) {
    if (entry.id) {
      const data = buffers.get(entry.id).getChannelData(0);
      channel.set(data, offset);
      offset += data.length;
    }
    offset += samplesFor(entry.gap ?? 0);
  }

  stop();
  const node = ctx.createBufferSource();
  node.buffer = out;
  try { node.playbackRate.value = SPEED; } catch { /* biarkan normal */ }
  node.connect(ctx.destination);
  source = node;

  return new Promise((resolve) => {
    const finish = () => {
      if (source === node) source = null;
      resolve(true);
    };
    node.onended = finish;
    try {
      node.start();
    } catch {
      finish();
      resolve(false);
    }
  });
}

/** Untuk pengujian dan halaman Pengaturan. */
export const phrases = {
  play,
  stop,
  unlock,
  resolvePlan,
  numberToWords,
  get ready() { return Boolean(manifest); },
  get loaded() { return buffers.size; },
  get missing() { return [...missing]; },
  async load() { return Boolean(await loadManifest()); },
  /** Jumlah klip yang benar-benar tercatat di manifest (berkasnya ada). */
  async total() {
    if (!(await loadManifest())) return 0;
    return Object.keys(manifest.clips || {}).length;
  },
  /**
   * Cek apakah berkas klip benar-benar ada di server (bukan cuma manifest).
   * Dipakai halaman Pengaturan untuk menampilkan status yang jujur.
   */
  async probe() {
    if (!(await loadManifest())) return false;
    const first = Object.values(manifest.clips || {})[0];
    if (!first) return false;
    try {
      const response = await fetch(clipUrl(first));
      return response.ok;
    } catch {
      return false;
    }
  },
  reset() {
    stop();
    buffers = new Map();
    missing.clear();
    manifest = null;
  },
};
