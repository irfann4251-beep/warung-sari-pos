# Warung Mbak Sari POS v2

Aplikasi kasir warung makan berbasis web dengan tampilan seperti ChainPOS: sidebar
putih, aksen biru dan lime, kartu menu bergambar foto, panel pesanan di kanan, serta
tata letak mobile yang berubah menjadi drawer dan bottom sheet.

Pesanan bisa dibuat lewat suara, katalog menu, atau meja. Kasir dapat menahan pesanan
(open bill), memberi diskon, membayar tunai/QRIS/kartu secara tunggal atau terpisah,
mencetak struk, dan menutup shift. Dapur menerima tiket, stok dan supplier tercatat,
member mendapat poin, dan laporan penjualan tersedia per rentang tanggal.

Dibangun **tanpa dependensi**: hanya modul bawaan Node.js 20+ dan JavaScript asli di
browser. Tidak perlu `npm install`.

## Lokasi proyek

Proyek disimpan di penyimpanan bersama Android:

```
/storage/emulated/0/TUGAS KULIAH/warung-sari-pos
```

Dari Termux, path tersebut juga bisa dibuka lewat `~/storage/shared/TUGAS KULIAH/warung-sari-pos`.
Karena nama folder memakai spasi, selalu bungkus path dengan tanda kutip.

## Coba dalam dua menit

```sh
cd "/storage/emulated/0/TUGAS KULIAH/warung-sari-pos"
bash start.sh
```

`start.sh` membaca semua pengaturan dari berkas `.env` (PIN, port, kunci API),
jadi tidak perlu mengetik variabel panjang setiap kali. Untuk menghentikan
server: tekan `Ctrl+C`, atau dari terminal lain jalankan `bash stop.sh`.

Buka <http://127.0.0.1:8080>. Login staf memakai username `admin` dan PIN `1234`
(atau PIN yang dicetak server bila `STAFF_PIN` tidak diatur).

1. Buka **Shift** di sidebar kiri, isi kas awal, lalu mulai shift.
2. Di **Order Process**, ketuk menu **Rendang Daging** dua kali dan **Es Teh Manis**.
3. Ubah tipe pesanan menjadi **Take Away**, beri catatan, atau pilih meja/pelanggan.
4. Tekan **Proses Pembayaran** → pilih **Tunai** → ketuk **50rb** → konfirmasi.
   Struk menampilkan kembalian dan nomor antrean.
5. Buka **Kitchen** untuk menandai tiket siap, lalu **Riwayat** untuk melihat struk.
6. Coba **Stok & Bahan** untuk restok/opname, dan **Revenue Stats** untuk laporan.

Mikrofon tidak tersedia? Semua pesanan bisa diketik di kotak “Ketik pesanan” atau
dipilih langsung dari katalog.

## Menjalankan di Android dengan Termux

```sh
pkg install nodejs-lts
cd "/storage/emulated/0/TUGAS KULIAH/warung-sari-pos"
bash start.sh
```

Buka <http://127.0.0.1:8080> di Chrome pada HP yang sama. Biarkan proses berjalan
selama aplikasi dipakai. Untuk penggunaan berikutnya cukup
`cd "/storage/emulated/0/TUGAS KULIAH/warung-sari-pos" && bash start.sh`.

Folder penyimpanan Android tidak mengizinkan berkas dieksekusi langsung, jadi
tulis `bash start.sh` — bukan `./start.sh`.

- `bash start.sh` — baca `.env`, cek port, lalu jalankan server.
- `bash start.sh lan` — sama, tapi bisa dibuka dari HP lain di Wi-Fi yang sama.
- `bash stop.sh` — hentikan server (data disimpan lebih dulu).

**Di komputer**: pasang Node.js 20+, buka terminal di folder ini, jalankan
`node server.mjs`.

### Berkas `.env`

Semua pengaturan ada di `.env`:

| Baris | Kegunaan |
| --- | --- |
| `STAFF_USER` / `STAFF_PIN` | Akun login staf (default `admin` / `1234`). |
| `HOST` / `PORT` | Alamat dan port server. `0.0.0.0` untuk akses Wi-Fi. |
| `ELEVENLABS_API_KEY` | Suara Mbak Sari via ElevenLabs. Kosong = suara browser. |
| `ELEVENLABS_VOICE_ID` | ID karakter suara ElevenLabs. |
| `GEMINI_API_KEY` | Pemahaman pesanan via Gemini. Kosong = pemahaman lokal. |

