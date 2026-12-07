PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS routes (
    code TEXT PRIMARY KEY,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    seat_capacity INTEGER NOT NULL CHECK (seat_capacity > 0)
);

CREATE TABLE IF NOT EXISTS vehicle_seats (
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
    seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 14),
    seat_type TEXT NOT NULL CHECK (seat_type IN ('front', 'regular')),
    PRIMARY KEY (vehicle_id, seat_number)
);

CREATE TABLE IF NOT EXISTS tariffs (
    code TEXT PRIMARY KEY,
    amount INTEGER NOT NULL CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS users (
    id REAL PRIMARY KEY,
    name TEXT NOT NULL,
    phone_or_email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('p', 'a', 'o')),
    member_level TEXT NOT NULL DEFAULT 'Biasa'
        CHECK (member_level IN ('Biasa', 'Langganan')),
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 5),
    newly_upgraded INTEGER NOT NULL DEFAULT 0 CHECK (newly_upgraded IN (0, 1))
);

CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    route_code TEXT NOT NULL REFERENCES routes(code),
    travel_date TEXT NOT NULL,
    departure_time TEXT NOT NULL,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
    UNIQUE (route_code, travel_date, departure_time)
);

CREATE TABLE IF NOT EXISTS bookings (
    id REAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    user_id REAL REFERENCES users(id) ON DELETE SET NULL,
    schedule_id INTEGER NOT NULL REFERENCES schedules(id),
    status TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0),
    child_count INTEGER NOT NULL DEFAULT 0 CHECK (child_count >= 0),
    out_of_city_pickup INTEGER NOT NULL DEFAULT 0 CHECK (out_of_city_pickup IN (0, 1)),
    baggage_kg REAL NOT NULL DEFAULT 0 CHECK (baggage_kg >= 0),
    package_count INTEGER NOT NULL DEFAULT 0 CHECK (package_count >= 0),
    pickup_phone TEXT NOT NULL DEFAULT '',
    pickup_address TEXT NOT NULL DEFAULT '',
    dropoff_address TEXT NOT NULL DEFAULT '',
    pickup_latitude REAL,
    pickup_longitude REAL,
    dropoff_latitude REAL,
    dropoff_longitude REAL,
    pickup_landmark TEXT NOT NULL DEFAULT '',
    dropoff_landmark TEXT NOT NULL DEFAULT '',
    fare_rows_json TEXT NOT NULL DEFAULT '[]',
    refund_amount INTEGER,
    cancellation_reason TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    extra_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS booking_seats (
    booking_id REAL NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    schedule_id INTEGER NOT NULL REFERENCES schedules(id),
    seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 14),
    reserved INTEGER NOT NULL DEFAULT 1 CHECK (reserved IN (0, 1)),
    PRIMARY KEY (booking_id, seat_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_schedule_seat
    ON booking_seats(schedule_id, seat_number)
    WHERE reserved = 1;

CREATE TABLE IF NOT EXISTS booking_passengers (
    booking_id REAL NOT NULL,
    seat_number INTEGER NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (booking_id, seat_number),
    FOREIGN KEY (booking_id, seat_number)
        REFERENCES booking_seats(booking_id, seat_number) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
    booking_id REAL PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    method TEXT NOT NULL,
    status TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount >= 0),
    proof_data_url TEXT
);

CREATE TABLE IF NOT EXISTS change_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id REAL NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    request_type TEXT NOT NULL CHECK (request_type IN ('cancellation', 'reschedule')),
    reason TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fuel_expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_date TEXT NOT NULL,
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
    amount INTEGER NOT NULL CHECK (amount > 0)
);

CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO routes (code, origin, destination)
VALUES ('BS', 'Bojonegoro', 'Surabaya'), ('SB', 'Surabaya', 'Bojonegoro');

INSERT OR IGNORE INTO vehicles (id, name, seat_capacity)
VALUES (1, 'Mobil 1', 14), (2, 'Mobil 2', 14), (3, 'Mobil 3', 14),
       (4, 'Mobil 4', 14), (5, 'Mobil 5', 14);

WITH RECURSIVE seats(seat_number) AS (
    SELECT 1
    UNION ALL
    SELECT seat_number + 1 FROM seats WHERE seat_number < 14
)
INSERT OR IGNORE INTO vehicle_seats (vehicle_id, seat_number, seat_type)
SELECT vehicles.id, seats.seat_number,
       CASE WHEN seats.seat_number = 1 THEN 'front' ELSE 'regular' END
FROM vehicles CROSS JOIN seats;

INSERT OR IGNORE INTO tariffs (code, amount)
VALUES ('reg', 120000), ('depan', 140000), ('jemput', 20000),
       ('bagasi', 5000), ('paket', 25000);

INSERT OR IGNORE INTO app_meta (key, value) VALUES ('sequence', '0');
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('revision', '0');
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('cancelled_schedules', '[]');
