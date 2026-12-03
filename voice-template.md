# Kalimat template untuk rekaman ulang (15 baris)

Tujuan: menghilangkan sisa suara "tersendat" yang berasal dari **intonasi**, bukan
dari jeda. Setiap kata yang direkam sendiri-sendiri selalu menutup dengan nada
turun, jadi saat disambung terdengar seperti dibacakan satu per satu.

Cara mengatasinya: kalimat dipotong **hanya di batas kalimat**, bukan di tengah
kalimat. Di batas kalimat, jeda 250 ms justru terdengar wajar.

## Cara rekam

**Cukup satu kali rekam, satu file.** Bukan satu kata satu file — justru itu yang
sekarang jadi masalah.

Cara termudah:

1. Buka ElevenLabs, pakai **voice dan setting yang sama** dengan rekaman sebelumnya.
2. Tempel isi `voice-template-sebaris.txt` — **satu baris panjang, jangan di-Enter**.
   Tanda `...` di situ adalah perintah jeda; jangan dihapus.
3. Hasilkan satu kali, unduh satu WAV, taruh di folder `Download`.
4. Beri tahu saya — saya yang memotong jadi 15 klip dan memasangnya.

Kenapa satu baris? Kotak teks ElevenLabs kadang berhenti membaca saat teksnya
berbaris ke bawah (dianggap paragraf kosong). Satu paragraf panjang selalu terbaca.

Kalau ElevenLabs tetap tidak mau membaca `...`, pakai `voice-template.txt`
(15 hasil rekaman terpisah). Itu alternatif terakhir, bukan yang dianjurkan.

## Daftar baris

| No | ID baru | Teks | Menggantikan | Alasan |
| --- | --- | --- | --- | --- |
| 1 | `tpl-siap` | Siap, Kak. | `jadi` | Pembuka kalimat utuh, tidak lagi "Jadi" yang menggantung. |
| 2 | `tpl-totalnya` | Totalnya | `ya-kak-total` | Pengantar angka; diucapkan utuh sebelum angka. |
| 3 | `tpl-rupiah` | rupiah. | bagian `rupiah-tambah` | Penutup angka dengan nada akhir yang wajar. |
| 4 | `tpl-tambah` | Mau tambah lagi? | bagian `rupiah-tambah` | Kalimat tanya utuh, intonasi naik di akhir. |
| 5 | `tpl-habis` | Stoknya habis, Kak. Mau pilih menu lain? | `stok` + `habis` | Dua klip jadi satu tarikan napas. |
| 6 | `tpl-tinggal` | Stoknya tinggal | `stok` + `tinggal` | Sisa satu sambungan saja sebelum angka; nama menu tetap diucapkan lebih dulu. |
| 7 | `tpl-puluh-2` | dua puluh | `dua` + `puluh` | Angka puluhan utuh, tidak "dua … puluh". |
| 8 | `tpl-puluh-3` | tiga puluh | `tiga` + `puluh` | idem |
| 9 | `tpl-puluh-4` | empat puluh | `empat` + `puluh` | idem |
| 10 | `tpl-puluh-5` | lima puluh | `lima` + `puluh` | idem |
| 11 | `tpl-puluh-6` | enam puluh | `enam` + `puluh` | idem |
| 12 | `tpl-puluh-7` | tujuh puluh | `tujuh` + `puluh` | idem |
| 13 | `tpl-puluh-8` | delapan puluh | `delapan` + `puluh` | idem |
| 14 | `tpl-puluh-9` | sembilan puluh | `sembilan` + `puluh` | idem |

Baris 7–14 opsional tapi sangat dianjurkan: itu bagian yang paling terasa
patah-patah saat menyebut total ("tiga … puluh … enam … ribu").

Tidak perlu direkam ulang (sudah berupa kalimat utuh):
`bayar`, `tidak-paham`, `menu-tidak-ada`, semua nama menu, dan angka satuan.

## Kalimat yang akan terdengar setelah dipasang

Pesanan baru:

> **Siap, Kak.** _(250 ms)_ **Rendang Daging, dua.** _(280 ms)_
> **Totalnya tiga puluh enam ribu rupiah.** _(250 ms)_ **Mau tambah lagi?**

Stok menipis:

> **Rendang Daging, stoknya tinggal dua porsi, Kak. Mau ambil sisanya?**

Stok habis:

> **Stoknya habis, Kak. Mau pilih menu lain?**

## Rencana sambungan (setelah rekaman masuk)

| Bagian | Klip | Jeda sesudahnya |
| --- | --- | --- |
| pembuka | `tpl-siap` | 250 ms |
| item | `{menu}` + `{angka}` | 280 ms (120 ms antar item) |
| total | `tpl-totalnya` + `{angka}` + `tpl-rupiah` | 250 ms |
| penutup | `tpl-tambah` | — |

Angka memakai `tpl-puluh-*` bila ada, dan tetap 0 ms antar kata di dalam angka
supaya tidak terbaca seperti daftar.
