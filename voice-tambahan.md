# Rekaman tambahan: tanya menu & pembayaran — SUDAH TERPASANG

Sumber: `Download/voice tambahan.mp3` (satu take, 23,6 detik).
Dipisah per kalimat, tiap klip 22050 Hz mono, tepi sunyi dipangkas.

Isi rekaman sudah dicek ulang dengan pengenal suara, jadi teks di bawah ini
adalah kalimat yang benar-benar diucapkan (bukan perkiraan).

| Potongan | ID | Teks | Durasi | Dipakai saat |
| --- | --- | --- | --- | --- |
| 1 | `tpl-menu` | Menu yang tersedia hari ini | 1,8 s | Pembuka jawaban daftar menu |
| 2 | `tpl-menu-tanya` | Mau pesan yang mana, Kak? | 1,3 s | Penutup jawaban daftar menu |
| 3 | `tpl-tunai` | Baik, bayar pakai tunai, ya. | 2,0 s | Metode tunai dipilih |
| 4 | `tpl-qris` | Baik, bayar pakai QRIS, ya Kak. Silakan pindai kodenya. | 3,6 s | Metode QRIS dipilih |
| 5 | `tpl-kartu` | Baik, bayar pakai kartu, ya. | 1,9 s | Metode kartu dipilih |
| 6 | `tpl-edc` | Baik, bayar pakai EDC, ya. | 2,0 s | Metode EDC dipilih |
| 7 | `tpl-uang-pas` | Uangnya pas, ya. | 1,3 s | Nominal sama dengan total |
| 8 | `tpl-kembali` | Kembaliannya | 0,9 s | Sebelum menyebut kembalian |
| 9 | `tpl-kurang` | Maaf, Kak. Uangnya masih kurang | 2,5 s | Uang belum cukup |
| 10 | `tpl-lunas` | Transaksi selesai, terima kasih. | 2,0 s | Struk muncul, sebelum salam penutup |

Catatan: potongan 4 memuat dua kalimat sekaligus ("Baik, bayar pakai QRIS, ya
Kak." + "Silakan pindai kodenya"), jadi tetap satu klip. Potongan "Maaf" dan
"Silakan pindai kodenya" yang berdiri sendiri ikut digabung ke tetangganya
supaya tidak ada klip yatim.

## Sudah terpasang juga (tidak perlu direkam)

- `salam-datang` ← `Download/selamat datang.mp3` (12,2 s) — diputar saat mic pertama kali ditekan.
- `salam-penutup` ← `Download/Salam penutup.mp3` (6,3 s) — diputar setelah `tpl-lunas` di struk.

## Aturan suara pembayaran

1. Metode dipilih (tombol atau ucapan) → `tpl-tunai` / `tpl-qris` / `tpl-kartu` / `tpl-edc`.
2. Nominal yang diucapkan selalu dipakai apa adanya; kata "pas" tidak menimpa nominal.
3. Nominal = total → `tpl-uang-pas`. Lebih → `tpl-kembali` + kembalian. Kurang → `tpl-kurang` + selisih.
4. "Proses" → struk muncul: `tpl-lunas` lalu `salam-penutup`.

## Cek hasil

Buka `/cek-hasil.html` — 10 klip terpasang, berlabel dan berdurasi.

## Cara memotong ulang

Batas sunyi pada `voice tambahan.mp3` (detik):

```
0,00–1,89   menu
2,51–3,77   tanya
4,20–6,18   tunai
6,60–10,16  qris (dua kalimat)
10,79–12,68 kartu
13,13–15,13 edc
15,53–16,83 uang pas
17,22–18,09 kembalian
18,53–21,02 kurang ("Maaf" + kalimat)
21,46–23,42 lunas
```
