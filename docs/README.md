# Dokumentasi Diagram — Warung Mbak Sari POS v2

Folder ini berisi diagram alur sistem dalam format **draw.io (`.drawio`)**.
Berkas `.drawio` sebenarnya adalah XML, jadi bisa dibuka di:

1. **draw.io / diagrams.net**
   - Buka <https://app.diagrams.net>
   - **File → Open From → Device…** lalu pilih `flowchart-warung-sari.drawio`
   - atau **File → Import From → Device…**
2. **Aplikasi draw.io di Android/desktop** — buka berkas yang sama.
3. **VS Code** — pakai ekstensi *Draw.io Integration*, lalu klik dua kali berkasnya.

Tidak perlu impor manual: berkas sudah memakai struktur `mxfile` bawaan draw.io.

## Halaman di dalam berkas

| Halaman | Isi |
| --- | --- |
| **Alur Sistem POS** | Alur lengkap dari membuka aplikasi, login staf, buka shift, input pesanan (katalog/suara/meja), verifikasi stok, keranjang, tahan pesanan, pembayaran (tunai/non-tunai/split), penyimpanan transaksi, tiket dapur, struk, refund, laporan, sampai tutup shift. |
| **Arsitektur File** | Pembagian modul: browser (views, store, transport, ui, modal, PWA), server Node.js (server.mjs, office-store.mjs, model.mjs), penyimpanan `warung-data.json`, dan pengguna (kasir, dapur, pengelola, pelanggan). |

## Warna

| Warna | Arti |
| --- | --- |
| Biru | Proses / langkah kerja |
| Kuning | Keputusan (percabangan) |
| Ungu | Data yang disimpan |
| Oranye | Dokumen / laporan / struk |
| Merah | Pembatalan (void / refund) |
| Hijau | Mulai dan selesai |

## Versi teks (Mermaid)

Kalau butuh ditempel ke laporan Word/Markdown yang mendukung Mermaid:

```mermaid
flowchart TD
  A([Mulai]) --> B[Buka aplikasi di browser]
  B --> C{Server Node.js terjangkau?}
  C -- Tidak --> C1[Mode luring: data di localStorage]
  C -- Ya --> D[Server menyajikan halaman + API]
  D --> E[Login staf: username + PIN]
  E --> F[Buka shift: isi kas awal]
  F --> G{Cara input pesanan?}
  G -- Katalog --> H[Pilih menu: foto, kategori, stok]
  G -- Suara --> I[Pesan suara ke Mbak Sari]
  G -- Meja --> J[Buka open bill dari meja]
  H --> K[Verifikasi item terhadap katalog dan stok]
  I --> K
  J --> K
  K --> L[Keranjang: qty, catatan, diskon, meja, member]
  L --> M{Tahan pesanan?}
  M -- Ya --> M1[Simpan sebagai open bill / status open]
  M -- Tidak --> N[Proses pembayaran]
  M1 -. lanjut nanti .-> N
  N --> O{Metode bayar?}
  O -- Tunai --> P1[Uang diterima, hitung kembalian]
  O -- Non-tunai --> P2[QRIS / kartu / EDC]
  O -- Split --> P3[Beberapa metode sekaligus]
  P1 --> Q[Hitung total: subtotal - diskon + service + pajak + pembulatan]
  P2 --> Q
  P3 --> Q
  Q --> R[Simpan transaksi: status paid, nomor antrean, kurangi stok]
  R --> S[(warung-data.json)]
  R --> T[Tiket masuk Kitchen Display]
  T --> U{Pesanan siap?}
  U -- Ya --> U1[Dapur menandai siap / status ready]
  U --> V[Struk dan riwayat transaksi]
  U1 --> V
  V --> W{Refund / void?}
  W -- Ya --> W1[Refund / void, stok dikembalikan]
  W -- Tidak --> X[Laporan penjualan dan menu terlaris]
  W1 --> X
  X --> Y[Tutup shift: kas akhir dan selisih]
  Y --> Z([Selesai])
```

## Arsitektur singkat

```
Pengguna (Kasir / Dapur / Pengelola / Pelanggan)
        |
        v
Browser  -- index.html, app.mjs, store.mjs, transport.mjs,
            ui.mjs, modals.mjs, auth.mjs, voice.mjs, views/*,
            style.css, assets/, pos-sw.js (PWA)
        |  HTTP / JSON
        v
Server Node.js -- server.mjs (routing /api/*, sesi staf, static)
                  office-store.mjs (logika bisnis)
                  model.mjs (katalog, aturan, computeTotals)
        |
        v
warung-data.json  (orders, stok, shift, member, supplier, dll.)
```

`model.mjs` dan `office-store.mjs` dipakai bersama oleh server dan browser,
sehingga mode luring menghitung total dengan rumus yang sama.
