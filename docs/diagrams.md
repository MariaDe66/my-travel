# Diagram My.Travel

Diagram berikut menjelaskan fitur dan struktur aplikasi yang ada saat ini. Kode
diagram menggunakan Mermaid, sehingga dapat dibaca sebagai teks dan dirender di
platform yang mendukung Mermaid, seperti GitHub.

## Versi gambar (SVG)

![Use case My.Travel](images/use-case.svg)

![Class diagram My.Travel](images/class.svg)

![Activity diagram pemesanan](images/activity.svg)

![Sequence diagram pemesanan](images/sequence.svg)

## 1. Use case

```mermaid
flowchart LR
    passenger[Penumpang]
    admin[Admin]
    owner[Owner]

    subgraph app["Sistem My.Travel"]
        ucAccount([Daftar atau masuk])
        ucSearch([Cari jadwal])
        ucBooking([Pesan tiket dan pilih kursi])
        ucPay([Bayar dan kirim bukti transfer])
        ucCash([Bayar tunai])
        ucTicket([Lihat, unduh, dan bagikan tiket])
        ucChange([Ajukan pembatalan atau pindah jadwal])
        ucMap([Lihat rute di Google Maps])
        ucVerify([Verifikasi pembayaran])
        ucSchedule([Kelola jadwal dan gabung penumpang])
        ucRefund([Proses dan catat refund])
        ucTariff([Kelola tarif])
        ucReport([Lihat laporan operasional])
        ucFuel([Catat pengeluaran BBM])
    end

    passenger --> ucAccount
    passenger --> ucSearch
    passenger --> ucBooking
    passenger --> ucPay
    passenger --> ucCash
    passenger --> ucTicket
    passenger --> ucChange
    passenger --> ucMap

    admin --> ucVerify
    admin --> ucSchedule
    admin --> ucRefund
    admin --> ucTariff

    owner --> ucReport
    owner --> ucFuel
    owner --> ucTariff
```

Pembayaran tunai tersedia untuk anggota level Langganan. Pembayaran transfer
menunggu verifikasi Admin. Tautan rute membuka Google Maps dari alamat jemput
dan tujuan yang diisi pengguna.

## 2. Class diagram

```mermaid
classDiagram
    class Model {
        +DB
        +S
        +init()
        +save(holdToken)
        +calc(booking)
        +taken(scheduleKey)
        +mkOrder(booking, userId, method, status)
    }

    class View {
        +V
        +R(preserveScroll)
        +nav(page, state)
        +renderPages()
    }

    class Controller {
        +C
        +auth()
        +cari()
        +pilihJ(time)
        +seat(number)
        +kirim()
        +ajukan()
        +ap(orderId, action)
    }

    class Server {
        +getState()
        +putState()
        +getSeatHolds()
        +reserveSeats()
        +getTicketQr(code)
    }

    class User {
        +id
        +nama
        +hp
        +role
        +level
        +prog
    }

    class Route {
        +code
        +origin
        +destination
    }

    class Schedule {
        +routeCode
        +travelDate
        +departureTime
        +vehicleId
    }

    class Vehicle {
        +id
        +name
        +seatCapacity
    }

    class Booking {
        +id
        +code
        +status
        +total
        +pickupAddress
        +dropoffAddress
    }

    class BookingSeat {
        +seatNumber
        +reserved
    }

    class Passenger {
        +name
    }

    class Payment {
        +method
        +status
        +amount
        +proofData
    }

    class Tariff {
        +code
        +amount
    }

    class ChangeRequest {
        +requestType
        +reason
        +note
    }

    class FuelExpense {
        +expenseDate
        +vehicleId
        +amount
    }

    class SQLiteDatabase {
        +users
        +routes
        +schedules
        +bookings
        +payments
        +fuel_expenses
    }

    View --> Controller : event pengguna
    View --> Model : baca state dan hitung tampilan
    Controller --> Model : baca atau ubah state
    Model --> Server : HTTP API
    Server --> SQLiteDatabase : query dan transaksi

    User "1" --> "0..*" Booking : membuat
    Route "1" --> "0..*" Schedule : memiliki
    Vehicle "1" --> "0..*" Schedule : digunakan
    Schedule "1" --> "0..*" Booking : dipesan pada
    Booking "1" *-- "1..*" BookingSeat : mencakup
    BookingSeat "1" --> "1" Passenger : ditempati
    Booking "1" --> "0..1" Payment : dibayar dengan
    Booking "1" --> "0..*" ChangeRequest : perubahan
    Vehicle "1" --> "0..*" FuelExpense : biaya BBM
```

