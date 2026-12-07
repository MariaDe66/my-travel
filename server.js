const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const { DatabaseSync } = require("node:sqlite");
const QRCode = require("qrcode");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8000);
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || "";
const DATABASE_PATH = path.resolve(
  process.env.DATABASE_PATH || path.join(ROOT, "data", "my-travel.sqlite3"),
);
const ROUTE_TIMES = {
  BS: ["04.00", "07.00", "10.00", "13.00", "16.00"],
  SB: ["07.00", "10.00", "13.00", "16.00", "19.00"],
};
const TARIFF_CODES = ["reg", "depan", "jemput", "bagasi", "paket"];
const SEAT_HOLD_DURATION_MS = 15 * 60 * 1000;
const seatHolds = new Map();
const BOOKING_FIELDS = new Set([
  "anak", "luar", "berat", "kardus", "hp", "alamatA", "alamatB",
  "latA", "lngA", "latB", "lngB", "patokanA", "patokanB", "rows",
  "refund", "alasan", "note",
]);
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
};

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > 12_000_000) {
        reject(new Error("Ukuran data terlalu besar."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Format JSON tidak valid."));
      }
    });
    request.on("error", reject);
  });
}

function initializeDatabase() {
  fsSync.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });
  const database = new DatabaseSync(DATABASE_PATH);
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  database.exec(fsSync.readFileSync(path.join(ROOT, "database.sql"), "utf8"));
  return database;
}

const database = initializeDatabase();

function stateFromDatabase() {
  const users = database.prepare("SELECT * FROM users ORDER BY id").all().map((row) => ({
    id: row.id,
    nama: row.name,
    hp: row.phone_or_email,
    pw: row.password_hash,
    role: row.role,
    level: row.member_level,
    prog: row.progress,
    baru: Boolean(row.newly_upgraded),
  }));
  const tariffs = Object.fromEntries(
    database.prepare("SELECT code, amount FROM tariffs").all()
      .map((row) => [row.code, row.amount]),
  );
  const payments = new Map(
    database.prepare("SELECT * FROM payments").all().map((row) => [row.booking_id, row]),
  );
  const seatsByBooking = new Map();
  for (const row of database.prepare(
    "SELECT booking_id, seat_number FROM booking_seats ORDER BY seat_number",
  ).all()) {
    const seats = seatsByBooking.get(row.booking_id) || [];
    seats.push(row.seat_number);
    seatsByBooking.set(row.booking_id, seats);
  }
  const passengersByBooking = new Map();
  for (const row of database.prepare(
    "SELECT booking_id, seat_number, name FROM booking_passengers ORDER BY seat_number",
  ).all()) {
    const passengers = passengersByBooking.get(row.booking_id) || new Map();
    passengers.set(row.seat_number, row.name);
    passengersByBooking.set(row.booking_id, passengers);
  }
  const orders = database.prepare(`
    SELECT bookings.*, schedules.route_code, schedules.travel_date,
           schedules.departure_time, schedules.vehicle_id
    FROM bookings
    JOIN schedules ON schedules.id = bookings.schedule_id
    ORDER BY bookings.rowid
  `).all().map((row) => {
    const seats = seatsByBooking.get(row.id) || [];
    const payment = payments.get(row.id);
    const order = {
      ...JSON.parse(row.extra_json),
      id: row.id,
      uid: row.user_id ?? 0,
      route: row.route_code,
      date: row.travel_date,
      time: row.departure_time,
      car: row.vehicle_id,
      key: row.route_code + row.travel_date + row.departure_time,
      status: row.status,
      total: row.total,
      anak: row.child_count,
      luar: Boolean(row.out_of_city_pickup),
      berat: row.baggage_kg,
      kardus: row.package_count,
      hp: row.pickup_phone,
      alamatA: row.pickup_address,
      alamatB: row.dropoff_address,
      latA: row.pickup_latitude,
      lngA: row.pickup_longitude,
      latB: row.dropoff_latitude,
      lngB: row.dropoff_longitude,
      patokanA: row.pickup_landmark,
      patokanB: row.dropoff_landmark,
      rows: JSON.parse(row.fare_rows_json),
      refund: row.refund_amount ?? undefined,
      alasan: row.cancellation_reason,
      note: row.note,
      seats,
      names: seats.map((seat) => passengersByBooking.get(row.id)?.get(seat) || ""),
      metode: payment?.method || "",
    };
    if (payment?.proof_data_url != null) order.bukti = payment.proof_data_url;
    return order;
  });
  const bbm = database.prepare(
    "SELECT expense_date, vehicle_id, amount FROM fuel_expenses ORDER BY id",
  ).all().map((row) => ({
    date: row.expense_date,
    mobil: row.vehicle_id,
    nominal: row.amount,
  }));
  const meta = Object.fromEntries(
    database.prepare("SELECT key, value FROM app_meta").all()
      .map((row) => [row.key, row.value]),
  );
  return {
    tarif: tariffs,
    users,
    orders,
    bbm,
    cancelledSchedules: JSON.parse(meta.cancelled_schedules || "[]"),
    seq: Number(meta.sequence || 0),
    revision: Number(meta.revision || 0),
  };
}