`.env` sudah masuk `.gitignore` supaya PIN dan kunci API tidak ikut terunggah.

### Menghubungkan layar dapur lewat Wi-Fi

```sh
bash start.sh lan
```

Server mencetak alamat IP lokal yang bisa dibuka dari perangkat dapur, misalnya
`http://192.168.1.10:8080`. Mikrofon di perangkat lain biasanya memerlukan HTTPS;
di perangkat server sendiri `127.0.0.1` sudah dianggap aman.

## Tampilan utama

| Halaman | Isi |
| --- | --- |
| **Dashboard** | Omzet hari ini, pesanan aktif, menu terlaris, stok menipis, grafik per jam. |
| **Order Process** | Tab All/Dine in/Take Away/Delivery, daftar pesanan berjalan, kartu Mbak Sari, katalog menu, keranjang dengan stepper, diskon, catatan, tahan pesanan, dan pembayaran. |
| **Kitchen** | Tiket dapur berisi nomor antrean, item, catatan, waktu tunggu, dan tombol “Tandai siap”. Bisa memuat otomatis tiap 12 detik. |
| **Manage Table** | Status meja kosong/terisi, nilai pesanan, tambah/ubah/hapus meja, dan langsung membuka pesanan meja. |
| **Riwayat** | Semua transaksi, pencarian, filter status, struk, detail, refund, dan ekspor CSV. |
| **Manage Dish** | CRUD menu, harga jual/pokok, kategori, status aktif, dan kata kunci suara. |
| **Pelanggan** | Member, nomor HP, poin, kunjungan, total belanja, riwayat, dan pesan langsung untuk member. |
| **Stok & Bahan** | Restok + supplier, stok opname dengan selisih otomatis, dan kartu stok per menu. |
| **Revenue Stats** | Omzet, transaksi, rata-rata, refund, grafik harian, menu terlaris, metode bayar, kategori, pembelian, dan rekap shift. |
| **Settings** | Profil warung, pajak/PB1, service charge, pembulatan, ambang stok, poin, struk, ekspor data, dan reset demo. |

## Fitur menurut peran

| Pengguna | Pekerjaan yang bisa dilakukan |
| --- | --- |
| Pelanggan | Memilih tipe pesanan, memesan lewat suara atau katalog, mengubah jumlah, memberi catatan, memantau status. |
| Kasir | Menahan/melanjutkan pesanan, memilih meja dan member, memberi diskon, membayar tunai/QRIS/kartu, split bill, mencetak struk, refund. |
| Dapur | Mencari tiket, membaca catatan masak, melihat waktu tunggu, menandai siap. |
| Pengelola | Restok, supplier, opname, kartu stok, member, laporan penjualan/pembelian, buka/tutup shift, pengaturan pajak dan struk. |

## Alur pesanan dan pembayaran

Status pesanan: `open` → `in_process` → `ready` → `paid`, dengan kemungkinan `void`
atau `refunded`.

- **Tahan** menyimpan keranjang sebagai pesanan `open` sehingga bisa dilanjutkan nanti.
- **Proses Pembayaran** membuka dialog tunai/QRIS/kartu/EDC. Nominal tunai bisa diisi
  manual atau lewat tombol cepat; kembalian dihitung otomatis.
- **Bayar terpisah (split bill)** membagi tagihan ke beberapa metode, misalnya sebagian
  tunai dan sisanya QRIS.
- **Diskon** bisa persen atau nominal, termasuk promo karyawan.
- **Pajak/PB1, service charge, dan pembulatan** dihitung di server dan klien dengan
  rumus yang sama (`computeTotals`).
- **Refund** mengembalikan stok dan mencatat alasan. **Void** membatalkan pesanan yang
  belum dibayar.
- **Shift** mencatat kas awal, penjualan tunai/non-tunai, refund tunai, kas seharusnya,
  dan selisih saat tutup shift.

## Suara dan AI

Browser mengubah ucapan menjadi teks (Web Speech API). Tanpa kunci API, aplikasi
mengenali pola menu secara lokal: nama menu, alias, jumlah (angka atau kata), catatan
(“pedes”, “tidak pedes”, “es sedikit”, “tanpa nasi”), tipe pesanan, dan nominal uang.

