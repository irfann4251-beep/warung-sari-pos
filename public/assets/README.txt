Letakkan di folder ini:

- qris.png   — gambar QRIS merchant (opsional). Muncul di dialog pembayaran QRIS.
- menu/      — foto menu luring, misalnya menu/rendang.jpg (opsional).
- voice/     — klip suara Mbak Sari (opsional), dibuat lewat /alat-potong.
                Isinya manifest.json + berkas .wav. Tanpa folder ini, suara
                memakai TTS bawaan HP.

Foto menu dipakai otomatis lewat kolom `image` pada katalog di model.mjs.
Produk tanpa foto tetap memakai emoji. Setelah menambah atau mengganti gambar,
mulai ulang server agar perubahan terdeteksi.

Sumber foto dan lisensi tercatat di README.md bagian "Foto menu".