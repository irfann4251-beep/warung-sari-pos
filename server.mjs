// server.mjs — server Warung Mbak Sari POS.
// Hanya memakai modul bawaan Node.js 20+. Tidak perlu npm install.

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  CATALOG, RULES, DEFAULT_SETTINGS, formatRupiah,
  interpretUtterance, parseCashAmount, localDateKey,
} from './model.mjs';
import {
  emptyState, availableFor, findProduct, findOrder, createOrder, updateOrder,
  setOrderStatus, payOrder, voidOrder, refundOrder, kitchenOrders, markKitchenDone,
  tableState, upsertTable, deleteTable, upsertProduct, deleteProduct, upsertCategory,
  upsertCustomer, upsertSupplier, recordPurchase, recordOpname, stockCard, lowStock,
  currentShift, openShift, closeShift, shiftSummary, salesSummary, todaySummary,
} from './office-store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_FILE = path.resolve(__dirname, process.env.DATA_FILE || 'warung-data.json');

const STAFF_USER = process.env.STAFF_USER || 'admin';
const STAFF_PIN = process.env.STAFF_PIN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY || '';
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
// 'elevenlabs' (bawaan bila ada key) atau 'browser' (suara Indonesia bawaan HP).
// Suara library ElevenLabs yang beraksen asli Indonesia butuh paket berbayar;
// untuk akun gratis, 'browser' memberi aksen Indonesia asli tanpa biaya.
const TTS_PROVIDER = (process.env.TTS_PROVIDER || '').toLowerCase();
const elevenLabsActive = () => Boolean(ELEVENLABS_API_KEY) && TTS_PROVIDER !== 'browser';

// ---------------------------------------------------------------------------
// Penyimpanan
// ---------------------------------------------------------------------------
let state = emptyState();
let saveTimer = null;
let saveBusy = false;

function migrate(raw) {
  const next = { ...emptyState(), ...raw };
  next.settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
  next.version = 2;

  // Versi 1 menyimpan transaksi di `transactions` dan keranjang tahanan di `holds`.
  if (Array.isArray(raw.transactions) && !Array.isArray(raw.orders)) {
    next.orders = raw.transactions.map((tx, index) => ({
      id: `ord-mig-${index + 1}`,
      code: tx.queue,
      type: tx.orderType || 'dine-in',
      tableId: null,
      customerId: tx.customerId || null,
      customerName: '',
      items: (tx.items || []).map((i) => ({ ...i, emoji: '🍽️', category: 'lauk' })),
      discount: null,
      note: tx.note || '',
      status: 'paid',
      payments: [{ method: tx.payment || 'cash', amount: tx.cash || tx.total, at: tx.at }],
      paidTotal: tx.cash || tx.total,
      change: tx.change || 0,
      subtotal: tx.total,
      discountAmount: 0,
      service: 0,
      tax: 0,
      total: tx.total,
      createdAt: tx.at,
      updatedAt: tx.at,
      kitchenAt: tx.at,
      paidAt: tx.at,
      kitchenDone: tx.kitchen === 'ready',
    }));
  }
  if (!Array.isArray(next.orders)) next.orders = [];

  if (Array.isArray(raw.holds) && raw.holds.length) {
    for (const hold of raw.holds) {
      next.orders.push({
        id: hold.id,
        code: null,
        type: hold.orderType || 'dine-in',
        tableId: null,
        customerId: hold.customerId || null,
        customerName: '',
        items: (hold.items || []).map((i) => ({
          ...i,
          name: i.name || findProduct({ catalog: next.catalog }, i.id)?.name || i.id,
          price: i.price || findProduct({ catalog: next.catalog }, i.id)?.price || 0,
          emoji: '🍽️',
          category: 'lauk',
        })),
        discount: null,
        note: hold.note || '',
        status: 'open',
        payments: [],
        paidTotal: 0,
        change: 0,
        total: hold.total || 0,
        subtotal: hold.total || 0,
        createdAt: hold.createdAt,
        updatedAt: hold.createdAt,
      });
    }
  }
  delete next.holds;
  delete next.transactions;

  if (!Array.isArray(next.shifts)) next.shifts = [];
  if (!Array.isArray(next.tables) || !next.tables.length) {
    next.tables = emptyState().tables;
  }
  if (!Array.isArray(next.categories) || !next.categories.length) {
    next.categories = emptyState().categories;
  }
  return next;
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    state = migrate(parsed);

    for (const product of CATALOG) {
      const existing = state.catalog.find((p) => p.id === product.id);
      if (!existing) {
        state.catalog.push({ ...product, aliases: [...product.aliases] });
      } else if (!existing.image && product.image) {
        existing.image = product.image;
      }
      if (state.stock[product.id] === undefined) state.stock[product.id] = product.stock;
    }
    console.log(`[data] memuat ${state.orders.length} pesanan dari ${DATA_FILE}`);
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[data] gagal membaca ${DATA_FILE}: ${err.message}`);
    state = emptyState();
  }

  if (!state.staff.pin) {
    state.staff.pin = STAFF_PIN || String(crypto.randomInt(1000, 9999));
    state.staff.pinSource = STAFF_PIN ? 'env' : 'generated';
  }
  state.staff.user = STAFF_USER;
  if (STAFF_PIN) state.staff.pin = STAFF_PIN;

  if (!STAFF_PIN && state.staff.pinSource !== 'env') {
    console.log('==========================================================');
    console.log(`  Login staf  : ${STAFF_USER}`);
    console.log(`  PIN staf    : ${state.staff.pin}`);
    console.log('  (atur sendiri dengan variabel STAFF_PIN)');
    console.log('==========================================================');
  }
  scheduleSave(0);
}

function scheduleSave(delay = 120) {
  if (saveTimer) return;
  saveTimer = setTimeout(flushSave, delay);
}

async function flushSave() {
  saveTimer = null;
  if (saveBusy) {
    scheduleSave(250);
    return;
  }
  saveBusy = true;
  try {
    const tmp = `${DATA_FILE}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(state, null, 2));
    await fsp.rename(tmp, DATA_FILE);
  } catch (err) {
    console.error('[data] gagal menyimpan:', err.message);
  } finally {
    saveBusy = false;
  }
}