Dengan `GEMINI_API_KEY` aktif, teks pesanan dan isi keranjang dikirim ke model untuk
ditafsirkan; hasilnya tetap diperiksa terhadap katalog dan stok nyata sebelum masuk
keranjang.

### Suara balasan Mbak Sari

`TTS_PROVIDER` di `.env` menentukan sumber suara:

| Nilai | Suara | Biaya |
| --- | --- | --- |
| `browser` (bawaan) | Suara Indonesia bawaan Android (Google TTS), aksen Indonesia asli | Gratis |
| `elevenlabs` | ElevenLabs `eleven_multilingual_v2` | Butuh paket berbayar untuk aksen Indonesia asli |

Catatan ElevenLabs: akun gratis hanya boleh memakai **premade voice** (Sarah, Laura,
Adam, Brian, dst.) yang beraksen Inggris. Library voice beraksen Indonesia ditolak
dengan `402 payment_required` — itu batasan paket, bukan salah konfigurasi.

Agar suara `browser` terdengar wajar, pastikan bahasa Indonesia terpasang di
**Setelan Android → Aksesibilitas → Text-to-speech output** (pilih *Speech Services
by Google*, lalu pasang data bahasa Indonesia). Bila ElevenLabs gagal (kuota habis,
voice tidak diizinkan), aplikasi otomatis kembali ke suara HP.

Contoh ucapan: “Rendang dua yang pedes”, “Paket rendang satu, es teh dua”, “Bungkus”,
“Sudah, cukup”, “Tunai lima puluh ribu”.

### Suara rekaman sendiri (klip)

Selain TTS, aplikasi bisa memakai **klip rekaman** — misalnya suara yang dibuat di
ElevenLabs lalu diunduh. Pengenalan suara tetap memakai Web Speech API; yang diganti
hanya suara balasan. Keuntungannya: suara tetap sama, tanpa biaya dan tanpa jeda
setelah klip siap, karena diputar dari cache.

Balasan Mbak Sari dirakit dari potongan klip:

```
Jadi  +  Rendang Daging  +  dua  +  ya Kak. Total  +  tiga puluh enam ribu  +  rupiah. Mau tambah lagi?
```

Totalnya **39 klip**: 10 kalimat tetap, 11 nama menu, dan 18 kata angka.

**Menyiapkan klip**

1. `node tools/gen-clips.mjs` — menulis `voice-clips.txt` (teks siap tempel) dan
   `public/assets/voice/manifest.json`. Jalankan ulang setiap kali menambah menu.
2. Tempel isi `voice-clips.txt` ke ElevenLabs Text to Speech, satu baris satu klip,
   lalu unduh hasilnya sebagai satu MP3.
3. Buka **<http://127.0.0.1:8080/alat-potong>**, pilih MP3 tadi, klik *Potong otomatis*.
   Sesuaikan tiga penggeser bila jumlah potongan tidak pas 39, lalu *Unduh ZIP*.
4. Ekstrak ZIP ke `public/assets/voice/`. Muat ulang aplikasi.

Status klip terlihat di **Pengaturan → Suara rekaman**. Bila satu klip saja belum ada,
kalimat itu otomatis dibacakan suara HP — tidak pernah diam.

Catatan lisensi: akun ElevenLabs **gratis bersifat non-komersial**. Untuk usaha,
buat klip saat berlangganan Starter; hasil yang dibuat selama berlangganan boleh
dipakai komersial.

## Konfigurasi server

| Variabel | Kegunaan |
| --- | --- |
| `STAFF_USER`, `STAFF_PIN` | Username dan PIN staf. Username awal `admin`. Bila PIN tidak diatur, server membuat PIN baru saat mulai. |
| `HOST`, `PORT` | Alamat dan port server. Nilai awal `127.0.0.1` dan `8080`. |
| `DATA_FILE` | Lokasi data operasional. Nilai awal `warung-data.json` di folder server. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Mengaktifkan pemahaman pesanan dengan Gemini. Model bawaan `gemini-2.5-flash`. |
| `TTS_PROVIDER` | `browser` (suara Indonesia bawaan HP, gratis) atau `elevenlabs`. |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Mengaktifkan suara ElevenLabs bila `TTS_PROVIDER=elevenlabs`. |