function writeState(state, expectedRevision, holdToken) {
  if (!state || !Array.isArray(state.users) || !Array.isArray(state.orders)
      || !Array.isArray(state.bbm) || !state.tarif || typeof state.tarif !== "object"
      || (state.cancelledSchedules != null && !Array.isArray(state.cancelledSchedules))) {
    throw new Error("Format data aplikasi tidak valid.");
  }

  const cancelledSchedules = new Set(state.cancelledSchedules || []);
  database.exec("BEGIN IMMEDIATE");
  try {
    const currentRevision = Number(database.prepare(
      "SELECT value FROM app_meta WHERE key = 'revision'",
    ).get()?.value);
    if (currentRevision !== expectedRevision) {
      const error = new Error("Data berubah di sesi lain. Muat ulang halaman sebelum melanjutkan.");
      error.status = 409;
      throw error;
    }

    for (const order of state.orders) {
      const key = order.route + order.date + order.time;
      if (!["Dibatalkan", "Selesai"].includes(order.status) && cancelledSchedules.has(key)) {
        const error = new Error("Jadwal ini sudah dibatalkan dan tidak dapat dipesan.");
        error.status = 409;
        throw error;
      }
    }

    const existingBookings = new Set(
      database.prepare("SELECT id FROM bookings").all().map((row) => row.id),
    );
    const existingUserCount = Number(database.prepare(
      "SELECT COUNT(*) AS count FROM users",
    ).get().count);
    if (existingUserCount > 0) {
      cleanExpiredSeatHolds();
      for (const order of state.orders) {
        if (existingBookings.has(order.id) || order.status === "Dibatalkan"
            || !order.seats?.length) continue;
        const hold = seatHolds.get(holdToken);
        const key = `${order.route}|${order.date}|${order.time}`;
        const seats = new Set(order.seats.map(Number));
        if (!hold || hold.expiresAt <= Date.now() || hold.scheduleKey !== key
            || seats.size !== order.seats.length
            || seats.size !== hold.seats.size
            || [...seats].some((seat) => !hold.seats.has(seat))) {
          const error = new Error("Waktu penahanan kursi berakhir atau kursi sudah berubah. Pilih kursi kembali.");
          error.status = 409;
          throw error;
        }
      }
    }

    database.exec(`
      DELETE FROM change_requests;
      DELETE FROM payments;
      DELETE FROM booking_passengers;
      DELETE FROM booking_seats;
      DELETE FROM bookings;
      DELETE FROM schedules;
      DELETE FROM fuel_expenses;
      DELETE FROM users;
    `);

    const insertUser = database.prepare(`
      INSERT INTO users
        (id, name, phone_or_email, password_hash, role, member_level, progress, newly_upgraded)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const user of state.users) {
      insertUser.run(
        user.id, user.nama, user.hp, user.pw, user.role, user.level || "Biasa",
        user.prog || 0, Number(Boolean(user.baru)),
      );
    }

    const saveTariff = database.prepare(`
      INSERT INTO tariffs (code, amount) VALUES (?, ?)
      ON CONFLICT(code) DO UPDATE SET amount = excluded.amount
    `);
    for (const code of TARIFF_CODES) {
      saveTariff.run(code, Math.max(0, Math.trunc(Number(state.tarif[code]) || 0)));
    }

    const scheduleIds = new Map();
    const userIds = new Set(state.users.map((user) => user.id));
    const knownFields = new Set([
      "id", "uid", "route", "date", "time", "car", "key", "status",
      "total", "metode", "bukti", "seats", "names",
      ...BOOKING_FIELDS,
    ]);
    const insertSchedule = database.prepare(`
      INSERT INTO schedules (route_code, travel_date, departure_time, vehicle_id)
      VALUES (?, ?, ?, ?)
    `);
    const insertBooking = database.prepare(`
      INSERT INTO bookings
        (id, code, user_id, schedule_id, status, total, child_count,
         out_of_city_pickup, baggage_kg, package_count, pickup_phone,
         pickup_address, dropoff_address, pickup_latitude, pickup_longitude,
         dropoff_latitude, dropoff_longitude, pickup_landmark, dropoff_landmark,
         fare_rows_json, refund_amount, cancellation_reason, note, extra_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPayment = database.prepare(`
      INSERT INTO payments (booking_id, method, status, amount, proof_data_url)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertSeat = database.prepare(`
      INSERT INTO booking_seats (booking_id, schedule_id, seat_number, reserved)
      VALUES (?, ?, ?, ?)
    `);
    const insertPassenger = database.prepare(`
      INSERT INTO booking_passengers (booking_id, seat_number, name)
      VALUES (?, ?, ?)
    `);
    const insertChange = database.prepare(`
      INSERT INTO change_requests (booking_id, request_type, reason, note)
      VALUES (?, ?, ?, ?)
    `);

    for (const order of state.orders) {
      if (!ROUTE_TIMES[order.route]?.includes(order.time)) {
        throw new Error("Rute atau jam keberangkatan tidak dikenal.");
      }
      const scheduleKey = order.route + order.date + order.time;
      let scheduleId = scheduleIds.get(scheduleKey);
      if (!scheduleId) {
        const vehicleId = Number(order.car || ROUTE_TIMES[order.route].indexOf(order.time) + 1);
        if (!Number.isInteger(vehicleId) || vehicleId < 1 || vehicleId > 5) {
          throw new Error("Nomor mobil harus antara 1 dan 5.");
        }
        scheduleId = Number(insertSchedule.run(
          order.route, order.date, order.time, vehicleId,
        ).lastInsertRowid);
        scheduleIds.set(scheduleKey, scheduleId);
      }

      const extra = Object.fromEntries(
        Object.entries(order).filter(([key]) => !knownFields.has(key)),
      );
      const uid = userIds.has(order.uid) ? order.uid : null;
      insertBooking.run(
        order.id, order.code, uid, scheduleId, order.status, Math.trunc(order.total || 0),
        Math.trunc(order.anak || 0), Number(Boolean(order.luar)), Number(order.berat || 0),
        Math.trunc(order.kardus || 0), order.hp || "", order.alamatA || "",
        order.alamatB || "", order.latA ?? null, order.lngA ?? null,
        order.latB ?? null, order.lngB ?? null, order.patokanA || "",
        order.patokanB || "", JSON.stringify(order.rows || []),
        order.refund == null ? null : Math.trunc(order.refund),
        order.alasan || "", order.note || "", JSON.stringify(extra),
      );
      insertPayment.run(
        order.id, order.metode || "", order.status, Math.trunc(order.total || 0),
        order.bukti || null,
      );

      const seats = order.seats || [];
      const names = order.names || [];
      for (let index = 0; index < seats.length; index += 1) {
        const seatNumber = Number(seats[index]);
        insertSeat.run(order.id, scheduleId, seatNumber, Number(order.status !== "Dibatalkan"));
        insertPassenger.run(order.id, seatNumber, names[index] || "");
      }
      if (order.alasan) insertChange.run(order.id, "cancellation", order.alasan, "");
      if (order.note) insertChange.run(order.id, "reschedule", "", order.note);
    }

    const insertFuel = database.prepare(`
      INSERT INTO fuel_expenses (expense_date, vehicle_id, amount) VALUES (?, ?, ?)
    `);
    for (const expense of state.bbm) {
      const vehicleId = Number(expense.mobil);
      const amount = Math.trunc(Number(expense.nominal));
      if (!Number.isInteger(vehicleId) || vehicleId < 1 || vehicleId > 5 || amount <= 0) {
        throw new Error("Data pengeluaran BBM tidak valid.");
      }
      insertFuel.run(expense.date, vehicleId, amount);
    }

    const newRevision = currentRevision + 1;
    const saveMeta = database.prepare("UPDATE app_meta SET value = ? WHERE key = ?");
    saveMeta.run(String(Math.trunc(state.seq || 0)), "sequence");
    saveMeta.run(String(newRevision), "revision");
    saveMeta.run(JSON.stringify([...cancelledSchedules]), "cancelled_schedules");
    database.exec("COMMIT");
    if (holdToken) seatHolds.delete(holdToken);
    return newRevision;
  } catch (error) {
    database.exec("ROLLBACK");
    if (error.errcode != null && (error.errcode & 0xff) === 19) {
      error.status = 409;
      if (error.errcode === 1555 || error.errcode === 2067) {
        error.message = "Kursi atau data unik sudah digunakan.";
      }
    }
    throw error;
  }
}

function cleanExpiredSeatHolds() {
  const now = Date.now();
  for (const [token, hold] of seatHolds) {
    if (hold.expiresAt <= now) seatHolds.delete(token);
  }
}

function validSchedule(route, date, time) {
  return ROUTE_TIMES[route]?.includes(time)
    && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(new Date(`${date}T00:00:00`).getTime());
}

function isScheduleCancelled(route, date, time) {
  const row = database.prepare(
    "SELECT value FROM app_meta WHERE key = 'cancelled_schedules'",
  ).get();
  const keys = JSON.parse(row?.value || "[]");
  return keys.includes(route + date + time);
}

function scheduleSeatAvailability(route, date, time, token) {
  const key = `${route}|${date}|${time}`;
  const booked = database.prepare(`
    SELECT bs.seat_number
    FROM booking_seats bs
    JOIN bookings b ON b.id = bs.booking_id
    JOIN schedules s ON s.id = bs.schedule_id
    WHERE s.route_code = ? AND s.travel_date = ? AND s.departure_time = ?
      AND bs.reserved = 1 AND b.status != 'Dibatalkan'
  `).all(route, date, time).map((row) => row.seat_number);
  const unavailable = new Set(booked);
  let ownHold = null;
  for (const [holdToken, hold] of seatHolds) {
    if (hold.scheduleKey !== key) continue;
    if (holdToken === token) {
      ownHold = hold;
      continue;
    }
    for (const seat of hold.seats) unavailable.add(seat);
  }
  return { unavailable, ownHold };
}

function readSeatHold(requestUrl) {
  cleanExpiredSeatHolds();
  const route = requestUrl.searchParams.get("route");
  const date = requestUrl.searchParams.get("date");
  const time = requestUrl.searchParams.get("time");
  const token = requestUrl.searchParams.get("token") || "";
  if (!validSchedule(route, date, time)) {
    return { status: 400, error: "Rute, tanggal, atau jam keberangkatan tidak valid." };
  }
  if (isScheduleCancelled(route, date, time)) {
    return { status: 409, error: "Jadwal ini sudah dibatalkan." };
  }
  const { unavailable, ownHold } = scheduleSeatAvailability(route, date, time, token);
  return {
    seats: [...unavailable],
    expiresAt: ownHold?.expiresAt ?? null,
    durationMs: SEAT_HOLD_DURATION_MS,
  };
}

function reserveSeats(payload) {
  cleanExpiredSeatHolds();
  const { route, date, time, token, seats } = payload || {};
  if (!validSchedule(route, date, time) || typeof token !== "string"
      || token.length < 16 || token.length > 128 || !Array.isArray(seats)
      || seats.length > 6 || seats.some((seat) => !Number.isInteger(seat) || seat < 1 || seat > 14)
      || new Set(seats).size !== seats.length) {
    return { status: 400, error: "Data penahanan kursi tidak valid." };
  }
  if (isScheduleCancelled(route, date, time)) {
    return { status: 409, error: "Jadwal ini sudah dibatalkan." };
  }

  const key = `${route}|${date}|${time}`;
  const { unavailable } = scheduleSeatAvailability(route, date, time, token);
  const conflict = seats.find((seat) => unavailable.has(seat));
  if (conflict != null) {
    return { status: 409, error: `Kursi ${conflict} baru saja dipilih orang lain. Silakan pilih kursi lain.` };
  }

  seatHolds.delete(token);
  if (!seats.length) return { status: 200, seats: [...unavailable], expiresAt: null };
  const expiresAt = Date.now() + SEAT_HOLD_DURATION_MS;
  seatHolds.set(token, { scheduleKey: key, seats: new Set(seats), expiresAt });
  return { status: 200, seats: [...unavailable], expiresAt };
}

async function serveStatic(response, pathname) {
  const relativePath = decodeURIComponent(pathname === "/" ? "/index.html" : pathname);
  const filePath = path.resolve(ROOT, "." + relativePath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const content = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Content-Length": content.length,
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500);
    response.end(error.code === "ENOENT" ? "Not found" : "Server error");
  }
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, "http://localhost");
  const pathname = requestUrl.pathname;
  try {
    if (pathname === "/api/config" && request.method === "GET") {
      sendJson(response, 200, { googleMapsApiKey: GOOGLE_MAPS_API_KEY });
      return;
    }
    if (pathname === "/api/seat-holds" && request.method === "GET") {
      const result = readSeatHold(requestUrl);
      if (result.error) {
        sendJson(response, result.status, { error: result.error });
        return;
      }
      sendJson(response, 200, result);
      return;
    }
    if (pathname === "/api/seat-holds" && request.method === "POST") {
      const result = reserveSeats(await readJson(request));
      const { status, ...data } = result;
      sendJson(response, status, data);
      return;
    }
    const qrMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/qr$/);
    if (qrMatch && request.method === "GET") {
      const code = decodeURIComponent(qrMatch[1]);
      if (!database.prepare("SELECT 1 FROM bookings WHERE code = ?").get(code)) {
        sendJson(response, 404, { error: "Kode tiket tidak ditemukan." });
        return;
      }
      const svg = await QRCode.toString(code, {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 1,
        width: 192,
      });
      response.writeHead(200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(svg);
      return;
    }
    if (pathname === "/api/state" && request.method === "GET") {
      sendJson(response, 200, stateFromDatabase());
      return;
    }
    if (pathname === "/api/state" && request.method === "PUT") {
      const payload = await readJson(request);
      if (!Number.isInteger(payload.revision) || payload.revision < 0) {
        sendJson(response, 400, { error: "Nomor revisi database tidak valid." });
        return;
      }
      sendJson(response, 200, {
        revision: writeState(payload.state, payload.revision, payload.holdToken),
      });
      return;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { error: "Metode HTTP tidak didukung." });
      return;
    }
    await serveStatic(response, pathname);
  } catch (error) {
    console.error(error);
    sendJson(response, error.status || 500, {
      error: error.message || "Terjadi kesalahan server.",
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`My.Travel berjalan di port ${PORT}`);
  console.log(`Database SQLite: ${DATABASE_PATH}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      database.close();
    });
  });
}
