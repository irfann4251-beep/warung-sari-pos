// store.mjs — state aplikasi, keranjang aktif, dan langganan perubahan.

import { transport, computeTotals } from './transport.mjs';

function emptyDraft() {
  return {
    orderId: null,
    code: null,
    type: 'dine-in',
    tableId: null,
    customerId: null,
    note: '',
    discount: null,
    items: [],
  };
}

export const store = {
  info: null,
  data: null,
  view: 'kasir',
  ui: {
    orderTab: 'all',
    category: 'all',
    search: '',
    menuSearch: '',
    menuQuery: '',
    menuCat: 'all',
    kitchenQuery: '',
    customerQuery: '',
    stockTab: 'restok',
    stockProduct: null,
    reportTab: 'sales',
    reportFrom: null,
    reportTo: null,
    historyQuery: '',
    historyStatus: 'all',
  },
  draft: emptyDraft(),
  busy: false,
  listeners: new Set(),

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  emit() {
    for (const fn of this.listeners) fn(this);
  },

  async init() {
    this.info = await transport.init();
    await this.refresh();
  },

  async refresh() {
    this.data = await transport.state();
    // Buang item keranjang yang produknya hilang/nonaktif.
    this.draft.items = this.draft.items.filter((line) => this.product(line.id, true));
    this.emit();
    return this.data;
  },

  product(id, includeInactive = false) {
    const list = this.data?.catalog || [];
    return list.find((p) => p.id === id && (includeInactive || p.active)) || null;
  },

  get staff() {
    return this.data?.staff || null;
  },

  get settings() {
    return this.data?.settings || { taxRate: 0, serviceRate: 0, roundTo: 0 };
  },

  get shift() {
    return this.data?.shift || null;
  },

  // ------------------------------------------------------------------ keranjang
  maxQty(productId) {
    const product = this.product(productId);
    if (!product) return 0;
    const own = this.draft.items.filter((l) => l.id === productId).reduce((s, l) => s + l.qty, 0);
    return (product.available ?? product.stock) + own;
  },

  addItem(productId, qty = 1, note = '') {
    const product = this.product(productId);
    if (!product) return { ok: false, reason: 'missing', message: 'Menu tidak tersedia.' };
    const max = this.maxQty(productId);
    const current = this.draft.items.filter((l) => l.id === productId).reduce((s, l) => s + l.qty, 0);
    if (current + qty > max) {
      const available = Math.max(0, max);
      return {
        ok: false,
        reason: 'stock',
        productId: product.id,
        available,
        message: available > 0
          ? `Stok ${product.name} tinggal ${available} porsi, Kak. Mau ambil sisanya?`
          : `${product.name}-nya habis, Kak. Mau pilih menu lain?`,
      };
    }
    const found = this.draft.items.find((l) => l.id === productId && l.note === note);
    if (found) found.qty += qty;
    else {
      this.draft.items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        emoji: product.emoji,
        image: product.image || null,
        category: product.category,
        qty,
        note,
      });
    }
    this.emit();
    return { ok: true, product };
  },

  setQty(index, qty) {
    const line = this.draft.items[index];
    if (!line) return;
    if (qty <= 0) {
      this.draft.items.splice(index, 1);
      this.emit();
      return;
    }
    const max = this.maxQty(line.id);
    line.qty = Math.min(qty, Math.max(1, max));
    this.emit();
  },

  setNote(index, note) {
    const line = this.draft.items[index];
    if (!line) return;
    line.note = String(note || '').slice(0, 80);
    this.emit();
  },

  clearCart() {
    this.draft = emptyDraft();
    this.emit();
  },

  setDraft(patch) {
    Object.assign(this.draft, patch);
    this.emit();
  },

  loadOrder(order) {
    this.draft = {
      orderId: order.id,
      code: order.code,
      type: order.type,
      tableId: order.tableId,
      customerId: order.customerId,
      note: order.note || '',
      discount: order.discount || null,
      items: order.items.map((i) => ({ ...i })),
    };
    this.emit();
  },

  totals() {
    return computeTotals(this.draft.items, { discount: this.draft.discount, settings: this.settings });
  },

  // ------------------------------------------------------------------ operasi
  async commitOrder() {
    if (!this.draft.items.length) throw new Error('Keranjang masih kosong.');
    const payload = {
      type: this.draft.type,
      tableId: this.draft.tableId,
      customerId: this.draft.customerId,
      note: this.draft.note,
      discount: this.draft.discount,
      items: this.draft.items.map((l) => ({ id: l.id, qty: l.qty, note: l.note })),
    };
    const result = this.draft.orderId
      ? await transport.updateOrder(this.draft.orderId, payload)
      : await transport.createOrder(payload);
    const order = result.order;
    this.loadOrder(order);
    await this.refresh();
    this.loadOrder(order);
    return order;
  },

  async pay(payments, extra = {}) {
    if (!this.draft.orderId) await this.commitOrder();
    const result = await transport.payOrder(this.draft.orderId, {
      payments,
      discount: this.draft.discount,
      customerId: this.draft.customerId,
      ...extra,
    });
    this.draft = emptyDraft();
    await this.refresh();
    return result;
  },

  async voidCurrent(reason) {
    if (!this.draft.orderId) {
      this.clearCart();
      return null;
    }
    const result = await transport.voidOrder(this.draft.orderId, reason);
    this.draft = emptyDraft();
    await this.refresh();
    return result;
  },
};
