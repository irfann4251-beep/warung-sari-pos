// model.mjs — katalog awal, kategori, aturan transaksi, perhitungan total,
// penomoran, dan pemahaman ucapan lokal. Bebas API Node/DOM.

export const CATEGORIES = [
  { id: 'lauk',     name: 'Lauk',     emoji: '🍖' },
  { id: 'paket',    name: 'Paket',    emoji: '🍱' },
  { id: 'minum',    name: 'Minuman',  emoji: '🥤' },
  { id: 'tambahan', name: 'Tambahan', emoji: '🍘' },
];

export const CATALOG = [
  { id: 'rendang',        name: 'Rendang Daging',      aliases: ['rendang', 'randang'],                       price: 18000, cost: 11000, category: 'lauk',     emoji: '🥩', image: '/assets/menu/rendang.jpg', stock: 8 },
  { id: 'ayampop',        name: 'Ayam Pop',            aliases: ['ayam pop', 'ayam'],                         price: 16000, cost: 9500,  category: 'lauk',     emoji: '🍗', image: '/assets/menu/ayampop.jpg', stock: 10 },
  { id: 'dendeng',        name: 'Dendeng Balado',      aliases: ['dendeng', 'dendeng balado'],                price: 19000, cost: 12000, category: 'lauk',     emoji: '🥓', image: '/assets/menu/dendeng.jpg', stock: 5 },
  { id: 'telor',          name: 'Telor Dadar',         aliases: ['telor', 'telur', 'telor dadar', 'dadar'],   price: 8000,  cost: 4000,  category: 'lauk',     emoji: '🍳', image: '/assets/menu/telor.jpg', stock: 15 },
  { id: 'gulai',          name: 'Gulai Tunjang',       aliases: ['gulai', 'tunjang', 'gulai tunjang'],        price: 20000, cost: 13000, category: 'lauk',     emoji: '🍲', image: '/assets/menu/gulai.jpg', stock: 6 },
  { id: 'nasi',           name: 'Nasi Putih',          aliases: ['nasi putih', 'nasi'],                       price: 5000,  cost: 2000,  category: 'paket',    emoji: '🍚', image: '/assets/menu/nasi.jpg', stock: 40 },
  { id: 'paket-rendang',  name: 'Paket Nasi Rendang',  aliases: ['paket rendang', 'paket nasi rendang'],      price: 22000, cost: 13000, category: 'paket',    emoji: '🍱', image: '/assets/menu/paket-rendang.jpg', stock: 6 },
  { id: 'paket-ayam',     name: 'Paket Nasi Ayam Pop', aliases: ['paket ayam', 'paket nasi ayam'],            price: 20000, cost: 11500, category: 'paket',    emoji: '🍱', image: '/assets/menu/paket-ayam.jpg', stock: 8 },
  { id: 'esteh',          name: 'Es Teh Manis',        aliases: ['es teh', 'teh manis', 'teh'],               price: 5000,  cost: 1500,  category: 'minum',    emoji: '🧊', image: '/assets/menu/esteh.jpg', stock: 25 },
  { id: 'esjeruk',        name: 'Es Jeruk Peras',      aliases: ['es jeruk', 'jeruk'],                        price: 7000,  cost: 2500,  category: 'minum',    emoji: '🍊', image: '/assets/menu/esjeruk.jpg', stock: 12 },
  { id: 'kerupuk',        name: 'Kerupuk',             aliases: ['kerupuk', 'krupuk'],                        price: 2000,  cost: 800,   category: 'tambahan', emoji: '🍘', image: '/assets/menu/kerupuk.jpg', stock: 50 },
];

export const INITIAL_TABLES = [
  { id: 't1', name: 'Meja 1', seats: 4, zone: 'Depan' },
  { id: 't2', name: 'Meja 2', seats: 4, zone: 'Depan' },
  { id: 't3', name: 'Meja 3', seats: 2, zone: 'Depan' },
  { id: 't4', name: 'Meja 4', seats: 6, zone: 'Tengah' },
  { id: 't5', name: 'Meja 5', seats: 6, zone: 'Tengah' },
  { id: 't6', name: 'Meja 6', seats: 4, zone: 'Belakang' },
  { id: 't7', name: 'Meja 7', seats: 2, zone: 'Belakang' },
  { id: 't8', name: 'Meja 8', seats: 8, zone: 'Belakang' },
];

