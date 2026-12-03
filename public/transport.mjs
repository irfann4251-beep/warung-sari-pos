// transport.mjs — jembatan antarmuka dengan server, atau penyimpanan browser
// ketika server tidak tersedia (mode demo luring).

import {
  RULES, CATALOG, interpretUtterance, parseCashAmount, localDateKey, computeTotals,
} from '../model.mjs';
import {
  emptyState, availableFor, findProduct, findOrder, createOrder, updateOrder,
  setOrderStatus, payOrder, voidOrder, refundOrder, kitchenOrders, markKitchenDone,
  tableState, upsertTable, deleteTable, upsertProduct, deleteProduct, upsertCategory,
  upsertCustomer, upsertSupplier, recordPurchase, recordOpname, stockCard, lowStock,
  currentShift, openShift, closeShift, shiftSummary, salesSummary, todaySummary,
} from '../office-store.mjs';

const LOCAL_KEY = 'warung-sari-v2';
const LOCAL_SESSION_KEY = 'warung-sari-v2-staff';
const DEMO_PIN = '1234';

let mode = null;
let ttsMode = 'browser';
let localState = null;
let localStaff = false;

function loadLocal() {
  if (localState) return localState;
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    localState = parsed ? { ...emptyState(), ...parsed } : emptyState();
  } catch {
    localState = emptyState();
  }
  for (const product of localState.catalog) {
    if (!product.image) {
      const base = CATALOG.find((p) => p.id === product.id);
      if (base?.image) product.image = base.image;
    }
  }
  localStaff = localStorage.getItem(LOCAL_SESSION_KEY) === '1';
  return localState;
}

function saveLocal() {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(localState));
  } catch (err) {
    console.warn('Penyimpanan browser penuh:', err);
  }
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error((payload && payload.error) || `Permintaan gagal (${response.status}).`);
  return payload;
}

function localPayload() {
  const state = loadLocal();
  const shift = currentShift(state);
  const catalog = state.catalog
    .filter((p) => p.active !== false || localStaff)
    .map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      price: p.price,
      cost: localStaff ? p.cost : undefined,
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
    aiEnabled: false,
    voiceEnabled: false,
    offline: true,
    today: todaySummary(state),
    staff: localStaff ? { user: 'admin' } : null,
    shift: shift ? { ...shift, summary: shiftSummary(state, shift.id) } : null,
    kitchen: kitchenOrders(state).map((o) => ({
      id: o.id, code: o.code, type: o.type, status: o.status, total: o.total,
      items: o.items, createdAt: o.createdAt,
    })),
  };

  if (localStaff) {
    payload.orders = state.orders.slice(0, 300);
    payload.customers = state.customers;
    payload.suppliers = state.suppliers;
    payload.purchases = state.purchases.slice(0, 50);
    payload.opnames = state.opnames.slice(0, 30);
    payload.shifts = state.shifts.slice(0, 20);
    payload.lowStock = lowStock(state);
    payload.promos = RULES.promos;
  } else {
    payload.orders = [];
  }
  return payload;
}

function localRun(fn) {
  const state = loadLocal();
  const result = fn(state);
  saveLocal();
  return result;
}

