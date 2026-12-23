# main — Perencanaan Bermain & Hangout

Aplikasi web statis bernuansa **formal namun colorful** untuk merencanakan jadwal bermain dan hangout. Cukup isi **nama**, **jadwal bermain**, dan **destinasi**, lalu semua agenda tersimpan otomatis di peramban (`localStorage`).

## Fitur Utama

- **Formulir Perencanaan Rapi**: input nama/peserta, tanggal & waktu bermain, destinasi/lokasi, 6 kategori berwarna, serta catatan/agenda opsional.
- **Dua Mode Tampilan**: beralih antara tampilan **Kartu** beraksen warna dan tampilan **Tabel** 6 kolom yang ringkas.
- **Statistik Otomatis**: ringkasan *Total Rencana*, *Akan Datang*, *Selesai*, dan *Destinasi Unik*.
- **Pencarian, Filter & Urutkan**: filter berdasarkan status atau kategori, cari nama/destinasi, serta urutkan jadwal terdekat hingga terbaru.
- **Salin & Cetak PDF**: salin ringkasan jadwal ke clipboard atau cetak/simpan sebagai PDF dengan layout cetak formal.
- **Penyimpanan Lokal**: data tersimpan otomatis di browser tanpa perlu backend.

## Cara Menjalankan

1. Unduh atau clone repository ini.
2. Buka file `index.html` langsung di Google Chrome atau browser modern lainnya.

## Struktur File

- `index.html` — struktur halaman dan formulir perencanaan
- `styles.css` — sistem desain formal colorful, responsif, dan print-friendly
- `app.js` — logika CRUD, validasi, filter, statistik, dan penyimpanan `localStorage`