export const DEFAULT_SETTINGS = {
  storeName: 'Warung Mbak Sari',
  tagline: 'Masakan Padang',
  address: 'Jl. Merdeka No. 12',
  phone: '0812-3456-7890',
  taxRate: 0,        // PB1, contoh 0.10
  serviceRate: 0,    // service charge, contoh 0.05
  roundTo: 0,        // pembulatan total, contoh 100
  receiptFooter: 'Terima kasih, Kak! Simpan struk ini sebagai bukti.',
  kitchenCopy: true,
  autoPrint: false,
  lowStockThreshold: 5,
  pointsPerThousand: 1,
};

export const RULES = {
  reservationTtlMs: 15 * 60 * 1000,
  maxCashAmount: 5_000_000,
  currency: 'IDR',
  orderTypes: {
    'dine-in':  { label: 'Dine in',  short: 'DINE', icon: '🍽️' },
    'takeaway': { label: 'Take Away', short: 'TA',  icon: '🥡' },
    'delivery': { label: 'Delivery', short: 'DLV', icon: '🛵' },
  },
  orderStatus: {
    open:       { label: 'Open',        tone: 'muted' },
    in_process: { label: 'In Process',  tone: 'lime' },
    ready:      { label: 'Ready',       tone: 'blue' },
    paid:       { label: 'Paid',        tone: 'green' },
    void:       { label: 'Void',        tone: 'red' },
    refunded:   { label: 'Refunded',    tone: 'red' },
  },
  paymentMethods: {
    cash:  { label: 'Tunai',  icon: '💵' },
    qris:  { label: 'QRIS',   icon: '📱' },
    debit: { label: 'Kartu',  icon: '💳' },
    edc:   { label: 'EDC',    icon: '🏧' },
  },
  promos: [
    { id: 'promo-10', label: 'Diskon 10%', type: 'percent', value: 10 },
    { id: 'promo-20', label: 'Diskon 20%', type: 'percent', value: 20 },
    { id: 'promo-5k', label: 'Potongan 5.000', type: 'nominal', value: 5000 },
    { id: 'promo-staff', label: 'Karyawan 15%', type: 'percent', value: 15 },
  ],
};

export const INITIAL_STOCK = Object.fromEntries(CATALOG.map((p) => [p.id, p.stock]));

export function freshCatalog() {
  return CATALOG.map((p) => ({ ...p, aliases: [...p.aliases], active: true }));
}

export function formatRupiah(value, withSymbol = true) {
  const n = Number(value || 0);
  const sign = n < 0 ? '-' : '';
  return sign + (withSymbol ? 'Rp' : '') + Math.abs(n).toLocaleString('id-ID');
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('id-ID');
}

// ---------------------------------------------------------------------------
// Perhitungan total pesanan
// ---------------------------------------------------------------------------
export function computeTotals(items, { discount = null, settings = DEFAULT_SETTINGS } = {}) {
  const subtotal = (items || []).reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);

  let discountAmount = 0;
  if (discount && Number(discount.value) > 0) {
    discountAmount = discount.type === 'percent'
      ? Math.round(subtotal * (Number(discount.value) / 100))
      : Math.round(Number(discount.value));
    discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
  }

  const base = subtotal - discountAmount;
  const service = Math.round(base * (Number(settings.serviceRate) || 0));
  const tax = Math.round((base + service) * (Number(settings.taxRate) || 0));

  let total = base + service + tax;
  const roundTo = Number(settings.roundTo) || 0;
  if (roundTo > 1) total = Math.round(total / roundTo) * roundTo;

  return {
    subtotal,
    discountAmount,
    service,
    tax,
    total,
    rounding: total - (base + service + tax),
  };
}

// ---------------------------------------------------------------------------
// Penomoran: urut per hari, 3 digit, mulai 001.
// ---------------------------------------------------------------------------
export function localDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nextQueueNumber(counter, now = new Date()) {
  const today = localDateKey(now);
  const seq = counter && counter.date === today ? counter.seq + 1 : 1;
  return { queue: String(seq).padStart(3, '0'), counter: { date: today, seq } };
}

