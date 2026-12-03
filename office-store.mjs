// office-store.mjs — inti data operasional warung: pesanan, meja, shift,
// produk, pelanggan, supplier, restok, opname, kartu stok, dan laporan.
// Dipakai server Node maupun browser (mode luring), jadi bebas API Node/DOM.

import {
  CATALOG, CATEGORIES, DEFAULT_SETTINGS, INITIAL_STOCK, INITIAL_TABLES, RULES,
  computeTotals, freshCatalog, localDateKey, nextQueueNumber,
} from './model.mjs';

const DAY = 24 * 60 * 60 * 1000;

export function emptyState() {
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS },
    catalog: freshCatalog(),
    categories: CATEGORIES.map((c) => ({ ...c })),
    stock: { ...INITIAL_STOCK },
    tables: INITIAL_TABLES.map((t) => ({ ...t })),
    orders: [],
    customers: [],
    suppliers: [
      { id: 'sup-1', name: 'Pasar Pagi', phone: '', note: 'Sayur, telor, kerupuk' },
      { id: 'sup-2', name: 'Warung Daging Pak Budi', phone: '', note: 'Daging sapi & ayam' },
    ],
    purchases: [],
    opnames: [],
    stockMoves: [],
    shifts: [],
    counter: { date: '', seq: 0 },
    staff: { user: 'admin', pin: null },
    seq: { order: 0, customer: 1, purchase: 1, opname: 1, move: 1, shift: 1, product: 100, table: 100 },
  };
}

