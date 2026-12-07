# My.Travel

Website travel antarkota Bojonegoro - Surabaya (HTML, CSS, JavaScript, arsitektur MVC).

## Struktur
```
my-travel/
├── index.html                     Kerangka halaman
├── css/style.css                  Tampilan
├── database.sql                   Skema SQLite
├── server.js                      API dan server Node.js
├── package.json                   Perintah npm dan versi Node.js
├── js/
│   ├── config.js                  Konfigurasi dan fungsi bantu
│   ├── models/model.js            MODEL: data dan aturan bisnis
│   ├── views/view.js              VIEW: halaman
│   ├── controllers/controller.js  CONTROLLER: aksi pengguna
│   └── main.js                    Titik awal
└── assets/                        Logo dan ikon
```

## Menjalankan aplikasi dengan SQLite

Gunakan Node.js versi 22.5 atau lebih baru. SQLite sudah tersedia melalui modul bawaan Node.js, jadi tidak perlu database server atau paket tambahan. Jalankan:

```powershell
npm install
npm start
```

Buka <http://127.0.0.1:8000>. File database dibuat otomatis di `data/my-travel.sqlite3`; skema dan data referensi dibuat saat server pertama kali mulai. Lokasi file dapat diubah lewat variabel lingkungan `DATABASE_PATH`. Jangan membuka `index.html` langsung karena aplikasi memakai API database.

Tautan **Lihat rute di Google Maps** membuka petunjuk arah berkendara dari alamat jemput ke alamat tujuan. Tautan ini langsung memakai Google Maps dan tidak memerlukan API key. Untuk memilih titik tujuan dengan mengeklik peta interaktif di formulir pemesanan, atur `GOOGLE_MAPS_API_KEY` di environment server sebelum menjalankan `npm start`. Aktifkan Maps JavaScript API dan Geocoding API di Google Cloud, serta batasi key dengan HTTP referrer aplikasi (misalnya `http://127.0.0.1:8000/*` dan `http://localhost:8000/*`). Di Command Prompt, buka folder proyek lalu jalankan perintah berikut di jendela yang sama:

```cmd
set GOOGLE_MAPS_API_KEY=API_KEY_ANDA
npm start
```

Klik **Pilih titik di Google Maps**, lalu klik lokasi tujuan; alamat dan koordinat akan terisi otomatis. Jangan commit API key ke source code.

Jika peta menampilkan **“This page didn't load Google Maps correctly”** atau `InvalidKeyMapError`, Google menolak API key yang diberikan. Pastikan key valid dan berasal dari project yang sama dengan Maps JavaScript API dan Geocoding API yang aktif, billing Google Cloud aktif, serta HTTP referrer untuk alamat aplikasi diizinkan. Pesan detail juga akan ditampilkan di panel pemilih peta.

## Akun bawaan pengembangan
- Penumpang: 08111111111 / 123
- Admin: admin / admin
- Owner: owner / owner

Navigasi akun setelah masuk ditampilkan sebagai sidebar. Data aplikasi disimpan di SQLite melalui backend Node.js; browser tidak mengakses file database secara langsung. Server mendengarkan di komputer lokal (`127.0.0.1`) dan membuat akun serta data awal ini hanya saat database masih kosong. Sebelum deployment publik, autentikasi dan otorisasi backend harus ditambahkan: endpoint saat ini menyimpan state aplikasi penuh dan belum membatasi akses berdasarkan peran pengguna.

Pilih kursi menahannya selama 15 menit; kursi dilepas otomatis jika waktu habis atau pesanan tidak diselesaikan. Saat Admin membatalkan jadwal, jadwal tidak dapat dipesan kembali; tiket berstatus Lunas mendapat refund penuh yang dicatat otomatis sebagai menunggu transfer. Admin melakukan transfer di luar aplikasi lalu menandai refund sudah ditransfer pada detail pesanan. Karcis menampilkan QR berisi kode tiket dan dapat diunduh sebagai PNG. Tombol WhatsApp membuka chat ke nomor penjemputan dengan ringkasan tiket dan mengunduh gambar karcis untuk dilampirkan sebelum dikirim; pengiriman otomatis memerlukan integrasi WhatsApp Business API.

## Struktur database

- `users`: akun, peran, dan progres keanggotaan.
- `routes`, `vehicles`, `vehicle_seats`, `schedules`: rute, armada, kursi, dan keberangkatan.
- `tariffs`: tarif tiket, jemput, bagasi, dan paket.
- `bookings`, `booking_seats`, `booking_passengers`, `payments`: pemesanan dan rincian penumpang/pembayaran.
- `change_requests`: pembatalan dan perubahan jadwal yang tercatat.
- `fuel_expenses`: pengeluaran BBM per mobil.