// ---------------------------------------------------------------------------
// Sesi staf
// ---------------------------------------------------------------------------
const sessions = new Map();
const SESSION_TTL = 12 * 60 * 60 * 1000;

function createSession(user) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { user, expires: Date.now() + SESSION_TTL });
  return token;
}

function readSession(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/(?:^|;\s*)ws_session=([^;]+)/);
  if (!match) return null;
  const session = sessions.get(match[1]);
  if (!session) return null;
  if (session.expires < Date.now()) {
    sessions.delete(match[1]);
    return null;
  }
  return { token: match[1], ...session };
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---------------------------------------------------------------------------
// HTTP util
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Body terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// Payload state
// ---------------------------------------------------------------------------
function orderPublic(order) {
  return {
    id: order.id,
    code: order.code,
    type: order.type,
    status: order.status,
    total: order.total,
    items: order.items.map((i) => ({ name: i.name, qty: i.qty, note: i.note, emoji: i.emoji })),
    createdAt: order.createdAt,
  };
}

function clientState(session) {
  const isStaff = Boolean(session);
  const shift = currentShift(state);
  const catalog = state.catalog
    .filter((p) => p.active !== false || isStaff)
    .map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      price: p.price,
      cost: isStaff ? p.cost : undefined,
      category: p.category,
      emoji: p.emoji,
      image: p.image || null,
      active: p.active !== false,
      stock: state.stock[p.id] ?? p.stock ?? 0,
      available: availableFor(state, p.id),
    }));

  const payload = {
    settings: state.settings,
    catalog,
    categories: state.categories,
    tables: tableState(state),
    rules: RULES,
    counter: state.counter,
    aiEnabled: Boolean(GEMINI_API_KEY),
    voiceEnabled: elevenLabsActive(),
    today: todaySummary(state),
    staff: isStaff ? { user: session.user } : null,
    shift: shift ? { ...shift, summary: shiftSummary(state, shift.id) } : null,
  };

  if (isStaff) {
    payload.orders = state.orders.filter((o) => o.status !== 'paid' || new Date(o.paidAt) > new Date(Date.now() - 2 * 86400000)).slice(0, 300);
    payload.kitchen = kitchenOrders(state);
    payload.customers = state.customers;
    payload.suppliers = state.suppliers;
    payload.purchases = state.purchases.slice(0, 50);
    payload.opnames = state.opnames.slice(0, 30);
    payload.shifts = state.shifts.slice(0, 20);
    payload.lowStock = lowStock(state);
    payload.promos = RULES.promos;
  } else {
    payload.orders = [];
    payload.kitchen = kitchenOrders(state).slice(0, 20).map(orderPublic);
  }

  return payload;
}

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------
async function geminiInterpret(text, cart) {
  if (!GEMINI_API_KEY) return null;

  const menuList = state.catalog
    .filter((p) => p.active !== false)
    .map((p) => `- ${p.id}: ${p.name} (${formatRupiah(p.price)}) tersedia ${availableFor(state, p.id)}`)
    .join('\n');

  const prompt = `Kamu kasir warung makan Padang bernama Mbak Sari. Pelanggan bicara bahasa Indonesia (bisa gaul, hasil dikte suara).
Ubah ucapan pelanggan menjadi JSON untuk mesin kasir. Balas HANYA JSON valid tanpa penjelasan.

Katalog (id: nama (harga) tersedia):
${menuList}

Keranjang saat ini: ${JSON.stringify(cart || [])}

Ucapan pelanggan: """${text}"""

Format:
{"reply":"balasan ramah maksimal 2 kalimat","items":[{"id":"rendang","qty":2,"note":"Pedes"}],"orderType":"dine-in|takeaway|delivery|null","done":false,"payment":"cash|qris|debit|null","cash":0}

Aturan: hanya pakai id katalog; note untuk permintaan khusus; done true bila pesanan selesai; cash hanya bila menyebut nominal.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return JSON.parse(raw.replace(/```json|```/g, '').trim());
  } catch (err) {
    console.warn('[gemini] gagal:', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function plainText(value, max = 300) {
  return String(value || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function reconcileAi(result, text) {
  const local = interpretUtterance(text, state.catalog);
  const items = [];
  for (const raw of result.items || []) {
    const product = findProduct(state, raw.id);
    if (!product || product.active === false) continue;
    const qty = Math.max(1, Math.min(99, Number(raw.qty) || 1));
    const available = availableFor(state, product.id);
    if (available < 1) {
      return { ok: false, reply: `${product.name}-nya habis, Kak. Mau pilih menu lain?`, ...local };
    }
    if (qty > available) {
      return { ok: false, reply: `Stok ${product.name} tinggal ${available} porsi, Kak. Mau ambil sisanya?`, ...local };
    }
    items.push({ id: product.id, qty, note: plainText(raw.note, 60) });
  }
  return {
    ok: true,
    reply: plainText(result.reply, 300),
    items,
    orderType: result.orderType || local.orderType,
    payment: result.payment || local.payment,
    cash: Number(result.cash) || local.cash,
    done: Boolean(result.done) || local.done,
    notes: local.notes,
    ask: local.ask || null,
    source: 'ai',
  };
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
async function handleApi(req, res, url) {
  const session = readSession(req);
  const method = req.method;
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // buang 'api'
  const route = parts.join('/');

  const requireStaff = () => {
    if (!session) {
      sendJson(res, 401, { error: 'Butuh login staf.' });
      return false;
    }
    return true;
  };

  const body = ['POST', 'PATCH', 'PUT'].includes(method) ? await readBody(req) : {};
  const staffName = session?.user || null;

  // ---- publik
  if (route === 'info' && method === 'GET') {
    return sendJson(res, 200, {
      app: state.settings.storeName,
      staffUser: state.staff.user,
      aiEnabled: Boolean(GEMINI_API_KEY),
      voiceEnabled: elevenLabsActive(),
      ttsProvider: elevenLabsActive() ? 'elevenlabs' : 'browser',
      qrisImage: fs.existsSync(path.join(PUBLIC_DIR, 'assets', 'qris.png')),
      pinSource: state.staff.pinSource || 'generated',
      version: 2,
    });
  }

  if (route === 'staff/login' && method === 'POST') {
    const user = String(body.user || '').trim();
    const pin = String(body.pin || '').trim();
    if (!safeEqual(user, state.staff.user) || !safeEqual(pin, state.staff.pin)) {
      await new Promise((r) => setTimeout(r, 400));
      return sendJson(res, 401, { error: 'Username atau PIN salah.' });
    }
    const token = createSession(user);
    res.setHeader('Set-Cookie', `ws_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL / 1000}`);
    return sendJson(res, 200, { ok: true, user });
  }

  if (route === 'staff/logout' && method === 'POST') {
    if (session) sessions.delete(session.token);
    res.setHeader('Set-Cookie', 'ws_session=; HttpOnly; Path=/; Max-Age=0');
    return sendJson(res, 200, { ok: true });
  }

  if (route === 'state' && method === 'GET') {
    return sendJson(res, 200, clientState(session));
  }

  if (route === 'ai/interpret' && method === 'POST') {
    const text = String(body.text || '').slice(0, 500);
    if (!text.trim()) return sendJson(res, 400, { error: 'Ucapan kosong.' });
    const ai = await geminiInterpret(text, body.cart);
    if (ai) return sendJson(res, 200, reconcileAi(ai, text));
    const local = interpretUtterance(text, state.catalog);
    const checks = local.items.map((item) => {
      const product = findProduct(state, item.id);
      return { ...item, name: product?.name || item.id, available: availableFor(state, item.id), price: product?.price || 0 };
    });
    return sendJson(res, 200, { ok: true, ...local, checks, source: 'local' });
  }

  if (route === 'cash/parse' && method === 'POST') {
    const amount = parseCashAmount(body.text || '');
    return sendJson(res, 200, { amount, valid: amount > 0 && amount <= RULES.maxCashAmount });
  }

  if (route === 'tts' && method === 'POST') {
    if (!elevenLabsActive()) return sendJson(res, 501, { error: 'ElevenLabs tidak aktif (TTS_PROVIDER=browser).' });
    const text = String(body.text || '').replace(/<[^>]*>/g, '').slice(0, 600);
    if (!text.trim()) return sendJson(res, 400, { error: 'Teks kosong.' });
    try {
      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.35 },
          }),
        },
      );
      if (!upstream.ok) {
        // Teruskan alasan dari ElevenLabs supaya mudah didiagnosis
        // (mis. kuota habis atau voice hanya untuk paket berbayar).
        let detail = '';
        try {
          const info = await upstream.json();
          detail = info?.detail?.message || info?.detail || '';
        } catch { /* balasan bukan JSON */ }
        console.warn(`[tts] ElevenLabs menolak (${upstream.status}): ${detail || 'tanpa keterangan'}`);
        return sendJson(res, 502, {
          error: detail ? `ElevenLabs: ${detail}` : 'ElevenLabs gagal membalas.',
        });
      }
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': buffer.length, 'Cache-Control': 'no-store' });
      return res.end(buffer);
    } catch (err) {
      return sendJson(res, 502, { error: err.message });
    }
  }

  // ---- pesanan
  if (route === 'orders' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = createOrder(state, {
        type: body.type,
        tableId: body.tableId,
        customerId: body.customerId,
        items: body.items,
        note: body.note,
        discount: body.discount,
        staff: staffName,
      });
      scheduleSave();
      return sendJson(res, 201, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'orders' && parts[1] && parts.length === 2 && method === 'PATCH') {
    if (!requireStaff()) return;
    try {
      const order = updateOrder(state, parts[1], body);
      scheduleSave();
      return sendJson(res, 200, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'orders' && parts[1] && parts[2] === 'status' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = setOrderStatus(state, parts[1], body.status);
      scheduleSave();
      return sendJson(res, 200, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'orders' && parts[1] && parts[2] === 'pay' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = payOrder(state, parts[1], {
        payments: body.payments,
        discount: body.discount,
        customerId: body.customerId,
        staff: staffName,
        note: body.note,
      });
      scheduleSave();
      return sendJson(res, 200, { ok: true, order, receipt: buildReceipt(order) });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'orders' && parts[1] && parts[2] === 'void' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = voidOrder(state, parts[1], body.reason);
      scheduleSave();
      return sendJson(res, 200, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'orders' && parts[1] && parts[2] === 'refund' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = refundOrder(state, parts[1], body.reason);
      scheduleSave();
      return sendJson(res, 200, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- dapur
  if (parts[0] === 'kitchen' && parts[1] && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const order = markKitchenDone(state, parts[1]);
      scheduleSave();
      return sendJson(res, 200, { ok: true, order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- meja
  if (route === 'tables' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const table = upsertTable(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, table });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'tables' && parts[1]) {
    if (!requireStaff()) return;
    try {
      if (method === 'PATCH') {
        const table = upsertTable(state, { ...body, id: parts[1] });
        scheduleSave();
        return sendJson(res, 200, { ok: true, table });
      }
      if (method === 'DELETE') {
        const removed = deleteTable(state, parts[1]);
        scheduleSave();
        return sendJson(res, 200, { ok: true, removed });
      }
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- produk & kategori
  if (route === 'products' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const product = upsertProduct(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, product });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'products' && parts[1]) {
    if (!requireStaff()) return;
    try {
      if (method === 'PATCH') {
        const product = upsertProduct(state, { ...body, id: parts[1] });
        scheduleSave();
        return sendJson(res, 200, { ok: true, product });
      }
      if (method === 'DELETE') {
        const product = deleteProduct(state, parts[1]);
        scheduleSave();
        return sendJson(res, 200, { ok: true, product });
      }
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (route === 'categories' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const category = upsertCategory(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, category });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- pelanggan & supplier
  if (route === 'customers' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const customer = upsertCustomer(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, customer });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (route === 'suppliers' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const supplier = upsertSupplier(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, supplier });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- stok
  if (route === 'purchases' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const purchase = recordPurchase(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, purchase });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (route === 'opnames' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const opname = recordOpname(state, body);
      scheduleSave();
      return sendJson(res, 201, { ok: true, opname });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (parts[0] === 'stock' && parts[1] && parts[2] === 'card' && method === 'GET') {
    if (!requireStaff()) return;
    const product = findProduct(state, parts[1]);
    if (!product) return sendJson(res, 404, { error: 'Produk tidak ditemukan.' });
    return sendJson(res, 200, {
      product,
      stock: state.stock[product.id],
      available: availableFor(state, product.id),
      moves: stockCard(state, product.id),
    });
  }

  // ---- shift
  if (route === 'shift/open' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const shift = openShift(state, { openingCash: body.openingCash, staff: staffName });
      scheduleSave();
      return sendJson(res, 201, { ok: true, shift });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (route === 'shift/close' && method === 'POST') {
    if (!requireStaff()) return;
    try {
      const result = closeShift(state, { closingCash: body.closingCash, note: body.note });
      scheduleSave();
      return sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // ---- laporan
  if (route === 'reports/sales' && method === 'GET') {
    if (!requireStaff()) return;
    return sendJson(res, 200, salesSummary(state, {
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
    }));
  }

  if (route === 'reports/shift' && method === 'GET') {
    if (!requireStaff()) return;
    const shift = currentShift(state);
    if (!shift) return sendJson(res, 404, { error: 'Tidak ada shift terbuka.' });
    return sendJson(res, 200, shiftSummary(state, shift.id));
  }

  // ---- pengaturan
  if (route === 'settings' && method === 'PATCH') {
    if (!requireStaff()) return;
    const allowed = ['storeName', 'tagline', 'address', 'phone', 'taxRate', 'serviceRate', 'roundTo', 'receiptFooter', 'kitchenCopy', 'autoPrint', 'lowStockThreshold', 'pointsPerThousand'];
    for (const key of allowed) {
      if (body[key] === undefined) continue;
      if (['taxRate', 'serviceRate'].includes(key)) state.settings[key] = Math.max(0, Math.min(1, Number(body[key]) || 0));
      else if (['roundTo', 'lowStockThreshold', 'pointsPerThousand'].includes(key)) state.settings[key] = Math.max(0, Number(body[key]) || 0);
      else if (['kitchenCopy', 'autoPrint'].includes(key)) state.settings[key] = Boolean(body[key]);
      else state.settings[key] = plainText(body[key], 200);
    }
    scheduleSave();
    return sendJson(res, 200, { ok: true, settings: state.settings });
  }

  if (route === 'export' && method === 'GET') {
    if (!requireStaff()) return;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="warung-data-${localDateKey()}.json"`,
    });
    return res.end(JSON.stringify(state, null, 2));
  }

  return sendJson(res, 404, { error: 'Endpoint tidak dikenal.' });
}