// ---------------------------------------------------------------------------
// Pemahaman ucapan lokal (tanpa AI)
// ---------------------------------------------------------------------------
const NUMBER_WORDS = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8,
  sembilan: 9, sepuluh: 10, sebelas: 11, selusin: 12,
};

const CASH_WORDS = {
  'sepuluh ribu': 10000, 'dua puluh ribu': 20000, 'lima puluh ribu': 50000,
  'seratus ribu': 100000, 'satu juta': 1000000,
};

const NOTE_PATTERNS = [
  { re: /(ga|gak|tidak|nggak|enggak)\s*(pedes|pedas)/, note: 'Tidak pedes' },
  { re: /(pedes|pedas|pedasnya)/, note: 'Pedes' },
  { re: /(less sugar|gula nya dikit|sedikit gula|kurang manis)/, note: 'Kurang manis' },
  { re: /(es nya dikit|sedikit es|tanpa es|esnya dikit)/, note: 'Es sedikit' },
  { re: /(tanpa nasi|engga pake nasi|gak pake nasi|tidak pake nasi|Tidak)/, note: 'Tanpa nasi' },
  { re: /(dibungkus|bungkus|take ?away|dibawa pulang)/, note: '' },
];

export function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractQuantity(text) {
  const t = normalizeText(text);
  if (t.includes('ribu') || t.includes('rb') || t.includes('juta')) return 1;
  const digit = t.match(/(\d+)\s*(porsi|piring|biji|buah|gelas|bungkus|pesan|x)?/);
  if (digit && digit[1]) {
    const n = parseInt(digit[1], 10);
    if (n > 0 && n < 100) return n;
  }
  for (const w of t.split(' ')) {
    if (NUMBER_WORDS[w]) return NUMBER_WORDS[w];
  }
  return 1;
}

export function extractNotes(text) {
  const t = normalizeText(text);
  const notes = [];
  for (const { re, note } of NOTE_PATTERNS) {
    if (re.test(t) && note && !notes.includes(note)) notes.push(note);
  }
  return notes.join(', ');
}

export function findMenu(text, catalog = CATALOG) {
  const t = normalizeText(text);
  const candidates = [];
  for (const item of catalog) {
    if (item.active === false) continue;
    for (const alias of item.aliases || []) {
      const a = normalizeText(alias);
      if (!a) continue;
      if (` ${t} `.includes(` ${a} `)) candidates.push({ item, length: a.length });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0].item;
}

export function parseCashAmount(text) {
  const t = normalizeText(text);
  const digits = t.replace(/[^\d]/g, '');
  if (/ribu|rb|juta/.test(t)) {
    let value = 0;
    const juta = t.match(/(\d+)\s*juta/);
    const ribu = t.match(/(\d+)\s*(ribu|rb)/);
    if (juta) value += parseInt(juta[1], 10) * 1_000_000;
    if (ribu) value += parseInt(ribu[1], 10) * 1_000;
    if (value) return value;
    // "dua puluh lima ribu", "seratus lima puluh ribu", dst.
    // Dihitung lebih dulu supaya tidak tertangkap CASH_WORDS yang lebih pendek
    // (mis. "lima puluh ribu" di dalam "seratus lima puluh ribu").
    const words = wordsToNumber(t);
    if (words) return words;
    for (const [phrase, amount] of Object.entries(CASH_WORDS)) {
      if (t.includes(phrase)) return amount;
    }
    const puluh = t.match(/(\d+)\s*puluh/);
    if (puluh) return parseInt(puluh[1], 10) * 10_000;
  }
  if (digits) {
    const n = parseInt(digits, 10);
    if (n > 0 && n <= 1000) return n * 1000;
    return n;
  }
  return 0;
}

export function detectOrderType(text) {
  const t = normalizeText(text);
  if (/\b(bungkus|dibungkus|take ?away|bawa pulang|dibawa)\b/.test(t)) return 'takeaway';
  if (/\b(delivery|diantar|antar|gofood|grabfood|ojek)\b/.test(t)) return 'delivery';
  if (/\b(makan di sini|makan sini|dine ?in|di tempat|makan di tempat)\b/.test(t)) return 'dine-in';
  return null;
}

export function detectPaymentMethod(text) {
  const t = normalizeText(text);
  if (/\b(qris|qr|scan|kiuris)\b/.test(t)) return 'qris';
  if (/\b(edc)\b/.test(t)) return 'edc';
  if (/\b(debit|kredit|kartu)\b/.test(t)) return 'debit';
  if (/\b(tunai|cash|uang)\b/.test(t)) return 'cash';
  return null;
}

// Ubah kata angka Indonesia jadi nominal: "dua puluh lima ribu" → 25000.
const NUMBER_WORD_VALUE = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
  enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
};

