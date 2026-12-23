# main — Perencanaan Bermain & Hangout

Aplikasi web bernuansa **formal namun colorful** untuk merencanakan jadwal bermain dan hangout. Cukup isi **nama**, **jadwal bermain**, dan **destinasi**, lalu seluruh data tersimpan secara permanen di **Neon Postgres** melalui API serverless di Vercel.

## Fitur Utama

- **Database Cloud (Neon Postgres)**: semua data jadwal disimpan di Postgres (`api/plans.js` dengan `@neondatabase/serverless`) — tersinkron di semua perangkat.
- **Formulir Perencanaan Rapi**: input nama/peserta, tanggal & waktu bermain, destinasi/lokasi, 6 kategori berwarna, serta catatan/agenda opsional.
- **Dua Mode Tampilan**: beralih antara tampilan **Kartu** beraksen warna dan tampilan **Tabel** 6 kolom yang ringkas.
- **Statistik Otomatis**: ringkasan *Total Rencana*, *Akan Datang*, *Selesai*, dan *Destinasi Unik*.
- **Pencarian, Filter & Urutkan**: filter berdasarkan status atau kategori, cari nama/destinasi, serta urutkan jadwal terdekat hingga terbaru.
- **Salin & Cetak PDF**: salin ringkasan jadwal ke clipboard atau cetak/simpan sebagai PDF dengan layout cetak formal.

## API Endpoints (`/api/plans`)

- `GET /api/plans` — mengambil semua jadwal dari Postgres (otomatis membuat tabel & data contoh pada inisialisasi pertama).
- `POST /api/plans` — menambahkan jadwal baru, atau aksi `{ "action": "seed" }` / `{ "action": "clearDone" }`.
- `PATCH /api/plans?id=<id>` — memperbarui detail jadwal atau status selesai.
- `DELETE /api/plans?id=<id>` — menghapus jadwal berdasarkan ID.

## Struktur File

- `api/plans.js` — Vercel Function (Node.js) untuk CRUD ke Neon Postgres
- `package.json` — dependensi `@neondatabase/serverless` dan `@vercel/functions`
- `index.html` — struktur halaman dan formulir perencanaan
- `styles.css` — sistem desain formal colorful, responsif, dan print-friendly
- `app.js` — integrasi frontend dengan `/api/plans`