// ---------------------------------------------------------------------------
// Util data
// ---------------------------------------------------------------------------
export function cleanNote(value, max = 80) {
  return String(value || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function idFor(state, key, prefix) {
  state.seq[key] = (state.seq[key] || 0) + 1;
  return `${prefix}-${String(state.seq[key]).padStart(4, '0')}`;
}

export function stockOf(state, productId) {
  return state.stock[productId] ?? 0;
}

export function findProduct(state, productId) {
  return state.catalog.find((p) => p.id === productId) || null;
}

export function findOrder(state, orderId) {
  return state.orders.find((o) => o.id === orderId || o.code === orderId) || null;
}

const RESERVING = new Set(['open', 'in_process', 'ready']);

export function isReserving(order) {
  return RESERVING.has(order.status);
}

// Stok efektif = stok fisik - yang dicadangkan pesanan berjalan.
export function reservedFor(state, productId, excludeOrderId = null) {
  return state.orders
    .filter((o) => isReserving(o) && o.id !== excludeOrderId)
    .reduce((sum, o) => {
      const line = o.items.find((i) => i.id === productId);
      return sum + (line ? line.qty : 0);
    }, 0);
}

export function availableFor(state, productId, excludeOrderId = null) {
  return stockOf(state, productId) - reservedFor(state, productId, excludeOrderId);
}

export function recordMove(state, move) {
  const entry = { id: idFor(state, 'move', 'mv'), at: new Date().toISOString(), ...move };
  state.stockMoves.unshift(entry);
  if (state.stockMoves.length > 3000) state.stockMoves.length = 3000;
  return entry;
}

// Harga & nama selalu diambil dari katalog, bukan dari klien.
export function priceItems(state, items) {
  const clean = [];
  for (const raw of items || []) {
    const product = findProduct(state, String(raw.id || ''));
    if (!product || product.active === false) continue;
    const qty = Math.floor(Number(raw.qty) || 0);
    if (qty <= 0) continue;
    clean.push({
      id: product.id,
      name: product.name,
      price: product.price,
      emoji: product.emoji,
      image: product.image || null,
      category: product.category,
      qty: Math.min(99, qty),
      note: cleanNote(raw.note, 80),
    });
  }
  // Gabungkan baris dengan produk & catatan sama.
  const merged = [];
  for (const line of clean) {
    const found = merged.find((m) => m.id === line.id && m.note === line.note);
    if (found) found.qty = Math.min(99, found.qty + line.qty);
    else merged.push(line);
  }
  return merged;
}

export function recalcOrder(state, order) {
  const totals = computeTotals(order.items, { discount: order.discount, settings: state.settings });
  order.subtotal = totals.subtotal;
  order.discountAmount = totals.discountAmount;
  order.service = totals.service;
  order.tax = totals.tax;
  order.total = totals.total;
  order.rounding = totals.rounding;
  order.updatedAt = new Date().toISOString();
  return order;
}

// ---------------------------------------------------------------------------
// Pesanan (open bill)
// ---------------------------------------------------------------------------
export function createOrder(state, { type = 'dine-in', tableId = null, customerId = null, items = [], note = '', staff = null, discount = null }) {
  const priced = priceItems(state, items);
  if (!priced.length) throw new Error('Pesanan belum berisi menu.');

  const order = {
    id: idFor(state, 'order', 'ord'),
    code: null,
    type: RULES.orderTypes[type] ? type : 'dine-in',
    tableId: tableId || null,
    customerId: customerId || null,
    customerName: state.customers.find((c) => c.id === customerId)?.name || '',
    items: priced,
    discount: discount || null,
    note: cleanNote(note, 120),
    status: 'open',
    staff,
    shiftId: null,
    payments: [],
    paidTotal: 0,
    change: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    kitchenAt: null,
    paidAt: null,
  };

  assertStock(state, priced, order.id);
  recalcOrder(state, order);
  state.orders.unshift(order);
  return order;
}

export function updateOrder(state, orderId, patch = {}) {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  if (!isReserving(order)) throw new Error('Pesanan sudah dibayar atau dibatalkan.');

  if (patch.items) {
    const priced = priceItems(state, patch.items);
    if (!priced.length) throw new Error('Pesanan harus punya minimal satu menu.');
    assertStock(state, priced, order.id);
    order.items = priced;
  }
  if (patch.type && RULES.orderTypes[patch.type]) order.type = patch.type;
  if (patch.tableId !== undefined) order.tableId = patch.tableId || null;
  if (patch.customerId !== undefined) {
    order.customerId = patch.customerId || null;
    order.customerName = state.customers.find((c) => c.id === patch.customerId)?.name || '';
  }
  if (patch.note !== undefined) order.note = cleanNote(patch.note, 120);
  if (patch.discount !== undefined) order.discount = patch.discount;

  recalcOrder(state, order);
  return order;
}

function assertStock(state, items, excludeOrderId) {
  for (const line of items) {
    const available = availableFor(state, line.id, excludeOrderId);
    const product = findProduct(state, line.id);
    if (available < line.qty) {
      throw new Error(`Stok ${product.name} tinggal ${Math.max(0, available)}.`);
    }
  }
}

export function setOrderStatus(state, orderId, status) {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  if (!['open', 'in_process', 'ready'].includes(status)) throw new Error('Status tidak dikenal.');
  if (order.status === 'paid' || order.status === 'void' || order.status === 'refunded') {
    throw new Error('Pesanan sudah ditutup.');
  }
  order.status = status;
  order.updatedAt = new Date().toISOString();
  if (status === 'in_process' && !order.kitchenAt) order.kitchenAt = new Date().toISOString();
  return order;
}

export function payOrder(state, orderId, { payments = [], discount, customerId, staff = null, note = '' } = {}) {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  if (order.status === 'paid') throw new Error('Pesanan sudah dibayar.');
  if (order.status === 'void') throw new Error('Pesanan sudah dibatalkan.');

  if (discount !== undefined) order.discount = discount;
  if (customerId !== undefined) {
    order.customerId = customerId || null;
    order.customerName = state.customers.find((c) => c.id === customerId)?.name || '';
  }
  recalcOrder(state, order);

  // Cek stok fisik sebelum mengurangi.
  for (const line of order.items) {
    const stock = stockOf(state, line.id);
    if (stock < line.qty) {
      throw new Error(`Stok ${line.name} tinggal ${stock}.`);
    }
  }

  const list = (payments || [])
    .map((p) => ({ method: RULES.paymentMethods[p.method] ? p.method : 'cash', amount: Math.max(0, Math.round(Number(p.amount) || 0)) }))
    .filter((p) => p.amount > 0);

  if (!list.length) throw new Error('Belum ada pembayaran.');
  const paid = list.reduce((s, p) => s + p.amount, 0);
  if (paid < order.total) {
    throw new Error(`Pembayaran kurang ${(order.total - paid).toLocaleString('id-ID')}.`);
  }

  const shift = currentShift(state);
  const { queue, counter } = nextQueueNumber(state.counter);
  state.counter = counter;

  order.code = queue;
  order.status = 'paid';
  order.paidAt = new Date().toISOString();
  order.updatedAt = order.paidAt;
  order.kitchenAt = order.kitchenAt || order.paidAt;
  order.staff = staff || order.staff;
  order.payments = list.map((p) => ({ ...p, at: order.paidAt }));
  order.paidTotal = paid;
  order.change = paid - order.total;
  order.shiftId = shift ? shift.id : null;
  order.note = order.note || cleanNote(note, 120);

  for (const line of order.items) {
    state.stock[line.id] = stockOf(state, line.id) - line.qty;
    recordMove(state, {
      productId: line.id,
      qty: -line.qty,
      reason: 'sale',
      ref: order.code,
      stockAfter: state.stock[line.id],
    });
  }

  if (order.customerId) {
    const customer = state.customers.find((c) => c.id === order.customerId);
    if (customer) {
      customer.visits = (customer.visits || 0) + 1;
      customer.totalSpent = (customer.totalSpent || 0) + order.total;
      const points = Math.floor(order.total / 1000) * (Number(state.settings.pointsPerThousand) || 0);
      customer.points = (customer.points || 0) + points;
      customer.lastVisit = order.paidAt;
    }
  }

  return order;
}

export function voidOrder(state, orderId, reason = '') {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  if (order.status === 'paid') throw new Error('Pesanan sudah dibayar. Gunakan refund.');
  if (order.status === 'void') return order;
  order.status = 'void';
  order.voidReason = cleanNote(reason, 120);
  order.updatedAt = new Date().toISOString();
  return order;
}

export function refundOrder(state, orderId, reason = '') {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  if (order.status !== 'paid') throw new Error('Hanya pesanan yang sudah dibayar bisa direfund.');
  order.status = 'refunded';
  order.refundReason = cleanNote(reason, 120);
  order.refundedAt = new Date().toISOString();
  for (const line of order.items) {
    state.stock[line.id] = stockOf(state, line.id) + line.qty;
    recordMove(state, {
      productId: line.id,
      qty: line.qty,
      reason: 'refund',
      ref: order.code,
      stockAfter: state.stock[line.id],
    });
  }
  return order;
}

export function openOrders(state) {
  return state.orders.filter((o) => isReserving(o));
}

export function kitchenOrders(state) {
  return state.orders
    .filter((o) => o.status === 'in_process' || o.status === 'ready' || (o.status === 'paid' && !o.kitchenDone))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export function markKitchenDone(state, orderId) {
  const order = findOrder(state, orderId);
  if (!order) throw new Error('Pesanan tidak ditemukan.');
  order.kitchenDone = true;
  order.kitchenDoneAt = new Date().toISOString();
  if (order.status === 'in_process' || order.status === 'open') order.status = 'ready';
  return order;
}

// ---------------------------------------------------------------------------
// Meja
// ---------------------------------------------------------------------------
export function tableState(state) {
  return state.tables.map((table) => {
    const order = state.orders.find((o) => o.tableId === table.id && isReserving(o));
    return { ...table, occupied: Boolean(order), orderId: order?.id || null, orderTotal: order?.total || 0 };
  });
}

export function upsertTable(state, { id = null, name, seats = 4, zone = '' }) {
  const clean = cleanNote(name, 30);
  if (!clean) throw new Error('Nama meja wajib diisi.');
  if (id) {
    const found = state.tables.find((t) => t.id === id);
    if (!found) throw new Error('Meja tidak ditemukan.');
    Object.assign(found, { name: clean, seats: Math.max(1, Number(seats) || 1), zone: cleanNote(zone, 30) });
    return found;
  }
  const table = {
    id: `t${++state.seq.table}`,
    name: clean,
    seats: Math.max(1, Number(seats) || 1),
    zone: cleanNote(zone, 30),
  };
  state.tables.push(table);
  return table;
}

export function deleteTable(state, id) {
  const busy = state.orders.some((o) => o.tableId === id && isReserving(o));
  if (busy) throw new Error('Meja masih dipakai pesanan berjalan.');
  const before = state.tables.length;
  state.tables = state.tables.filter((t) => t.id !== id);
  return state.tables.length < before;
}

// ---------------------------------------------------------------------------
// Produk & kategori
// ---------------------------------------------------------------------------
export function upsertProduct(state, payload) {
  const { id = null } = payload;
  const name = cleanNote(payload.name, 60);
  if (!name) throw new Error('Nama menu wajib diisi.');
  const price = Math.max(0, Math.round(Number(payload.price) || 0));
  if (!price) throw new Error('Harga menu wajib diisi.');

  if (id) {
    const found = findProduct(state, id);
    if (!found) throw new Error('Menu tidak ditemukan.');
    Object.assign(found, {
      name,
      price,
      cost: Math.max(0, Math.round(Number(payload.cost) || found.cost || 0)),
      category: payload.category || found.category,
      emoji: cleanNote(payload.emoji, 8) || found.emoji,
      aliases: Array.isArray(payload.aliases) && payload.aliases.length
        ? payload.aliases.map((a) => cleanNote(a, 30)).filter(Boolean)
        : found.aliases,
      active: payload.active !== undefined ? Boolean(payload.active) : found.active,
    });
    return found;
  }

  const product = {
    id: `p${++state.seq.product}`,
    name,
    aliases: [name.toLowerCase()],
    price,
    cost: Math.max(0, Math.round(Number(payload.cost) || 0)),
    category: payload.category || 'lauk',
    emoji: cleanNote(payload.emoji, 8) || '🍽️',
    stock: 0,
    active: true,
  };
  state.catalog.push(product);
  state.stock[product.id] = 0;
  return product;
}

export function deleteProduct(state, id) {
  const product = findProduct(state, id);
  if (!product) throw new Error('Menu tidak ditemukan.');
  const used = state.orders.some((o) => isReserving(o) && o.items.some((i) => i.id === id));
  if (used) throw new Error('Menu sedang dipakai pesanan berjalan. Nonaktifkan saja.');
  product.active = false;
  return product;
}

export function upsertCategory(state, { id = null, name, emoji = '🍽️' }) {
  const clean = cleanNote(name, 30);
  if (!clean) throw new Error('Nama kategori wajib diisi.');
  if (id) {
    const found = state.categories.find((c) => c.id === id);
    if (!found) throw new Error('Kategori tidak ditemukan.');
    Object.assign(found, { name: clean, emoji: cleanNote(emoji, 8) || found.emoji });
    return found;
  }
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `kat-${state.categories.length + 1}`;
  const category = { id: slug, name: clean, emoji: cleanNote(emoji, 8) || '🍽️' };
  state.categories.push(category);
  return category;
}

// ---------------------------------------------------------------------------
// Pelanggan & supplier
// ---------------------------------------------------------------------------
export function upsertCustomer(state, { id = null, name, phone = '', note = '' }) {
  const clean = cleanNote(name, 60);
  if (!clean) throw new Error('Nama pelanggan wajib diisi.');
  if (id) {
    const found = state.customers.find((c) => c.id === id);
    if (!found) throw new Error('Pelanggan tidak ditemukan.');
    Object.assign(found, { name: clean, phone: cleanNote(phone, 30), note: cleanNote(note, 120) });
    return found;
  }
  const existing = state.customers.find((c) => c.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const customer = {
    id: idFor(state, 'customer', 'cus'),
    name: clean,
    phone: cleanNote(phone, 30),
    note: cleanNote(note, 120),
    points: 0,
    visits: 0,
    totalSpent: 0,
    createdAt: new Date().toISOString(),
  };
  state.customers.push(customer);
  return customer;
}

export function upsertSupplier(state, { id = null, name, phone = '', note = '' }) {
  const clean = cleanNote(name, 60);
  if (!clean) throw new Error('Nama supplier wajib diisi.');
  if (id) {
    const found = state.suppliers.find((s) => s.id === id);
    if (!found) throw new Error('Supplier tidak ditemukan.');
    Object.assign(found, { name: clean, phone: cleanNote(phone, 30), note: cleanNote(note, 120) });
    return found;
  }
  const supplier = { id: idFor(state, 'supplier', 'sup'), name: clean, phone: cleanNote(phone, 30), note: cleanNote(note, 120) };
  state.suppliers.push(supplier);
  return supplier;
}

// ---------------------------------------------------------------------------
// Restok, opname, kartu stok
// ---------------------------------------------------------------------------
export function recordPurchase(state, { supplierId, items, note = '' }) {
  const clean = (items || [])
    .map((i) => ({ id: String(i.id || ''), qty: Math.floor(Number(i.qty) || 0), cost: Math.max(0, Number(i.cost) || 0) }))
    .filter((i) => i.qty > 0 && findProduct(state, i.id));
  if (!clean.length) throw new Error('Tidak ada barang yang diretur.');

  const total = clean.reduce((s, i) => s + i.qty * i.cost, 0);
  const purchase = {
    id: idFor(state, 'purchase', 'po'),
    at: new Date().toISOString(),
    supplierId: supplierId || null,
    supplierName: state.suppliers.find((s) => s.id === supplierId)?.name || 'Tanpa supplier',
    items: clean.map((i) => {
      const product = findProduct(state, i.id);
      return { id: i.id, name: product.name, qty: i.qty, cost: i.cost, subtotal: i.qty * i.cost };
    }),
    total,
    note: cleanNote(note, 120),
  };

  for (const line of clean) {
    state.stock[line.id] = stockOf(state, line.id) + line.qty;
    recordMove(state, { productId: line.id, qty: line.qty, reason: 'purchase', ref: purchase.id, stockAfter: state.stock[line.id] });
  }
  state.purchases.unshift(purchase);
  return purchase;
}

export function recordOpname(state, { items, note = '' }) {
  const clean = (items || [])
    .map((i) => ({ id: String(i.id || ''), counted: Number(i.counted) }))
    .filter((i) => findProduct(state, i.id) && Number.isFinite(i.counted) && i.counted >= 0);
  if (!clean.length) throw new Error('Tidak ada hasil hitung.');

  const opname = { id: idFor(state, 'opname', 'op'), at: new Date().toISOString(), note: cleanNote(note, 120), lines: [] };
  for (const line of clean) {
    const system = stockOf(state, line.id);
    const diff = line.counted - system;
    const product = findProduct(state, line.id);
    opname.lines.push({ id: line.id, name: product.name, system, counted: line.counted, diff });
    if (diff !== 0) {
      state.stock[line.id] = line.counted;
      recordMove(state, { productId: line.id, qty: diff, reason: 'opname', ref: opname.id, stockAfter: state.stock[line.id] });
    }
  }
  state.opnames.unshift(opname);
  return opname;
}

export function stockCard(state, productId) {
  return state.stockMoves.filter((m) => m.productId === productId);
}

export function lowStock(state) {
  const threshold = Number(state.settings.lowStockThreshold) || 5;
  return state.catalog
    .filter((p) => p.active !== false && stockOf(state, p.id) <= threshold)
    .map((p) => ({ ...p, stock: stockOf(state, p.id), available: availableFor(state, p.id) }));
}

// ---------------------------------------------------------------------------
// Shift kasir
// ---------------------------------------------------------------------------
export function currentShift(state) {
  return state.shifts.find((s) => !s.closedAt) || null;
}

export function openShift(state, { openingCash = 0, staff = null } = {}) {
  if (currentShift(state)) throw new Error('Masih ada shift terbuka. Tutup dulu shift sebelumnya.');
  const shift = {
    id: idFor(state, 'shift', 'sh'),
    openedAt: new Date().toISOString(),
    openedBy: staff,
    openingCash: Math.max(0, Math.round(Number(openingCash) || 0)),
    closedAt: null,
    closingCash: null,
    note: '',
    summary: null,
  };
  state.shifts.unshift(shift);
  return shift;
}

// Uang tunai bersih = uang diterima - kembalian. Kembalian hanya memengaruhi tunai.
function paymentBreakdown(order) {
  let cash = 0;
  const byMethod = {};
  for (const p of order.payments || []) {
    if (p.method === 'cash') cash += Number(p.amount) || 0;
    else byMethod[p.method] = (byMethod[p.method] || 0) + (Number(p.amount) || 0);
  }
  cash = Math.max(0, cash - Math.max(0, Number(order.change) || 0));
  if (cash) byMethod.cash = (byMethod.cash || 0) + cash;
  const nonCash = Object.entries(byMethod)
    .filter(([method]) => method !== 'cash')
    .reduce((s, [, amount]) => s + amount, 0);
  return { cash, nonCash, byMethod };
}

export function shiftSummary(state, shiftId) {
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) throw new Error('Shift tidak ditemukan.');
  const orders = state.orders.filter((o) => o.shiftId === shiftId && (o.status === 'paid' || o.status === 'refunded'));
  const paid = orders.filter((o) => o.status === 'paid');
  const refunded = orders.filter((o) => o.status === 'refunded');

  const byPayment = {};
  let cashSales = 0;
  let nonCashSales = 0;
  for (const order of paid) {
    const { cash, nonCash, byMethod } = paymentBreakdown(order);
    cashSales += cash;
    nonCashSales += nonCash;
    for (const [method, amount] of Object.entries(byMethod)) {
      byPayment[method] = (byPayment[method] || 0) + amount;
    }
  }
  const refundCash = refunded.reduce((s, o) => s + paymentBreakdown(o).cash, 0);

  return {
    shift,
    orders: paid.length,
    revenue: paid.reduce((s, o) => s + o.total, 0),
    cashSales,
    nonCashSales,
    refundCash,
    refundedOrders: refunded.length,
    byPayment,
    expectedCash: shift.openingCash + cashSales - refundCash,
    tax: paid.reduce((s, o) => s + (o.tax || 0), 0),
    service: paid.reduce((s, o) => s + (o.service || 0), 0),
    discount: paid.reduce((s, o) => s + (o.discountAmount || 0), 0),
    average: paid.length ? Math.round(paid.reduce((s, o) => s + o.total, 0) / paid.length) : 0,
  };
}

export function closeShift(state, { closingCash = 0, note = '' } = {}) {
  const shift = currentShift(state);
  if (!shift) throw new Error('Tidak ada shift terbuka.');
  const summary = shiftSummary(state, shift.id);
  shift.closedAt = new Date().toISOString();
  shift.closingCash = Math.max(0, Math.round(Number(closingCash) || 0));
  shift.note = cleanNote(note, 200);
  shift.summary = {
    orders: summary.orders,
    revenue: summary.revenue,
    cashSales: summary.cashSales,
    nonCashSales: summary.nonCashSales,
    expectedCash: summary.expectedCash,
    difference: shift.closingCash - summary.expectedCash,
    tax: summary.tax,
    service: summary.service,
    discount: summary.discount,
  };
  return { shift, summary: shift.summary };
}

// ---------------------------------------------------------------------------
// Laporan
// ---------------------------------------------------------------------------
export function salesSummary(state, { from, to } = {}) {
  const fromKey = from || localDateKey(new Date(Date.now() - 6 * DAY));
  const toKey = to || localDateKey();

  const rows = state.orders.filter((o) => {
    if (o.status !== 'paid' && o.status !== 'refunded') return false;
    const key = localDateKey(new Date(o.paidAt || o.createdAt));
    return key >= fromKey && key <= toKey;
  });
  const paid = rows.filter((o) => o.status === 'paid');
  const refunded = rows.filter((o) => o.status === 'refunded');

  const byDay = {};
  const byHour = {};
  const byItem = {};
  const byCategory = {};
  const byPayment = {};
  let tax = 0;
  let service = 0;
  let discount = 0;

  for (const order of paid) {
    const key = localDateKey(new Date(order.paidAt));
    byDay[key] = byDay[key] || { date: key, orders: 0, total: 0 };
    byDay[key].orders += 1;
    byDay[key].total += order.total;

    const hour = String(new Date(order.paidAt).getHours()).padStart(2, '0');
    byHour[hour] = (byHour[hour] || 0) + order.total;

    tax += order.tax || 0;
    service += order.service || 0;
    discount += order.discountAmount || 0;

    const { byMethod } = paymentBreakdown(order);
    for (const [method, amount] of Object.entries(byMethod)) {
      byPayment[method] = (byPayment[method] || 0) + amount;
    }
    for (const item of order.items) {
      byItem[item.id] = byItem[item.id] || { id: item.id, name: item.name, qty: 0, total: 0, emoji: item.emoji };
      byItem[item.id].qty += item.qty;
      byItem[item.id].total += item.qty * item.price;
      byCategory[item.category] = byCategory[item.category] || { category: item.category, qty: 0, total: 0 };
      byCategory[item.category].qty += item.qty;
      byCategory[item.category].total += item.qty * item.price;
    }
  }

  const purchases = state.purchases.filter((p) => {
    const key = localDateKey(new Date(p.at));
    return key >= fromKey && key <= toKey;
  });

  const revenue = paid.reduce((s, o) => s + o.total, 0);

  return {
    from: fromKey,
    to: toKey,
    orders: paid.length,
    revenue,
    average: paid.length ? Math.round(revenue / paid.length) : 0,
    tax,
    service,
    discount,
    refunds: refunded.length,
    refundTotal: refunded.reduce((s, o) => s + o.total, 0),
    byDay: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
    byHour: Object.entries(byHour).sort((a, b) => a[0].localeCompare(b[0])).map(([hour, total]) => ({ hour, total })),
    topItems: Object.values(byItem).sort((a, b) => b.qty - a.qty).slice(0, 10),
    byCategory: Object.values(byCategory).sort((a, b) => b.total - a.total),
    byPayment,
    purchaseTotal: purchases.reduce((s, p) => s + p.total, 0),
    purchases,
  };
}

export function todaySummary(state) {
  return salesSummary(state, { from: localDateKey(), to: localDateKey() });
}