export function wordsToNumber(text) {
  const t = normalizeText(text);
  let total = 0;
  let current = 0;
  let pending = 0;
  let seen = false;

  for (const word of t.split(' ')) {
    if (word in NUMBER_WORD_VALUE) {
      pending = NUMBER_WORD_VALUE[word];
      seen = true;
    } else if (word === 'belas') {
      pending += 10;
      seen = true;
    } else if (word === 'puluh') {
      current += (pending || 1) * 10;
      pending = 0;
      seen = true;
    } else if (word === 'ratus') {
      current += (pending || 1) * 100;
      pending = 0;
      seen = true;
    } else if (word === 'seratus') {
      current += 100;
      seen = true;
    } else if (word === 'seribu') {
      total += 1000;
      seen = true;
    } else if (word === 'ribu') {
      current += pending;
      total += (current || 1) * 1000;
      current = 0;
      pending = 0;
      seen = true;
    } else if (word === 'juta') {
      current += pending;
      total += (current || 1) * 1_000_000;
      current = 0;
      pending = 0;
      seen = true;
    }
  }
  return seen ? total + current + pending : 0;
}

export function interpretUtterance(text, catalog = CATALOG) {
  const raw = String(text || '').trim();
  const t = normalizeText(raw);
  const result = { text: raw, items: [], notes: '', orderType: null, payment: null, cash: 0, done: false, decline: false, ask: null };
  if (!t) return result;

  result.orderType = detectOrderType(raw);
  result.payment = detectPaymentMethod(raw);

  if (/\b(sudah|sudah cukup|cukup itu aja|selesai|cukup|itu saja|segitu|lanjut|bayar|checkout|beres)\b/.test(t)) result.done = true;
  if (/\b(tidak|nggak|gak|enggak|jangan|nggak usah|gak usah)\b/.test(t) && !findMenu(raw, catalog)) result.decline = true;

  const cash = parseCashAmount(raw);
  if (cash && result.payment === 'cash') result.cash = cash;

  result.notes = extractNotes(raw);

  const segments = raw.split(/\bdan\b|\bplus\b|\bsama\b|,/i).map((s) => s.trim()).filter(Boolean);
  const seen = new Map();
  for (const seg of segments.length ? segments : [raw]) {
    const menu = findMenu(seg, catalog);
    if (!menu) continue;
    const qty = extractQuantity(seg);
    if (seen.has(menu.id)) {
      seen.get(menu.id).qty += qty;
      continue;
    }
    const entry = { id: menu.id, qty, note: extractNotes(seg) };
    seen.set(menu.id, entry);
    result.items.push(entry);
  }

  if (result.items.length && result.notes) {
    result.items[result.items.length - 1].note = result.notes;
  }

  // Pertanyaan tentang daftar menu (bukan pesanan). Hanya dipakai bila tidak
  // ada menu yang disebut, supaya "menu rendang dua" tetap jadi pesanan.
  if (!result.items.length) {
    const asksMenu = /\b(menu|menunya|daftar menu)\b/.test(t) && /\b(apa|apaan|saja|aja|ada|tersedia|lihat|tampilkan|sebutkan|rekomendasi)\b/.test(t);
    const asksAny = /\b(ada apa|apa aja|apa saja|jual apa|makanan apa|minuman apa|ada menu)\b/.test(t);
    if (asksMenu || asksAny) result.ask = 'menu';
  }

  return result;
}