function buildReceipt(order) {
  return {
    store: state.settings,
    code: order.code,
    at: order.paidAt,
    type: order.type,
    table: state.tables.find((t) => t.id === order.tableId)?.name || '',
    customer: order.customerName,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discountAmount,
    service: order.service,
    tax: order.tax,
    total: order.total,
    payments: order.payments,
    paidTotal: order.paidTotal,
    change: order.change,
  };
}

// ---------------------------------------------------------------------------
// File statis
// ---------------------------------------------------------------------------
async function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  if (pathname === '/dapur' || pathname === '/dapur/') pathname = '/index.html';

  // Modul bersama dipakai browser (mode demo) maupun Node.
  const ROOT_MODULES = {
    '/model.mjs': path.join(__dirname, 'model.mjs'),
    '/office-store.mjs': path.join(__dirname, 'office-store.mjs'),
    // Alat potong klip suara (bukan bagian aplikasi, hanya untuk menyiapkan aset).
    '/alat-potong': path.join(__dirname, 'tools', 'potong.html'),
  };

  const filePath = ROOT_MODULES[pathname]
    || path.join(PUBLIC_DIR, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR) && !filePath.startsWith(__dirname)) {
    res.writeHead(403).end('Akses ditolak');
    return;
  }

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw new Error('bukan file');
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      // Kode aplikasi dan klip suara harus selalu revalidasi: kalau tidak,
      // browser bisa memutar modul/klip lama sampai 5 menit setelah diperbarui.
      'Cache-Control': ['.html', '.wav', '.mjs', '.js', '.css', '.json', '.webmanifest'].includes(ext)
        ? 'no-cache'
        : 'public, max-age=300',
      'Content-Length': stat.size,
    });
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Halaman tidak ditemukan');
  }
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' });
    return res.end();
  }

  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else await serveStatic(req, res, url);
  } catch (err) {
    console.error('[server]', err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message || 'Kesalahan server.' });
    else res.end();
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} sudah dipakai. Hentikan proses lain atau jalankan dengan PORT lain:`);
    console.error(`  PORT=8081 node server.mjs\n`);
    process.exit(1);
  }
  console.error('[server]', err);
  process.exit(1);
});

loadState();

server.listen(PORT, HOST, () => {
  const label = HOST === '0.0.0.0' ? 'semua antarmuka' : HOST;
  console.log('');
  console.log(`  ${state.settings.storeName} POS berjalan di http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`);
  console.log(`  Mendengarkan di : ${label}:${PORT}`);
  console.log(`  Data operasional: ${DATA_FILE}`);
  console.log(`  AI Gemini       : ${GEMINI_API_KEY ? 'aktif' : 'nonaktif (pemahaman lokal)'}`);
  console.log(`  Suara ElevenLabs: ${ELEVENLABS_API_KEY ? 'aktif' : 'nonaktif (suara browser)'}`);
  if (HOST === '0.0.0.0') {
    for (const addr of Object.values(os.networkInterfaces()).flat()) {
      if (addr && addr.family === 'IPv4' && !addr.internal) {
        console.log(`  Layar dapur     : http://${addr.address}:${PORT}/#/dapur`);
      }
    }
  }
  console.log('');
});

function shutdown(signal) {
  console.log(`\n[server] ${signal} — menyimpan data lalu berhenti.`);
  if (saveTimer) clearTimeout(saveTimer);
  flushSave().finally(() => process.exit(0));
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
