// pos-sw.js — service worker sederhana untuk pemasangan aplikasi.
// Menyimpan kerangka halaman agar aplikasi tetap terbuka saat jaringan putus.
// Data selalu diambil dari jaringan (atau penyimpanan browser di mode luring).

const CACHE = 'warung-sari-v2-17';
const SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/pos-icon.svg',
  '/pos.webmanifest',
  '/ui.mjs',
  '/store.mjs',
  '/transport.mjs',
  '/auth.mjs',
  '/modals.mjs',
  '/voice.mjs',
  '/phrase.mjs',
  '/app.mjs',
  '/model.mjs',
  '/office-store.mjs',
  '/views/dashboard.mjs',
  '/views/kasir.mjs',
  '/views/dapur.mjs',
  '/views/meja.mjs',
  '/views/menu.mjs',
  '/views/pelanggan.mjs',
  '/views/stok.mjs',
  '/views/laporan.mjs',
  '/views/riwayat.mjs',
  '/views/pengaturan.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Jangan simpan balasan gagal (mis. manifest.json belum ada), supaya
        // mode luring tidak menyajikan 404 dari cache.
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/index.html'))),
  );
});