export const transport = {
  get mode() {
    return mode;
  },

  async init() {
    try {
      const info = await request('/api/info', { method: 'GET' });
      mode = 'server';
      ttsMode = info.ttsProvider === 'browser' ? 'browser' : 'server';
      return { ...info, offline: false };
    } catch {
      mode = 'local';
      ttsMode = 'browser';
      loadLocal();
      return {
        app: 'Warung Mbak Sari',
        staffUser: 'admin',
        aiEnabled: false,
        voiceEnabled: false,
        qrisImage: false,
        offline: true,
        version: 2,
      };
    }
  },

  async state() {
    if (mode === 'server') return request('/api/state', { method: 'GET' });
    return localPayload();
  },

  async login(user, pin) {
    if (mode === 'server') return request('/api/staff/login', { method: 'POST', body: JSON.stringify({ user, pin }) });
    loadLocal();
    if (user !== 'admin' || pin !== DEMO_PIN) throw new Error('PIN demo adalah 1234.');
    localStaff = true;
    localStorage.setItem(LOCAL_SESSION_KEY, '1');
    return { ok: true, user };
  },

  async logout() {
    if (mode === 'server') return request('/api/staff/logout', { method: 'POST' });
    localStaff = false;
    localStorage.removeItem(LOCAL_SESSION_KEY);
    return { ok: true };
  },

  async interpret(text, cart) {
    if (mode === 'server') return request('/api/ai/interpret', { method: 'POST', body: JSON.stringify({ text, cart }) });
    const state = loadLocal();
    const local = interpretUtterance(text, state.catalog);
    const checks = local.items.map((item) => {
      const product = findProduct(state, item.id);
      return { ...item, name: product?.name || item.id, available: availableFor(state, item.id), price: product?.price || 0 };
    });
    return { ok: true, ...local, checks, source: 'local' };
  },

  async parseCash(text) {
    if (mode === 'server') return request('/api/cash/parse', { method: 'POST', body: JSON.stringify({ text }) });
    const amount = parseCashAmount(text);
    return { amount, valid: amount > 0 && amount <= RULES.maxCashAmount };
  },

  async tts(text) {
    if (mode !== 'server' || ttsMode === 'browser') return null;
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) return null;
      return await response.blob();
    } catch {
      return null;
    }
  },

  async createOrder(payload) {
    if (mode === 'server') return request('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, order: localRun((s) => createOrder(s, payload)) };
  },

  async updateOrder(id, payload) {
    if (mode === 'server') return request(`/api/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
    return { ok: true, order: localRun((s) => updateOrder(s, id, payload)) };
  },

  async setOrderStatus(id, status) {
    if (mode === 'server') return request(`/api/orders/${encodeURIComponent(id)}/status`, { method: 'POST', body: JSON.stringify({ status }) });
    return { ok: true, order: localRun((s) => setOrderStatus(s, id, status)) };
  },

  async payOrder(id, payload) {
    if (mode === 'server') return request(`/api/orders/${encodeURIComponent(id)}/pay`, { method: 'POST', body: JSON.stringify(payload) });
    const state = loadLocal();
    const order = payOrder(state, id, payload);
    saveLocal();
    return {
      ok: true,
      order,
      receipt: {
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
      },
    };
  },

  async voidOrder(id, reason) {
    if (mode === 'server') return request(`/api/orders/${encodeURIComponent(id)}/void`, { method: 'POST', body: JSON.stringify({ reason }) });
    return { ok: true, order: localRun((s) => voidOrder(s, id, reason)) };
  },

  async refundOrder(id, reason) {
    if (mode === 'server') return request(`/api/orders/${encodeURIComponent(id)}/refund`, { method: 'POST', body: JSON.stringify({ reason }) });
    return { ok: true, order: localRun((s) => refundOrder(s, id, reason)) };
  },

  async kitchenDone(id) {
    if (mode === 'server') return request(`/api/kitchen/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' });
    return { ok: true, order: localRun((s) => markKitchenDone(s, id)) };
  },

  async saveTable(payload) {
    if (mode === 'server') {
      return payload.id
        ? request(`/api/tables/${encodeURIComponent(payload.id)}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : request('/api/tables', { method: 'POST', body: JSON.stringify(payload) });
    }
    return { ok: true, table: localRun((s) => upsertTable(s, payload)) };
  },

  async deleteTable(id) {
    if (mode === 'server') return request(`/api/tables/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return { ok: true, removed: localRun((s) => deleteTable(s, id)) };
  },

  async saveProduct(payload) {
    if (mode === 'server') {
      return payload.id
        ? request(`/api/products/${encodeURIComponent(payload.id)}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : request('/api/products', { method: 'POST', body: JSON.stringify(payload) });
    }
    return { ok: true, product: localRun((s) => upsertProduct(s, payload)) };
  },

  async deleteProduct(id) {
    if (mode === 'server') return request(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return { ok: true, product: localRun((s) => deleteProduct(s, id)) };
  },

  async saveCategory(payload) {
    if (mode === 'server') return request('/api/categories', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, category: localRun((s) => upsertCategory(s, payload)) };
  },

  async saveCustomer(payload) {
    if (mode === 'server') return request('/api/customers', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, customer: localRun((s) => upsertCustomer(s, payload)) };
  },

  async saveSupplier(payload) {
    if (mode === 'server') return request('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, supplier: localRun((s) => upsertSupplier(s, payload)) };
  },

  async purchase(payload) {
    if (mode === 'server') return request('/api/purchases', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, purchase: localRun((s) => recordPurchase(s, payload)) };
  },

  async opname(payload) {
    if (mode === 'server') return request('/api/opnames', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, opname: localRun((s) => recordOpname(s, payload)) };
  },

  async stockCard(productId) {
    if (mode === 'server') return request(`/api/stock/${encodeURIComponent(productId)}/card`, { method: 'GET' });
    const state = loadLocal();
    return {
      product: findProduct(state, productId),
      stock: state.stock[productId],
      available: availableFor(state, productId),
      moves: stockCard(state, productId),
    };
  },

  async report({ from, to } = {}) {
    if (mode === 'server') {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      return request(`/api/reports/sales?${params}`, { method: 'GET' });
    }
    return salesSummary(loadLocal(), { from, to });
  },

  async openShift(openingCash) {
    if (mode === 'server') return request('/api/shift/open', { method: 'POST', body: JSON.stringify({ openingCash }) });
    return { ok: true, shift: localRun((s) => openShift(s, { openingCash, staff: 'admin' })) };
  },

  async closeShift(closingCash, note) {
    if (mode === 'server') return request('/api/shift/close', { method: 'POST', body: JSON.stringify({ closingCash, note }) });
    return { ok: true, ...localRun((s) => closeShift(s, { closingCash, note })) };
  },

  async saveSettings(payload) {
    if (mode === 'server') return request('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) });
    return localRun((s) => {
      Object.assign(s.settings, payload);
      return { ok: true, settings: s.settings };
    });
  },

  async resetLocal() {
    localStorage.removeItem(LOCAL_KEY);
    localStorage.removeItem(LOCAL_SESSION_KEY);
    localState = null;
    localStaff = false;
  },
};

export { computeTotals, localDateKey, RULES };