Contoh: ubah nilainya di `.env`, lalu `bash start.sh`. Kalau ingin menimpa tanpa
mengedit berkas (misalnya sekali coba):

```sh
STAFF_PIN=2468 HOST=0.0.0.0 node server.mjs
```

Untuk QRIS merchant, letakkan gambar QR di `public/assets/qris.png` lalu mulai ulang
server. Verifikasi pembayaran tetap manual.

## Foto menu

Foto menu disimpan luring di `public/assets/menu/` agar tetap tampil tanpa internet
dan saat diakses lewat Wi-Fi. Setiap produk di `model.mjs` memakai kolom `image`
(misalnya `/assets/menu/rendang.jpg`). Produk tanpa foto otomatis kembali memakai emoji.
Untuk mengganti foto, timpa berkas dengan nama yang sama lalu mulai ulang server.

Sumber foto (Wikimedia Commons dan Flickr via Openverse):

| Berkas | Judul / pembuat | Lisensi |
| --- | --- | --- |
| `rendang.jpg` | “Rendang daging sapi asli Padang” oleh Midori | CC BY 3.0 |
| `ayampop.jpg` | “Ayam pop” oleh Midori | CC BY-SA 3.0 |
| `dendeng.jpg` | “Dendeng Batokok” oleh English Department | CC BY 2.0 |
| `telor.jpg` | “Telur Dadar” oleh Fido Cahya | CC BY-SA 4.0 |
| `gulai.jpg` | “Gulai tunjang 1” oleh S Kartika | CC BY-SA 4.0 |
| `nasi.jpg` | “Nasi putih” oleh Ibrohimiyah | CC0 |
| `paket-rendang.jpg` | “Nasi Rendang” oleh Gunawan Kartapranata | CC BY-SA 3.0 |
| `paket-ayam.jpg` | “Nasi Ayam Penyet” oleh raramaurina | CC BY 2.0 |
| `esteh.jpg` | “ES TEH MANIS” oleh Muhammad Reyhand | CC BY-SA 4.0 |
| `esjeruk.jpg` | “Es jeruk peras” oleh Happywu | CC BY-SA 4.0 |
| `kerupuk.jpg` | “Kerupuk kulit” oleh Midori | CC BY 3.0 |

Lisensi lengkap ada di halaman berkas masing-masing di Wikimedia Commons/Flickr.
Saat memakai foto untuk aplikasi publik, pertahankan atribusi di atas.

## Diagram alur (draw.io)

Berkas diagram ada di `docs/flowchart-warung-sari.drawio` dan bisa langsung dibuka di
<https://app.diagrams.net> (**File → Open From → Device**), di aplikasi draw.io, atau di
VS Code dengan ekstensi *Draw.io Integration*. Berkas berisi dua halaman:

1. **Alur Sistem POS** — dari buka aplikasi, login, buka shift, input pesanan
   (katalog/suara/meja), verifikasi stok, keranjang, tahan pesanan, pembayaran
   (tunai/non-tunai/split), simpan transaksi, tiket dapur, struk, refund, laporan,
   sampai tutup shift.
2. **Arsitektur File** — pembagian modul browser, server Node.js, berkas data, dan pengguna.

`docs/README.md` berisi penjelasan warna, cara membuka, dan versi teks **Mermaid** untuk
ditempel ke laporan.

## Struktur kode

