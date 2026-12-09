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
├── docs/
│   ├── diagrams.md                Sumber diagram Mermaid
│   └── images/                    Gambar SVG dari empat diagram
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

### Akses dari browser atau perangkat lain

Database SQLite berada di komputer/server yang menjalankan Node.js, bukan di Chrome, Edge, atau perangkat pengguna. Agar akun dan pesanan terlihat sama, semua browser harus membuka alamat aplikasi pada server yang sama. Untuk perangkat di Wi-Fi/LAN yang sama, buka `http://IP-KOMPUTER-SERVER:8000` (cari alamat IPv4 komputer server); pastikan firewall mengizinkan koneksi masuk pada port 8000. `127.0.0.1` atau `localhost` pada ponsel menunjuk ke ponsel itu sendiri, bukan komputer server. Untuk akses melalui internet, deploy aplikasi di satu server dengan HTTPS, penyimpanan persisten, dan `DATABASE_PATH` yang tetap. Menjalankan aplikasi di beberapa server atau folder database berbeda akan menghasilkan database berbeda.

## Diagram sistem

Empat diagram yang mengikuti struktur dan alur aplikasi saat ini tersedia di
[docs/diagrams.md](docs/diagrams.md). Diagram menggunakan Mermaid dan dapat
dirender di platform yang mendukung Mermaid:

- Use case: fitur yang digunakan Penumpang, Admin, dan Owner.
- Class: komponen MVC, entitas data, server, dan hubungan database.
- Activity: alur pemesanan dari masuk sampai tiket ditampilkan.
- Sequence: urutan komunikasi browser, API, dan SQLite saat memesan.

### Gambar diagram

![Use case My.Travel](docs/images/use-case.svg)

![Class diagram My.Travel](docs/images/class.svg)

![Activity diagram pemesanan](docs/images/activity.svg)

![Sequence diagram pemesanan](docs/images/sequence.svg)

Tautan **Lihat rute di Google Maps** membuka petunjuk arah berkendara dari
alamat jemput ke alamat tujuan yang diisi pengguna. Tautan ini tidak memerlukan
API key. Alamat tujuan diisi secara manual; pemilihan titik tujuan lewat peta
dan penggunaan GPS untuk tujuan bukan fitur aplikasi saat ini.

## Akun bawaan pengembangan
- Penumpang: 08111111111 / 123
- Admin: admin / admin
- Owner: owner / owner

Navigasi akun setelah masuk ditampilkan sebagai sidebar. Data aplikasi disimpan di SQLite melalui backend Node.js; browser tidak mengakses file database secara langsung. Server menerima koneksi jaringan pada semua antarmuka komputer yang menjalankannya. Akun dan data awal dibuat hanya saat database masih kosong. Sebelum deployment publik, autentikasi dan otorisasi backend harus ditambahkan: endpoint saat ini menyimpan state aplikasi penuh dan belum membatasi akses berdasarkan peran pengguna.

Pilih kursi menahannya selama 15 menit; kursi dilepas otomatis jika waktu habis atau pesanan tidak diselesaikan. Saat Admin membatalkan jadwal, jadwal tidak dapat dipesan kembali; tiket berstatus Lunas mendapat refund penuh yang dicatat otomatis sebagai menunggu transfer. Admin melakukan transfer di luar aplikasi lalu menandai refund sudah ditransfer pada detail pesanan. Karcis menampilkan QR berisi kode tiket dan dapat diunduh sebagai PNG. Tombol WhatsApp membuka chat ke nomor penjemputan dengan ringkasan tiket dan mengunduh gambar karcis untuk dilampirkan sebelum dikirim; pengiriman otomatis memerlukan integrasi WhatsApp Business API.

## Struktur database

- `users`: akun, peran, dan progres keanggotaan.
- `routes`, `vehicles`, `vehicle_seats`, `schedules`: rute, armada, kursi, dan keberangkatan.
- `tariffs`: tarif tiket, jemput, bagasi, dan paket.
- `bookings`, `booking_seats`, `booking_passengers`, `payments`: pemesanan dan rincian penumpang/pembayaran.
- `change_requests`: pembatalan dan perubahan jadwal yang tercatat.
- `fuel_expenses`: pengeluaran BBM per mobil.