`Model`, `View`, dan `Controller` adalah pembagian kode di browser. Server
menyediakan API dan mengubah state aplikasi menjadi tabel-tabel SQLite. Pada
diagram, `BookingSeat` mewakili tabel penghubung `booking_seats`, sedangkan
`Passenger` mewakili data nama di `booking_passengers`.

## 3. Activity diagram pemesanan

```mermaid
flowchart TD
    start([Mulai]) --> login[Masuk atau daftar]
    login --> search[Isi rute, tanggal, dan jumlah penumpang]
    search --> searchAction[Controller memeriksa pengguna dan pencarian]
    searchAction --> schedules[Tampilkan jadwal dan kursi tersedia]
    schedules --> chooseSchedule[Pilih jadwal]
    chooseSchedule --> getSeats[Server mengembalikan kursi terisi atau ditahan]
    getSeats --> chooseSeats[Pilih kursi]
    chooseSeats --> reserve[Server memeriksa dan menahan kursi selama 15 menit]
    reserve --> available{Kursi masih tersedia?}
    available -- Tidak --> seatError[Tampilkan konflik, pilih kursi lain]
    seatError --> chooseSeats
    available -- Ya --> passengerData[Isi nama, nomor telepon, alamat jemput dan tujuan]
    passengerData --> fare[Model menghitung total tarif]
    fare --> validData{Data lengkap dan penahanan aktif?}
    validData -- Tidak --> correctData[Perbaiki data atau pilih kursi lagi]
    correctData --> passengerData
    validData -- Ya --> paymentMethod{Metode pembayaran}
    paymentMethod -- Transfer --> upload[Unggah bukti transfer]
    paymentMethod -- Tunai anggota Langganan --> cash[Konfirmasi bayar tunai]
    upload --> paymentReady{Bukti tersedia?}
    paymentReady -- Tidak --> upload
    paymentReady -- Ya --> create[Controller membuat pesanan]
    cash --> create
    create --> save[Model mengirim state ke server]
    save --> serverCheck{Revisi dan kursi valid?}
    serverCheck -- Tidak --> saveError[Tampilkan kesalahan, muat ulang atau pilih kursi]
    serverCheck -- Ya --> database[Simpan transaksi ke SQLite]
    database --> ticket[Tampilkan tiket dan status pembayaran]
    ticket --> finish([Selesai])
```

## 4. Sequence diagram pemesanan

```mermaid
sequenceDiagram
    actor Penumpang
    participant View
    participant Controller
    participant Model
    participant Server
    participant SQLite

    Penumpang->>View: Cari jadwal
    View->>Controller: C.cari()
    Controller->>Model: Baca state pengguna dan pencarian
    Model-->>Controller: Pengguna masuk dan parameter pencarian
    Controller->>View: Tampilkan jadwal (R())
    View-->>Penumpang: Daftar jadwal

    Penumpang->>View: Pilih jadwal
    View->>Controller: C.pilihJ(waktu)
    Controller->>Server: GET /api/seat-holds
    Server->>SQLite: Baca kursi terpesan
    SQLite-->>Server: Daftar kursi
    Server-->>Controller: Kursi tersedia/terpakai
    Controller->>View: Tampilkan kursi (R())
    View-->>Penumpang: Form pilih kursi

    Penumpang->>View: Pilih nomor kursi
    View->>Controller: C.seat(nomor)
    Controller->>Server: POST /api/seat-holds
    Server->>Server: Validasi ketersediaan dan buat penahanan 15 menit
    Server-->>Controller: Kursi ditahan atau konflik
    Controller->>View: Perbarui pilihan kursi
    View-->>Penumpang: Form data penumpang

    Penumpang->>View: Isi data lalu minta rincian
    View->>Controller: C.rincian()
    Controller->>Controller: Validasi data dan waktu penahanan kursi
    Controller->>View: Buka halaman pembayaran (nav)
    View->>Model: calc(booking)
    Model-->>View: Rincian dan total tarif
    View-->>Penumpang: Tampilkan rincian dan metode pembayaran

    Penumpang->>View: Kirim pembayaran
    View->>Controller: C.kirim()
    Controller->>Model: mkOrder(...)
    Model-->>Controller: Pesanan baru
    Controller->>Model: save(holdToken)
    Model->>Server: PUT /api/state (revision, state, holdToken)
    Server->>Server: Validasi revisi dan penahanan kursi
    Server->>SQLite: Simpan state dalam transaksi
    SQLite-->>Server: Commit berhasil
    Server-->>Model: Revision baru
    Model-->>Controller: Penyimpanan berhasil
    Controller->>View: Buka halaman tiket (R())
    View-->>Penumpang: Tampilkan tiket dan status pembayaran
```