| Lokasi | Tanggung jawab |
| --- | --- |
| `server.mjs` | Server HTTP, API, sesi staf, penyimpanan JSON, integrasi AI/TTS, dan migrasi data v1 → v2. |
| `office-store.mjs` | Logika operasional: pesanan/open bill, pembayaran, refund, dapur, meja, produk, pelanggan, supplier, restok, opname, kartu stok, shift, dan laporan. Dipakai server dan browser. |
| `model.mjs` | Katalog awal, kategori, meja, pengaturan awal, aturan transaksi, penomoran antrean, perhitungan total, dan pemahaman ucapan lokal. |
| `public/index.html`, `public/style.css` | Kerangka halaman dan sistem desain ChainPOS (sidebar, kartu, panel pesanan, bottom sheet, responsif). |
| `public/app.mjs` | Shell aplikasi: sidebar, topbar, router hash, navigasi mobile, dan auto-refresh. |
| `public/store.mjs` | State aplikasi, keranjang aktif, dan langganan perubahan. |
| `public/transport.mjs` | Jembatan ke server atau penyimpanan browser saat luring. |
| `public/ui.mjs` | Helper DOM, ikon SVG, toast, modal, dan format waktu. |
| `public/auth.mjs` | Login staf, buka/tutup shift, dan penjaga aksi terbatas. |
| `public/modals.mjs` | Dialog pembayaran/split, diskon, catatan, pelanggan, struk, dan detail pesanan. |
| `public/voice.mjs` | Pengenalan suara dan suara balasan Mbak Sari. |
| `public/views/` | Satu modul per halaman: `dashboard`, `kasir`, `dapur`, `meja`, `menu`, `pelanggan`, `stok`, `laporan`, `riwayat`, `pengaturan`. |
| `public/assets/` | Foto menu di `menu/` dan gambar QRIS merchant opsional di `qris.png`. |
| `docs/` | Dokumentasi diagram: `flowchart-warung-sari.drawio` (draw.io) dan `README.md` (penjelasan + versi Mermaid). |
| `public/pos.webmanifest`, `public/pos-sw.js`, `public/pos-icon.svg` | Manifest, service worker, dan ikon untuk pemasangan aplikasi (PWA). |

## API singkat

Semua endpoint di bawah `/api/`. Endpoint bertanda 🔒 butuh cookie sesi staf
(`POST /api/staff/login`).

| Endpoint | Kegunaan |
| --- | --- |
| `GET /info` | Info aplikasi dan status integrasi. |
| `POST /staff/login`, `POST /staff/logout` | Sesi staf. |
| `GET /state` | Katalog, stok, meja, shift, dan data sesuai peran. |
| `POST /ai/interpret` | Menafsirkan ucapan menjadi item pesanan. |
| `POST /cash/parse` | Mengubah “lima puluh ribu” menjadi 50000. |
| `POST /tts` | Suara ElevenLabs (opsional). |
| `POST /orders` | Membuat pesanan/open bill. |
| `PATCH /orders/:id` | Mengubah item, meja, pelanggan, diskon, atau catatan. |
| `POST /orders/:id/status` | Mengubah status pesanan. |
| 🔒 `POST /orders/:id/pay` | Membayar (tunai/QRIS/kartu, bisa split), mengurangi stok, memberi nomor antrean. |
| 🔒 `POST /orders/:id/void`, `POST /orders/:id/refund` | Membatalkan atau merefund pesanan. |
| 🔒 `POST /kitchen/:id` | Menandai tiket siap. |
| 🔒 `POST /tables`, `PATCH /tables/:id`, `DELETE /tables/:id` | Kelola meja. |
| 🔒 `POST /products`, `PATCH /products/:id`, `DELETE /products/:id` | Kelola menu. |
| 🔒 `POST /categories` | Tambah kategori. |
| 🔒 `POST /customers`, `POST /suppliers` | Data pelanggan dan supplier. |
| 🔒 `POST /purchases`, `POST /opnames` | Restok dan stok opname. |
| 🔒 `GET /stock/:id/card` | Kartu stok satu produk. |
| 🔒 `POST /shift/open`, `POST /shift/close` | Buka/tutup shift kasir. |
| 🔒 `GET /reports/sales?from&to` | Laporan penjualan dan pembelian. |
| 🔒 `GET /reports/shift` | Ringkasan shift yang sedang terbuka. |
| 🔒 `PATCH /settings` | Ubah profil warung, pajak, service, pembulatan, struk, dan poin. |
| 🔒 `GET /export` | Ekspor seluruh data operasional sebagai JSON. |

## Mode luring (demo)

Bila halaman dibuka tanpa server (misalnya dari berkas HTML statis), aplikasi otomatis
memakai `localStorage` sebagai penyimpanan. PIN demo adalah `1234`. Mode ini hanya untuk
mencoba; data tidak dibagi antar perangkat. Gunakan **Settings → Reset data demo** untuk
memulai dari awal.

## Mencadangkan data

Hentikan server lalu salin `warung-data.json` (atau berkas pada `DATA_FILE`). Jalankan
satu proses server untuk setiap berkas data. Data versi lama (v1) otomatis dimigrasikan
ke skema v2 saat server dimulai. Stok sebaiknya diubah lewat **Restok** atau
**Stok Opname**, bukan dengan mengedit berkas secara langsung.