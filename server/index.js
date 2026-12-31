import express from "express";
import cors from "cors";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
const PORT = Number(process.env.MILEAGE_PORT || 3001);
const DISCORD_WEBHOOK_URL = String(process.env.DISCORD_WEBHOOK_URL || "").trim();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// =====================================================
// DISCORD WEBHOOK HELPER
// =====================================================

async function sendDiscordWebhook({ title, description, color = 0xD4AF37, fields = [] }) {
  if (!DISCORD_WEBHOOK_URL) {
    console.warn("[Discord Webhook] URL이 비어 있습니다.");
    return;
  }

  const safeFields = fields.map((f) => ({
    name: String(f.name || "정보"),
    value: String(f.value || "-").trim() || "-",
    inline: Boolean(f.inline)
  }));

  try {
    const response = await fetch(DISCORD_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "REGALIA AIRLINES",
        embeds: [
          {
            title: String(title || "REGALIA 알림"),
            description: String(description || ""),
            color,
            fields: safeFields,
            footer: { text: "REGALIA AIRLINES · Operations & Rewards" },
            timestamp: new Date().toISOString()
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Discord Webhook Failed] HTTP ${response.status}:`, errorText);
    } else {
      console.log("[Discord Webhook] 전송 성공!");
    }
  } catch (error) {
    console.error("[Discord Webhook Error]", error.message);
  }
}

// =====================================================
// DATABASE
// =====================================================

const db = new Database(path.join(__dirname, "regalia-miles.db"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    username TEXT PRIMARY KEY,
    balance INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    command TEXT NOT NULL,
    claimed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mileage_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT DEFAULT 'GENERAL',
    price INTEGER NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT -1,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    product_id INTEGER,
    product_name TEXT NOT NULL,
    price INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS member_careers (
    username TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_ref TEXT NOT NULL UNIQUE,
    request_id TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    passenger_name TEXT NOT NULL,
    flight_id TEXT NOT NULL,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    departure_date TEXT NOT NULL,
    return_date TEXT DEFAULT '',
    trip_type TEXT NOT NULL,
    passengers INTEGER NOT NULL,
    cabin TEXT NOT NULL,
    mileage_cost INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS booking_seats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    flight_id TEXT NOT NULL,
    departure_date TEXT NOT NULL,
    seat_number TEXT NOT NULL,
    cabin TEXT NOT NULL,
    aircraft TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
  );

  CREATE INDEX IF NOT EXISTS idx_booking_seats_flight
  ON booking_seats(flight_id, departure_date);

  CREATE INDEX IF NOT EXISTS idx_booking_seats_booking
  ON booking_seats(booking_id);
`);

try {
  const claimCols = db.prepare("PRAGMA table_info(claims)").all().map((c) => c.name);
  if (!claimCols.includes("command")) {
    db.exec("ALTER TABLE claims ADD COLUMN command TEXT NOT NULL DEFAULT '출석'");
  }
  if (!claimCols.includes("claimed_at")) {
    db.exec("ALTER TABLE claims ADD COLUMN claimed_at TEXT NOT NULL DEFAULT ''");
  }
} catch (err) {
  console.error("[DB Schema Check]", err.message);
}

// =====================================================
// HELPERS
// =====================================================

const now = () => new Date().toISOString();

function cleanUsername(value) {
  return String(value || "").trim().slice(0, 100);
}

function getMember(username) {
  db.prepare(`
    INSERT OR IGNORE INTO members (username, balance)
    VALUES (?, 0)
  `).run(username);

  return db.prepare(`
    SELECT * FROM members WHERE username = ?
  `).get(username);
}

function addMileage(username, amount, reason) {
  const transaction = db.transaction(() => {
    getMember(username);

    db.prepare(`
      UPDATE members
      SET balance = balance + ?
      WHERE username = ?
    `).run(amount, username);

    db.prepare(`
      INSERT INTO mileage_history
      (username, amount, reason, created_at)
      VALUES (?, ?, ?, ?)
    `).run(username, amount, reason, now());
  });

  transaction();
}

function safeCompare(a, b) {
  const first = Buffer.from(String(a || ""));
  const second = Buffer.from(String(b || ""));
  if (first.length !== second.length) return false;
  return crypto.timingSafeEqual(first, second);
}

function isValidDate(value) {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// =====================================================
// SAMPLE PRODUCTS
// =====================================================

const productCount = db.prepare("SELECT COUNT(*) AS count FROM products").get().count;

if (productCount === 0) {
  const insertProduct = db.prepare(`
    INSERT INTO products
    (name, description, category, price, stock, active, created_at)
    VALUES (?, ?, ?, ?, -1, 1, ?)
  `);

  const products = [
    ["REGALIA Boarding Pass", "REGALIA 전용 탑승권", "TICKET", 1000],
    ["REGALIA Membership Card", "REGALIA 멤버십 카드", "MEMBERSHIP", 3000],
    ["Pilot Badge", "파일럿 배지", "BADGE", 2000],
    ["Flight Certificate", "비행 인증서", "CERTIFICATE", 3000],
    ["Live Greeting", "라이브 방송 인사권", "SPECIAL", 1000],
    ["Flight Name Listing", "항공편 이름 등록권", "SPECIAL", 2000],
    ["Cabin Crew Title", "객실 승무원 타이틀", "TITLE", 5000]
  ];

  const seed = db.transaction((items) => {
    for (const item of items) {
      insertProduct.run(...item, now());
    }
  });

  seed(products);
}

// =====================================================
// DAILY FLIGHT GENERATOR (제주·김해 추가 + 전 기종 랜덤 다양화)
// =====================================================

const AIRPORTS = {
  ICN: { city: "Seoul Incheon", lat: 37.4602, lon: 126.4407 },
  GMP: { city: "Seoul Gimpo", lat: 37.5583, lon: 126.7906 },
  CJU: { city: "Jeju", lat: 33.5113, lon: 126.4930 },
  PUS: { city: "Busan Gimhae", lat: 35.1795, lon: 128.9382 },
  DXB: { city: "Dubai", lat: 25.2532, lon: 55.3657 },
  NRT: { city: "Tokyo Narita", lat: 35.7720, lon: 140.3929 },
  HND: { city: "Tokyo Haneda", lat: 35.5494, lon: 139.7798 },
  LHR: { city: "London Heathrow", lat: 51.4700, lon: -0.4543 },
  JFK: { city: "New York", lat: 40.6413, lon: -73.7781 },
  SIN: { city: "Singapore", lat: 1.3644, lon: 103.9915 },
  CDG: { city: "Paris", lat: 49.0097, lon: 2.5479 },
  FRA: { city: "Frankfurt", lat: 50.0379, lon: 8.5622 },
  SYD: { city: "Sydney", lat: -33.9399, lon: 151.1753 },
  EICK: { city: "Cork", lat: 51.8413, lon: -8.4911 },
  EGGP: { city: "Liverpool", lat: 53.3336, lon: -2.8497 },
  EGFF: { city: "Cardiff", lat: 51.3967, lon: -3.3433 },
  EGSS: { city: "London Stansted", lat: 51.8850, lon: 0.2350 },
  EHRD: { city: "Rotterdam", lat: 51.9569, lon: 4.4372 },
  EHAM: { city: "Amsterdam", lat: 52.3086, lon: 4.7639 },
  LFPB: { city: "Paris Le Bourget", lat: 48.9694, lon: 2.4414 },
  EDDK: { city: "Cologne Bonn", lat: 50.8659, lon: 7.1427 },
  EDDS: { city: "Stuttgart", lat: 48.6899, lon: 9.2219 },
  EDDP: { city: "Leipzig/Halle", lat: 51.4239, lon: 12.2364 },
  LKKV: { city: "Karlovy Vary", lat: 50.2030, lon: 12.9150 },
  EDDM: { city: "Munich", lat: 48.3538, lon: 11.7861 },
  LOWS: { city: "Salzburg", lat: 47.7933, lon: 13.0043 },
  ESSA: { city: "Stockholm Arlanda", lat: 59.6519, lon: 17.9186 },
  LFMN: { city: "Nice", lat: 43.6584, lon: 7.2159 },
  LFBB: { city: "Bordeaux (LFBD)", lat: 44.8283, lon: -0.7156 },
  LECO: { city: "A Coruna", lat: 43.3021, lon: -8.3773 },
  LEMD: { city: "Madrid", lat: 40.4936, lon: -3.5668 },
  LESU: { city: "Andorra–La Seu", lat: 42.3386, lon: 1.4092 },
  LPFR: { city: "Faro", lat: 37.0144, lon: -7.9659 },
  LEBL: { city: "Barcelona", lat: 41.2974, lon: 2.0833 },
  LPMA: { city: "Madeira", lat: 32.6979, lon: -16.7745 },
  LPPR: { city: "Porto", lat: 41.2481, lon: -8.6814 },
  BIAR: { city: "Akureyri", lat: 65.6600, lon: -18.0727 },
  BIKF: { city: "Reykjavik Keflavik", lat: 63.9850, lon: -22.6056 },
  ENGM: { city: "Oslo Gardermoen", lat: 60.1939, lon: 11.1004 },
  LICJ: { city: "Palermo", lat: 38.1760, lon: 13.0910 },
  LXGB: { city: "Gibraltar", lat: 36.1512, lon: -5.3497 },
  LGAV: { city: "Athens", lat: 37.9364, lon: 23.9445 },
  LSZH: { city: "Zurich", lat: 47.4647, lon: 8.5492 },
  LOWI: { city: "Innsbruck", lat: 47.2602, lon: 11.3440 }
};

const AIRPORT_CODES = Object.keys(AIRPORTS);

const AIRCRAFT = [
  "Airbus A380-800",
  "Boeing 787-10",
  "Boeing 747-8i",
  "Airbus A330-300",
  "Airbus A330-200",
  "Airbus A321LR",
  "Airbus A320neo"
];

const AIRCRAFT_RANGE_KM = {
  "Airbus A380-800": 15200,
  "Boeing 747-8i": 14320,
  "Airbus A330-200": 13450,
  "Airbus A330-300": 9500,
  "Boeing 787-10": 8500,
  "Airbus A321LR": 7400,
  "Airbus A320neo": 6300
};

const SUPER_HEAVY_RESTRICTED = new Set([
  "EICK", "EGGP", "EGFF", "EHRD", "LFPB", "EDDS", "LKKV", "LOWS",
  "LECO", "LESU", "LPFR", "LPMA", "BIAR", "LICJ", "LXGB", "LOWI"
]);

const NARROWBODY_ONLY = new Set([
  "EGGP", "EICK", "EGFF", "EHRD", "LESU", "BIAR", "LOWI", "LXGB"
]);

const SUPER_HEAVY_AIRCRAFT = new Set(["Airbus A380-800", "Boeing 747-8i"]);
const NARROWBODY_AIRCRAFT = new Set(["Airbus A321LR", "Airbus A320neo"]);

const CABIN_MULTIPLIERS = {
  ECONOMY: 1,
  PREMIUM_ECONOMY: 1.5,
  BUSINESS: 2,
  FIRST: 3
};

function canAircraftOperateRoute(aircraft, from, to, distance) {
  if ((AIRCRAFT_RANGE_KM[aircraft] || 0) < distance) return false;
  if (NARROWBODY_ONLY.has(from) || NARROWBODY_ONLY.has(to)) {
    return NARROWBODY_AIRCRAFT.has(aircraft);
  }
  if (SUPER_HEAVY_RESTRICTED.has(from) || SUPER_HEAVY_RESTRICTED.has(to)) {
    if (SUPER_HEAVY_AIRCRAFT.has(aircraft)) return false;
  }
  return true;
}

function seededNumber(seed, min, max) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash >>>= 0;
  hash ^= hash << 13;
  hash ^= hash >>> 17;
  hash ^= hash << 5;
  hash >>>= 0;
  return min + (hash % (max - min + 1));
}

// 시드 기반으로 배열을 랜덤하게 섞는 함수 (예약 시 검증 가능하도록 결정론적 셔플)
function seededShuffle(items, seed) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = seededNumber(`${seed}|shuffle|${i}`, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function distanceKm(from, to) {
  const a = AIRPORTS[from];
  const b = AIRPORTS[to];
  const rad = (value) => value * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const lat1 = rad(a.lat);
  const lat2 = rad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function formatClock(totalMinutes) {
  const minutes = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function generateDailyFlights(date) {
  if (!isValidDate(date)) return [];
  const flights = [];
  let sequence = 1;

  for (const from of AIRPORT_CODES) {
    for (const to of AIRPORT_CODES) {
      if (from === to) continue;
      if ((from === "ICN" && to === "GMP") || (from === "GMP" && to === "ICN")) continue;

      const distance = distanceKm(from, to);
      const eligibleAircraft = AIRCRAFT.filter((name) =>
        canAircraftOperateRoute(name, from, to, distance)
      );
      if (eligibleAircraft.length === 0) continue;

      // 가능한 기종 목록을 날짜+노선 시드로 랜덤 셔플해서
      // 편수마다 서로 다른 항공기가 골고루 배정되도록 처리
      const shuffledAircraft = seededShuffle(eligibleAircraft, `${date}|${from}|${to}`);

      // 노선당 4편 운항 (더 다양한 기종이 한눈에 보이도록 확대)
      for (let service = 1; service <= 4; service++) {
        const seed = `${date}|${from}|${to}|${service}`;
        const departureMinutes = seededNumber(`${seed}|time`, 300, 1320);
        const durationMinutes = Math.max(
          55,
          Math.round(distance / 800 * 60) + seededNumber(`${seed}|duration`, 20, 55)
        );
        const basePrice = Math.max(8000, Math.round((distance * 3.2 + 7000) / 1000) * 1000);
        const priceVariation = seededNumber(`${seed}|price`, 0, 5) * 1000;

        const assignedAircraft = shuffledAircraft[(service - 1) % shuffledAircraft.length];

        flights.push({
          id: `RG${800 + sequence}`,
          from,
          to,
          time: formatClock(departureMinutes),
          arrival: formatClock(departureMinutes + durationMinutes),
          aircraft: assignedAircraft,
          price: basePrice + priceVariation,
          date,
          service
        });
        sequence++;
      }
    }
  }

  return flights;
}

function findBookableFlight(flightId, date) {
  return generateDailyFlights(date).find((flight) => flight.id === flightId);
}

// =====================================================
// AIRCRAFT SEAT CONFIGURATION
// =====================================================

function buildEmiratesA380Layout() {
  const firstRows = [1, 2, 3, 4].map((row) => ({
    row,
    letters: row === 4 ? ["E", "F"] : ["A", "E", "F", "K"]
  }));
  const businessRows = [];
  for (let row = 6; row <= 23; row++) {
    if (row === 13) continue;
    businessRows.push({ row, letters: row % 2 === 1 ? ["A", "E", "F", "K"] : ["B", "D", "G", "J"] });
  }
  businessRows.push({ row: 25, letters: ["A", "E", "F", "K"] });
  businessRows.push({ row: 26, letters: ["B", "D", "G", "J"] });
  const premiumEconomyRows = [];
  for (let row = 33; row <= 39; row++) {
    premiumEconomyRows.push({ row, letters: ["A", "B", "D", "E", "F", "G", "J", "K"] });
  }
  const economyRows = [];
  for (let row = 43; row <= 88; row++) {
    if (row === 51 || row === 66) continue;
    economyRows.push(
      row === 68 || row === 81
        ? { row, letters: ["B", "C", "D", "E", "F", "G", "H", "J"] }
        : { row, letters: ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K"] }
    );
  }
  return {
    FIRST: { deck: "UPPER DECK", configuration: "1-2-1", columnGroups: [["A"], ["E", "F"], ["K"]], rows: firstRows },
    BUSINESS: { deck: "UPPER DECK", configuration: "1-2-1", staggered: true, columnGroups: [["A", "B"], ["D", "E", "F", "G"], ["J", "K"]], rows: businessRows },
    PREMIUM_ECONOMY: { deck: "MAIN DECK", configuration: "2-4-2", columnGroups: [["A", "B"], ["D", "E", "F", "G"], ["J", "K"]], rows: premiumEconomyRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "3-4-3", columnGroups: [["A", "B", "C"], ["D", "E", "F", "G"], ["H", "J", "K"]], rows: economyRows }
  };
}

function buildBoeing78710Layout() {
  const firstRows = [1, 2].map((row) => ({ row, letters: ["A", "D", "F", "L"] }));
  const businessRows = [];
  for (let row = 3; row <= 11; row++) businessRows.push({ row, letters: ["A", "D", "F", "L"] });
  const premiumEconomyRows = [];
  for (let row = 20; row <= 22; row++) premiumEconomyRows.push({ row, letters: ["A", "C", "D", "E", "G", "J", "L"] });
  const economyRows = [];
  for (let row = 30; row <= 60; row++) {
    if (row === 39 || row === 40) continue;
    economyRows.push(row >= 57 ? { row, letters: ["A", "B", "D", "E", "F", "K", "L"] } : { row, letters: ["A", "B", "C", "D", "E", "F", "J", "K", "L"] });
  }
  return {
    FIRST: { deck: "MAIN DECK", configuration: "1-2-1", columnGroups: [["A"], ["D", "F"], ["L"]], rows: firstRows },
    BUSINESS: { deck: "MAIN DECK", configuration: "1-2-1", columnGroups: [["A"], ["D", "F"], ["L"]], rows: businessRows },
    PREMIUM_ECONOMY: { deck: "MAIN DECK", configuration: "2-3-2", columnGroups: [["A", "C"], ["D", "E", "G"], ["J", "L"]], rows: premiumEconomyRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "3-3-3", columnGroups: [["A", "B", "C"], ["D", "E", "F"], ["J", "K", "L"]], rows: economyRows }
  };
}

function buildBoeing7478iLayout() {
  const firstRows = [1, 2].map((row) => ({ row, letters: ["A", "D", "G", "K"] }));
  const businessRows = [];
  for (let row = 4; row <= 11; row++) businessRows.push({ row, deck: "MAIN DECK", letters: ["A", "C", "D", "G", "H", "K"] });
  for (let row = 81; row <= 88; row++) businessRows.push({ row, deck: "UPPER DECK", letters: ["A", "C", "H", "K"] });
  const premiumEconomyRows = [];
  for (let row = 21; row <= 24; row++) premiumEconomyRows.push({ row, letters: ["A", "C", "D", "E", "F", "G", "H", "K"] });
  const economyRows = [];
  for (let row = 27; row <= 50; row++) economyRows.push({ row, letters: ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K"] });
  economyRows.push({ row: 51, letters: ["A", "B", "J", "K"] });
  return {
    FIRST: { deck: "MAIN DECK (NOSE)", configuration: "1-2-1", columnGroups: [["A"], ["D", "G"], ["K"]], rows: firstRows },
    BUSINESS: { deck: "MAIN & UPPER DECK", configuration: "2-2-2 / UPPER 2-2", columnGroups: [["A", "C"], ["D", "G"], ["H", "K"]], rows: businessRows },
    PREMIUM_ECONOMY: { deck: "MAIN DECK", configuration: "2-4-2", columnGroups: [["A", "C"], ["D", "E", "F", "G"], ["H", "K"]], rows: premiumEconomyRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "3-4-3", columnGroups: [["A", "B", "C"], ["D", "E", "F", "G"], ["H", "J", "K"]], rows: economyRows }
  };
}

function buildA330300Layout() {
  const firstRows = [{ row: 1, letters: ["A", "D", "G", "K"] }];
  const businessRows = [];
  for (let row = 2; row <= 6; row++) businessRows.push({ row, letters: ["A", "C", "D", "G", "H", "K"] });
  const economyRows = [];
  for (let row = 10; row <= 42; row++) {
    economyRows.push(row === 42 ? { row, letters: ["D", "E", "F", "G", "H"] } : { row, letters: ["A", "C", "D", "E", "F", "G", "H", "K"] });
  }
  return {
    FIRST: { deck: "MAIN DECK", configuration: "1-2-1", columnGroups: [["A"], ["D", "G"], ["K"]], rows: firstRows },
    BUSINESS: { deck: "MAIN DECK", configuration: "2-2-2", columnGroups: [["A", "C"], ["D", "G"], ["H", "K"]], rows: businessRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "2-4-2", columnGroups: [["A", "C"], ["D", "E", "F", "G"], ["H", "K"]], rows: economyRows }
  };
}

function buildA330200Layout() {
  const firstRows = [{ row: 1, letters: ["A", "D", "G", "K"] }];
  const businessRows = [];
  for (let row = 2; row <= 4; row++) businessRows.push({ row, letters: ["A", "C", "D", "G", "H", "K"] });
  const economyRows = [];
  for (let row = 10; row <= 39; row++) {
    economyRows.push(row === 39 ? { row, letters: ["A", "C", "D", "E", "F", "G", "H"] } : { row, letters: ["A", "C", "D", "E", "F", "G", "H", "K"] });
  }
  return {
    FIRST: { deck: "MAIN DECK", configuration: "1-2-1", columnGroups: [["A"], ["D", "G"], ["K"]], rows: firstRows },
    BUSINESS: { deck: "MAIN DECK", configuration: "2-2-2", columnGroups: [["A", "C"], ["D", "G"], ["H", "K"]], rows: businessRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "2-4-2", columnGroups: [["A", "C"], ["D", "E", "F", "G"], ["H", "K"]], rows: economyRows }
  };
}

function buildA321LRLayout() {
  const businessRows = [];
  for (let row = 1; row <= 5; row++) businessRows.push({ row, letters: ["A", "C", "D", "F"] });
  const economyRows = [];
  for (let row = 8; row <= 37; row++) economyRows.push({ row, letters: ["A", "B", "C", "D", "E", "F"] });
  economyRows.push({ row: 38, letters: ["A"] });
  return {
    BUSINESS: { deck: "MAIN DECK", configuration: "2-2", columnGroups: [["A", "C"], ["D", "F"]], rows: businessRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "3-3", columnGroups: [["A", "B", "C"], ["D", "E", "F"]], rows: economyRows }
  };
}

function buildA320neoLayout() {
  const businessRows = [];
  for (let row = 1; row <= 3; row++) businessRows.push({ row, letters: ["A", "C", "D", "F"] });
  const economyRows = [];
  for (let row = 6; row <= 35; row++) economyRows.push({ row, letters: ["A", "B", "C", "D", "E", "F"] });
  return {
    BUSINESS: { deck: "MAIN DECK", configuration: "2-2", columnGroups: [["A", "C"], ["D", "F"]], rows: businessRows },
    ECONOMY: { deck: "MAIN DECK", configuration: "3-3", columnGroups: [["A", "B", "C"], ["D", "E", "F"]], rows: economyRows }
  };
}

const SEAT_LAYOUTS = {
  "Airbus A380-800": buildEmiratesA380Layout(),
  "Boeing 787-10": buildBoeing78710Layout(),
  "Boeing 747-8i": buildBoeing7478iLayout(),
  "Airbus A330-300": buildA330300Layout(),
  "Airbus A330-200": buildA330200Layout(),
  "Airbus A321LR": buildA321LRLayout(),
  "Airbus A320neo": buildA320neoLayout()
};

function getSeatLayout(aircraft, cabin) {
  const aircraftLayout = SEAT_LAYOUTS[aircraft] || SEAT_LAYOUTS["Airbus A380-800"];
  return aircraftLayout[cabin] || null;
}

function getOccupiedSeats(flightId, departureDate) {
  return new Set(
    db.prepare(`
      SELECT bs.seat_number
      FROM booking_seats bs
      JOIN bookings b ON b.id = bs.booking_id
      WHERE bs.flight_id = ? AND bs.departure_date = ? AND b.status != 'CANCELLED'
    `).all(flightId, departureDate).map((row) => row.seat_number)
  );
}

function generateSeatMap(flight, departureDate) {
  const occupied = getOccupiedSeats(flight.id, departureDate);
  const seats = [];
  for (const cabin of ["FIRST", "BUSINESS", "PREMIUM_ECONOMY", "ECONOMY"]) {
    const layout = getSeatLayout(flight.aircraft, cabin);
    if (!layout) continue;
    if (Array.isArray(layout.rows)) {
      for (const rowDef of layout.rows) {
        for (const letter of rowDef.letters) {
          const seatNumber = `${rowDef.row}${letter}`;
          seats.push({
            seatNumber, row: rowDef.row, letter, cabin,
            deck: rowDef.deck || layout.deck || "MAIN DECK",
            configuration: layout.configuration || "",
            available: !occupied.has(seatNumber)
          });
        }
      }
    }
  }
  return seats;
}

function getBookingSeats(bookingId) {
  return db.prepare(`
    SELECT seat_number AS seatNumber, cabin, aircraft, flight_id AS flightId, departure_date AS departureDate
    FROM booking_seats WHERE booking_id = ? ORDER BY seat_number
  `).all(bookingId);
}

// =====================================================
// GET DAILY FLIGHTS & SEATS
// =====================================================

app.get("/api/flights", (req, res) => {
  const date = String(req.query.date || "");
  const from = String(req.query.from || "ALL").toUpperCase();
  const to = String(req.query.to || "ALL").toUpperCase();
  const cabin = String(req.query.cabin || "ALL").toUpperCase();

  if (!isValidDate(date)) return res.status(400).json({ error: "올바른 출발 날짜가 필요합니다." });
  if (from !== "ALL" && !AIRPORTS[from]) return res.status(400).json({ error: "출발 공항이 올바르지 않습니다." });
  if (to !== "ALL" && !AIRPORTS[to]) return res.status(400).json({ error: "도착 공항이 올바르지 않습니다." });
  if (from !== "ALL" && to !== "ALL" && from === to) return res.status(400).json({ error: "출발지와 도착지는 달라야 합니다." });
  if (cabin !== "ALL" && !CABIN_MULTIPLIERS[cabin]) return res.status(400).json({ error: "올바른 좌석 등급이 아닙니다." });

  const allFlights = generateDailyFlights(date);
  const filtered = allFlights.filter((flight) => {
    const matchRoute = (from === "ALL" || flight.from === from) && (to === "ALL" || flight.to === to);
    if (!matchRoute) return false;
    if (cabin !== "ALL") return Boolean(getSeatLayout(flight.aircraft, cabin));
    return true;
  });

  const requestedLimit = Number(req.query.limit);
  const requestedPage = Number(req.query.page);
  const limit = Number.isInteger(requestedLimit) ? Math.min(500, Math.max(1, requestedLimit)) : 500;
  const page = Number.isInteger(requestedPage) ? Math.max(1, requestedPage) : 1;
  const start = (page - 1) * limit;

  res.json({ date, total: filtered.length, page, limit, flights: filtered.slice(start, start + limit) });
});

app.get("/api/seats", (req, res) => {
  const flightId = String(req.query.flightId || "").toUpperCase();
  const date = String(req.query.date || "");
  if (!flightId || !isValidDate(date)) return res.status(400).json({ error: "항공편 번호와 날짜가 필요합니다." });
  const flight = findBookableFlight(flightId, date);
  if (!flight) return res.status(404).json({ error: "항공편을 찾을 수 없습니다." });
  const aircraftLayout = SEAT_LAYOUTS[flight.aircraft] || SEAT_LAYOUTS["Airbus A380-800"];
  res.json({ flightId: flight.id, aircraft: flight.aircraft, date, layouts: aircraftLayout, seats: generateSeatMap(flight, date) });
});

// =====================================================
// ADMIN AUTHENTICATION
// =====================================================

const sessions = new Map();
const loginAttempts = new Map();
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

function createToken() {
  const token = crypto.randomBytes(32).toString("hex");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("hex");
  const fullToken = `${token}.${signature}`;
  sessions.set(fullToken, Date.now() + 8 * 60 * 60 * 1000);
  return fullToken;
}

function verifyToken(token) {
  if (!token || !sessions.has(token)) return false;
  if (Date.now() > sessions.get(token)) {
    sessions.delete(token);
    return false;
  }
  const [randomPart, signature] = token.split(".");
  if (!randomPart || !signature) return false;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(randomPart).digest("hex");
  return safeCompare(signature, expected);
}

function requireAdmin(req, res, next) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!verifyToken(token)) return res.status(401).json({ error: "관리자 인증이 필요합니다." });
  req.adminToken = token;
  next();
}

// =====================================================
// HEALTH
// =====================================================

app.get("/", (req, res) => {
  res.json({
    airline: "REGALIA AIRLINES",
    service: "Mileage & Booking System",
    status: "ONLINE",
    fleet: AIRCRAFT,
    airports: AIRPORT_CODES.length,
    seatSelection: "ENABLED",
    multiCityBooking: "ENABLED",
    discordWebhook: Boolean(DISCORD_WEBHOOK_URL),
    authentication: process.env.NIGHTBOT_SECRET && ADMIN_PASSWORD && ADMIN_USERNAME ? "CONFIGURED" : "CHECK ENV"
  });
});

// =====================================================
// MEMBER ROUTES
// =====================================================

app.get("/api/mileage/:username", (req, res) => {
  const username = cleanUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "아이디가 필요합니다." });
  const member = getMember(username);
  res.json({ username, balance: member.balance, mileage: member.balance });
});

app.get("/api/history/:username", (req, res) => {
  const username = cleanUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "회원 아이디가 필요합니다." });
  res.json(db.prepare("SELECT id, amount, reason, created_at FROM mileage_history WHERE username = ? ORDER BY rowid DESC LIMIT 100").all(username));
});

app.get("/api/membership/:username", (req, res) => {
  const username = cleanUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "회원 아이디가 필요합니다." });
  const result = db.prepare("SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) AS earned FROM mileage_history WHERE username = ?").get(username);
  const earned = result.earned;
  let tier = "STANDARD";
  if (earned >= 100000) tier = "PLATINUM";
  else if (earned >= 50000) tier = "GOLD";
  else if (earned >= 10000) tier = "SILVER";
  res.json({ username, earned, tier });
});

app.get("/api/career/:username", (req, res) => {
  const username = cleanUsername(req.params.username);
  const career = db.prepare("SELECT title FROM member_careers WHERE username = ?").get(username);
  res.json({ username, title: career?.title || "MEMBER", career: career?.title || "MEMBER" });
});

// =====================================================
// PRODUCTS & ORDERS
// =====================================================

app.get("/api/products", (req, res) => {
  res.json(db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY rowid DESC").all());
});

app.post("/api/orders", async (req, res) => {
  const username = cleanUsername(req.body.username);
  const productId = Number(req.body.productId);
  if (!username || !Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: "회원 아이디와 상품 정보가 필요합니다." });
  }
  try {
    const purchase = db.transaction(() => {
      const product = db.prepare("SELECT * FROM products WHERE id = ? AND active = 1").get(productId);
      if (!product) throw new Error("상품을 찾을 수 없습니다.");
      const member = getMember(username);
      if (member.balance < product.price) throw new Error("마일리지가 부족합니다.");
      if (product.stock === 0) throw new Error("상품 재고가 없습니다.");
      db.prepare("UPDATE members SET balance = balance - ? WHERE username = ?").run(product.price, username);
      if (product.stock > 0) db.prepare("UPDATE products SET stock = stock - 1 WHERE id = ?").run(productId);
      db.prepare("INSERT INTO mileage_history (username, amount, reason, created_at) VALUES (?, ?, ?, ?)").run(username, -product.price, `상품 구매: ${product.name}`, now());
      const order = db.prepare("INSERT INTO orders (username, product_id, product_name, price, status, created_at) VALUES (?, ?, ?, ?, 'PENDING', ?)").run(username, productId, product.name, product.price, now());
      return { orderId: order.lastInsertRowid, productName: product.name, price: product.price };
    });
    const created = purchase();
    await sendDiscordWebhook({
      title: "🛍️ 마일리지 샵 구매 신청",
      description: `**${username}** 님이 마일리지 샵 상품을 신청했습니다.`,
      color: 0xD4AF37,
      fields: [
        { name: "주문 번호", value: `#${created.orderId}`, inline: true },
        { name: "회원", value: username, inline: true },
        { name: "상품명", value: created.productName, inline: false },
        { name: "차감 마일리지", value: `${created.price.toLocaleString()} M`, inline: true }
      ]
    });
    res.json({ success: true, orderId: created.orderId });
  } catch (error) {
    res.status(400).json({ error: error.message || "상품 구매에 실패했습니다." });
  }
});

app.get("/api/orders/:username", (req, res) => {
  res.json(db.prepare("SELECT * FROM orders WHERE username = ? ORDER BY rowid DESC").all(cleanUsername(req.params.username)));
});

// =====================================================
// BOOKINGS (SINGLE & MULTI CITY)
// =====================================================

app.post("/api/bookings", async (req, res) => {
  const username = cleanUsername(req.body.username);
  const passengerName = String(req.body.passengerName || "").trim().slice(0, 80);
  const flightId = String(req.body.flightId || "").toUpperCase();
  const departureDate = String(req.body.departureDate || "");
  const returnDate = String(req.body.returnDate || "");
  const tripType = String(req.body.tripType || "ONE WAY").toUpperCase();
  const passengers = Number(req.body.passengers);
  const cabin = String(req.body.cabin || "ECONOMY").toUpperCase();
  const requestId = String(req.body.requestId || "").trim();
  const seatInput = Array.isArray(req.body.seats) ? req.body.seats : req.body.selectedSeats;
  const selectedSeats = Array.isArray(seatInput) ? seatInput.map((seat) => String(seat).trim().toUpperCase()) : [];

  if (!username || !passengerName || !requestId || requestId.length > 100) return res.status(400).json({ error: "회원 아이디, 승객 이름, 예약 요청 ID가 필요합니다." });
  if (!Number.isInteger(passengers) || passengers < 1 || passengers > 9) return res.status(400).json({ error: "승객 수는 1~9명이어야 합니다." });
  if (!CABIN_MULTIPLIERS[cabin]) return res.status(400).json({ error: "올바른 좌석 등급을 선택해 주세요." });
  const today = new Date().toISOString().slice(0, 10);
  if (!isValidDate(departureDate) || departureDate < today) return res.status(400).json({ error: "출발일을 올바르게 선택해 주세요." });
  if (tripType !== "ONE WAY" && tripType !== "ROUND TRIP") return res.status(400).json({ error: "편도 또는 왕복만 선택할 수 있습니다." });
  if (tripType === "ROUND TRIP" && (!isValidDate(returnDate) || returnDate < departureDate)) return res.status(400).json({ error: "귀국일은 출발일과 같거나 이후여야 합니다." });

  const flight = findBookableFlight(flightId, departureDate);
  if (!flight) return res.status(400).json({ error: "선택한 날짜의 항공편을 찾을 수 없습니다. 다시 검색해 주세요." });
  if (selectedSeats.length !== passengers || new Set(selectedSeats).size !== selectedSeats.length) return res.status(400).json({ error: "승객 수만큼 서로 다른 좌석을 선택해 주세요." });

  const seatMap = generateSeatMap(flight, departureDate);
  const seatLookup = new Map(seatMap.map((seat) => [seat.seatNumber, seat]));
  for (const seatNumber of selectedSeats) {
    const seat = seatLookup.get(seatNumber);
    if (!seat || seat.cabin !== cabin) return res.status(400).json({ error: `${seatNumber} 좌석은 선택한 좌석 등급에 맞지 않습니다.` });
    if (!seat.available) return res.status(409).json({ error: `${seatNumber} 좌석은 이미 예약되었습니다.` });
  }

  const mileageCost = Math.round(flight.price * CABIN_MULTIPLIERS[cabin] * passengers * (tripType === "ROUND TRIP" ? 2 : 1));
  try {
    let isDuplicateRequest = false;
    const createBooking = db.transaction(() => {
      const previous = db.prepare("SELECT * FROM bookings WHERE request_id = ?").get(requestId);
      if (previous) {
        if (previous.username !== username) throw new Error("잘못된 예약 요청입니다.");
        isDuplicateRequest = true;
        return previous;
      }
      const member = getMember(username);
      if (member.balance < mileageCost) throw new Error(`마일리지가 부족합니다. 필요 마일리지: ${mileageCost.toLocaleString()} M`);
      const occupied = getOccupiedSeats(flightId, departureDate);
      for (const seatNumber of selectedSeats) {
        if (occupied.has(seatNumber)) throw new Error(`${seatNumber} 좌석이 방금 다른 예약에 배정되었습니다.`);
      }
      const bookingRef = "RA" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString("hex").toUpperCase();
      const createdAt = now();
      db.prepare("UPDATE members SET balance = balance - ? WHERE username = ?").run(mileageCost, username);
      db.prepare("INSERT INTO mileage_history (username, amount, reason, created_at) VALUES (?, ?, ?, ?)").run(username, -mileageCost, `항공권 구매: ${flightId} (${bookingRef})`, createdAt);
      const result = db.prepare(`
        INSERT INTO bookings (booking_ref, request_id, username, passenger_name, flight_id, origin, destination, departure_date, return_date, trip_type, passengers, cabin, mileage_cost, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `).run(bookingRef, requestId, username, passengerName, flightId, flight.from, flight.to, departureDate, tripType === "ROUND TRIP" ? returnDate : "", tripType, passengers, cabin, mileageCost, createdAt);
      const bookingId = result.lastInsertRowid;
      const insertSeat = db.prepare("INSERT INTO booking_seats (booking_id, flight_id, departure_date, seat_number, cabin, aircraft, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const seatNumber of selectedSeats) insertSeat.run(bookingId, flightId, departureDate, seatNumber, cabin, flight.aircraft, createdAt);
      return db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId);
    });
    const booking = createBooking();
    const bookingSeats = getBookingSeats(booking.id);
    if (!isDuplicateRequest) {
      await sendDiscordWebhook({
        title: "✈️ 신규 항공권 예약 접수",
        description: `**${booking.origin} → ${booking.destination}** (${booking.flight_id}) 예약이 접수되었습니다.`,
        color: 0xF5D778,
        fields: [
          { name: "예약 번호", value: booking.booking_ref, inline: true },
          { name: "회원", value: booking.username, inline: true },
          { name: "탑승객", value: booking.passenger_name, inline: true },
          { name: "기종", value: flight.aircraft, inline: true },
          { name: "출발일", value: booking.departure_date, inline: true },
          { name: "여정", value: booking.trip_type, inline: true },
          { name: "좌석 등급", value: booking.cabin, inline: true },
          { name: "선택 좌석", value: selectedSeats.join(", "), inline: true },
          { name: "사용 마일리지", value: `${booking.mileage_cost.toLocaleString()} M`, inline: true }
        ]
      });
    }
    res.json({ success: true, booking: { ...booking, seats: bookingSeats }, demo: true });
  } catch (error) {
    const conflict = /좌석.*(배정|예약)|UNIQUE constraint failed/i.test(error.message || "");
    res.status(conflict ? 409 : 400).json({ error: conflict ? "선택한 좌석이 방금 다른 예약에서 선택되었습니다. 좌석을 다시 선택해 주세요." : error.message || "예약에 실패했습니다." });
  }
});

app.post("/api/bookings/multi", async (req, res) => {
  const username = cleanUsername(req.body.username);
  const passengerName = String(req.body.passengerName || "").trim().slice(0, 80);
  const passengers = Number(req.body.passengers);
  const cabin = String(req.body.cabin || "ECONOMY").toUpperCase();
  const segments = Array.isArray(req.body.segments) ? req.body.segments : [];
  const requestId = String(req.body.requestId || "").trim();

  if (!username || !passengerName || !requestId) return res.status(400).json({ error: "회원 아이디, 승객 이름, 요청 ID가 필요합니다." });
  if (segments.length < 2 || segments.length > 4) return res.status(400).json({ error: "다구간 예약은 2~4개 구간이어야 합니다." });
  if (!Number.isInteger(passengers) || passengers < 1 || passengers > 9) return res.status(400).json({ error: "승객 수는 1~9명이어야 합니다." });
  if (!CABIN_MULTIPLIERS[cabin]) return res.status(400).json({ error: "올바른 좌석 등급을 선택해 주세요." });

  const today = new Date().toISOString().slice(0, 10);
  const resolved = [];
  let totalCost = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const flightId = String(seg.flightId || "").toUpperCase();
    const date = String(seg.departureDate || "");
    const seats = Array.isArray(seg.seats) ? seg.seats.map((s) => String(s).trim().toUpperCase()) : [];
    if (!isValidDate(date) || date < today) return res.status(400).json({ error: `${i + 1}구간 출발일이 올바르지 않습니다.` });
    const flight = findBookableFlight(flightId, date);
    if (!flight) return res.status(400).json({ error: `${i + 1}구간 항공편(${flightId})을 찾을 수 없습니다.` });
    if (seats.length !== passengers || new Set(seats).size !== seats.length) return res.status(400).json({ error: `${i + 1}구간에서 승객 수(${passengers}명)만큼 좌석을 선택해 주세요.` });
    const seatMap = generateSeatMap(flight, date);
    const seatLookup = new Map(seatMap.map((s) => [s.seatNumber, s]));
    for (const seatNumber of seats) {
      const seat = seatLookup.get(seatNumber);
      if (!seat || seat.cabin !== cabin) return res.status(400).json({ error: `${i + 1}구간 ${seatNumber} 좌석은 선택한 등급과 맞지 않습니다.` });
      if (!seat.available) return res.status(409).json({ error: `${i + 1}구간 ${seatNumber} 좌석은 이미 예약되었습니다.` });
    }
    const segCost = Math.round(flight.price * CABIN_MULTIPLIERS[cabin] * passengers);
    totalCost += segCost;
    resolved.push({ flight, date, seats, segCost });
  }

  try {
    const createdBookings = db.transaction(() => {
      const member = getMember(username);
      if (member.balance < totalCost) throw new Error(`마일리지가 부족합니다. 총 필요 마일리지: ${totalCost.toLocaleString()} M`);
      const groupRef = "RM" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
      const createdAt = now();
      db.prepare("UPDATE members SET balance = balance - ? WHERE username = ?").run(totalCost, username);
      db.prepare("INSERT INTO mileage_history (username, amount, reason, created_at) VALUES (?, ?, ?, ?)").run(username, -totalCost, `다구간 항공권 구매 (${groupRef}, ${resolved.length}구간)`, createdAt);
      const list = [];
      resolved.forEach((item, idx) => {
        const bookingRef = `${groupRef}-${idx + 1}`;
        const segRequestId = `${requestId}-${idx + 1}`;
        const result = db.prepare(`
          INSERT INTO bookings (booking_ref, request_id, username, passenger_name, flight_id, origin, destination, departure_date, return_date, trip_type, passengers, cabin, mileage_cost, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'MULTI CITY', ?, ?, ?, 'PENDING', ?)
        `).run(bookingRef, segRequestId, username, passengerName, item.flight.id, item.flight.from, item.flight.to, item.date, passengers, cabin, item.segCost, createdAt);
        const bookingId = result.lastInsertRowid;
        const insertSeat = db.prepare("INSERT INTO booking_seats (booking_id, flight_id, departure_date, seat_number, cabin, aircraft, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
        for (const seatNumber of item.seats) insertSeat.run(bookingId, item.flight.id, item.date, seatNumber, cabin, item.flight.aircraft, createdAt);
        const saved = db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId);
        list.push({ ...saved, seats: getBookingSeats(bookingId) });
      });
      return { groupRef, list };
    })();
    const routeSummary = resolved.map((r, i) => `${i + 1}구간: ${r.flight.from}→${r.flight.to} (${r.flight.id}, ${r.date}, ${r.seats.join("/")})`).join("\n");
    await sendDiscordWebhook({
      title: "✈️ 신규 다구간(MULTI CITY) 예약 접수",
      description: `**${username}** 님의 다구간 예약(**${createdBookings.groupRef}**)이 접수되었습니다.`,
      color: 0xF5D778,
      fields: [
        { name: "구간 정보", value: routeSummary, inline: false },
        { name: "탑승객", value: `${passengerName} (${passengers}명)`, inline: true },
        { name: "좌석 등급", value: cabin, inline: true },
        { name: "총 사용 마일리지", value: `${totalCost.toLocaleString()} M`, inline: true }
      ]
    });
    res.json({ success: true, groupRef: createdBookings.groupRef, bookings: createdBookings.list });
  } catch (error) {
    res.status(400).json({ error: error.message || "다구간 예약에 실패했습니다." });
  }
});

app.get("/api/bookings/:username", (req, res) => {
  const username = cleanUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "회원 아이디가 필요합니다." });
  const bookings = db.prepare("SELECT * FROM bookings WHERE username = ? ORDER BY rowid DESC").all(username);
  res.json(bookings.map((booking) => ({ ...booking, seats: getBookingSeats(booking.id) })));
});

app.get("/api/booking/:bookingRef", (req, res) => {
  const bookingRef = String(req.params.bookingRef || "").trim().slice(0, 100);
  const booking = db.prepare("SELECT * FROM bookings WHERE booking_ref = ?").get(bookingRef);
  if (!booking) return res.status(404).json({ error: "예약 정보를 찾을 수 없습니다." });
  res.json({ booking: { ...booking, seats: getBookingSeats(booking.id) }, demo: true });
});

// =====================================================
// NIGHTBOT
// =====================================================

app.get("/api/nightbot", (req, res) => {
  try {
    const { token, user, command } = req.query;
    if (!process.env.NIGHTBOT_SECRET || !safeCompare(token, process.env.NIGHTBOT_SECRET)) {
      return res.status(401).send("인증에 실패했습니다.");
    }
    const username = cleanUsername(user);
    const rawCmd = String(command || "").trim().replace(/^!/, "").toLowerCase();
    let cmd = rawCmd;
    if (rawCmd === "checkin" || rawCmd === "check-in") cmd = "출석";
    if (rawCmd === "mileage" || rawCmd === "miles") cmd = "마일리지";
    if (!username) return res.send("사용자 이름을 확인해 주세요.");
    if (cmd !== "출석" && cmd !== "마일리지") return res.send("지원하지 않는 명령어입니다.");

    const lastClaim = db.prepare("SELECT claimed_at FROM claims WHERE username = ? ORDER BY rowid DESC LIMIT 1").get(username);
    const oneHour = 60 * 60 * 1000;
    const lastTime = lastClaim?.claimed_at ? new Date(lastClaim.claimed_at).getTime() : 0;
    const elapsed = Number.isFinite(lastTime) && lastTime > 0 ? Date.now() - lastTime : oneHour;

    if (cmd === "출석" && elapsed < oneHour) return res.send("아직 출석 보상을 받을 수 없습니다. 1시간 후 다시 시도해 주세요.");
    if (cmd === "마일리지" && elapsed < oneHour) {
      const member = getMember(username);
      const penalty = Math.min(20, member.balance);
      if (penalty > 0) addMileage(username, -penalty, "마일리지 명령어 조기 사용 패널티");
      return res.send(penalty > 0 ? `아직 1시간이 지나지 않았습니다. ${penalty}마일이 차감되었습니다.` : "아직 1시간이 지나지 않았습니다. 마일리지가 부족해 차감되지 않았습니다.");
    }
    const reward = cmd === "출석" ? 100 : 50;
    const claimTransaction = db.transaction(() => {
      addMileage(username, reward, cmd === "출석" ? "출석 보상" : "마일리지 명령어 보상");
      db.prepare("INSERT INTO claims (username, command, claimed_at) VALUES (?, ?, ?)").run(username, cmd, now());
    });
    claimTransaction();
    return res.send(`${username}님 ${reward}마일이 적립되었습니다!`);
  } catch (error) {
    console.error("[Nightbot API Error]", error);
    return res.status(500).send(`서버 오류가 발생했습니다: ${error.message}`);
  }
});

// =====================================================
// ADMIN ROUTES
// =====================================================

app.post("/api/admin/login", (req, res) => {
  const ip = req.ip || "unknown";
  const attempts = loginAttempts.get(ip) || { count: 0, time: Date.now() };
  if (Date.now() - attempts.time > 15 * 60 * 1000) { attempts.count = 0; attempts.time = Date.now(); }
  if (attempts.count >= 5) return res.status(429).json({ error: "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요." });
  const username = String(req.body.username || req.body.id || "");
  const password = String(req.body.password || "");
  const valid = ADMIN_USERNAME && ADMIN_PASSWORD && safeCompare(username, ADMIN_USERNAME) && safeCompare(password, ADMIN_PASSWORD);
  if (!valid) {
    attempts.count += 1;
    loginAttempts.set(ip, attempts);
    return res.status(401).json({ error: "관리자 아이디 또는 비밀번호가 올바르지 않습니다." });
  }
  loginAttempts.delete(ip);
  res.json({ success: true, token: createToken() });
});

app.get("/api/admin/me", requireAdmin, (req, res) => res.json({ authenticated: true }));
app.post("/api/admin/logout", requireAdmin, (req, res) => { sessions.delete(req.adminToken); res.json({ success: true }); });

app.get("/api/admin/products", requireAdmin, (req, res) => {
  res.json(db.prepare("SELECT * FROM products ORDER BY rowid DESC").all());
});

app.post("/api/admin/products", requireAdmin, (req, res) => {
  const { name, description = "", category = "GENERAL", price, stock = -1 } = req.body;
  const numericPrice = Number(price);
  const numericStock = Number(stock);
  if (!String(name || "").trim() || !Number.isSafeInteger(numericPrice) || numericPrice < 0 || !Number.isInteger(numericStock) || numericStock < -1) {
    return res.status(400).json({ error: "상품 이름, 가격, 재고를 확인해 주세요." });
  }
  const result = db.prepare("INSERT INTO products (name, description, category, price, stock, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)").run(String(name).trim().slice(0, 120), String(description).slice(0, 500), String(category).slice(0, 50), numericPrice, numericStock, now());
  res.json({ success: true, id: result.lastInsertRowid });
});

app.put("/api/admin/products/:id", requireAdmin, (req, res) => {
  const { name, description = "", category = "GENERAL", price, stock = -1, active = 1 } = req.body;
  const numericPrice = Number(price);
  const numericStock = Number(stock);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !String(name || "").trim() || !Number.isSafeInteger(numericPrice) || numericPrice < 0 || !Number.isInteger(numericStock) || numericStock < -1) {
    return res.status(400).json({ error: "상품 정보를 확인해 주세요." });
  }
  const result = db.prepare("UPDATE products SET name = ?, description = ?, category = ?, price = ?, stock = ?, active = ? WHERE id = ?").run(String(name).trim().slice(0, 120), String(description).slice(0, 500), String(category).slice(0, 50), numericPrice, numericStock, active ? 1 : 0, id);
  if (result.changes === 0) return res.status(404).json({ error: "상품을 찾을 수 없습니다." });
  res.json({ success: true });
});

app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "올바른 상품 번호가 아닙니다." });
  }
  const result = db.prepare("DELETE FROM products WHERE id = ?").run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "상품을 찾을 수 없습니다." });
  }
  res.json({ success: true });
});

app.get("/api/admin/orders", requireAdmin, (req, res) => {
  res.json(db.prepare("SELECT * FROM orders ORDER BY rowid DESC").all());
});

app.patch("/api/admin/orders/:id", requireAdmin, async (req, res) => {
  const allowed = ["PENDING", "APPROVED", "COMPLETED", "CANCELLED"];
  const status = String(req.body.status || "").toUpperCase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !allowed.includes(status)) return res.status(400).json({ error: "올바르지 않은 주문 상태입니다." });
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!order) return res.status(404).json({ error: "주문을 찾을 수 없습니다." });
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, id);
  await sendDiscordWebhook({
    title: "📦 마일리지 샵 주문 상태 변경",
    description: `주문 **#${id}**의 상태가 변경되었습니다.`,
    color: status === "CANCELLED" ? 0xFF5555 : 0x77D6A0,
    fields: [
      { name: "회원", value: order.username, inline: true },
      { name: "상품명", value: order.product_name, inline: true },
      { name: "변경 상태", value: status, inline: true }
    ]
  });
  res.json({ success: true });
});

app.get("/api/admin/members", requireAdmin, (req, res) => {
  res.json(db.prepare("SELECT username, balance FROM members ORDER BY balance DESC").all());
});

app.put("/api/admin/career/:username", requireAdmin, (req, res) => {
  const username = cleanUsername(req.params.username);
  const title = String(req.body.title || req.body.career || "").trim();
  if (!username || !title) return res.status(400).json({ error: "회원과 직책을 확인해 주세요." });
  if (title === "NONE") { db.prepare("DELETE FROM member_careers WHERE username = ?").run(username); return res.json({ success: true }); }
  db.prepare("INSERT INTO member_careers (username, title, updated_at) VALUES (?, ?, ?) ON CONFLICT(username) DO UPDATE SET title = excluded.title, updated_at = excluded.updated_at").run(username, title, now());
  res.json({ success: true });
});

app.post("/api/admin/mileage", requireAdmin, (req, res) => {
  const username = cleanUsername(req.body.username);
  const amount = Number(req.body.amount);
  const reason = String(req.body.reason || "관리자 마일리지 조정").slice(0, 200);
  if (!username || !Number.isSafeInteger(amount) || amount === 0) return res.status(400).json({ error: "회원 아이디와 올바른 마일리지 금액을 입력해 주세요." });
  const transaction = db.transaction(() => {
    const member = getMember(username);
    if (member.balance + amount < 0) throw new Error("마일리지 잔액은 0보다 작을 수 없습니다.");
    addMileage(username, amount, reason);
  });
  try { transaction(); res.json({ success: true }); } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get("/api/admin/bookings", requireAdmin, (req, res) => {
  const bookings = db.prepare(`
    SELECT * FROM bookings
    ORDER BY CASE status WHEN 'PENDING' THEN 1 WHEN 'APPROVED' THEN 2 WHEN 'WAITING' THEN 3 WHEN 'IN_PROGRESS' THEN 4 WHEN 'COMPLETED' THEN 5 WHEN 'CANCELLED' THEN 6 ELSE 7 END, id DESC
  `).all();
  res.json(bookings.map((booking) => ({ ...booking, seats: getBookingSeats(booking.id) })));
});

app.patch("/api/admin/bookings/:id/status", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || "").toUpperCase();
  const allowedStatuses = ["PENDING", "APPROVED", "WAITING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "잘못된 예약 번호입니다." });
  if (!allowedStatuses.includes(status)) return res.status(400).json({ error: "올바른 운항 상태가 아닙니다." });
  try {
    const update = db.transaction(() => {
      const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
      if (!booking) throw new Error("예약을 찾을 수 없습니다.");
      db.prepare("UPDATE bookings SET status = ? WHERE id = ?").run(status, id);
      if (status === "CANCELLED") db.prepare("DELETE FROM booking_seats WHERE booking_id = ?").run(id);
      return db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
    });
    const booking = update();
    const bookingSeats = getBookingSeats(booking.id);
    const statusLabels = { PENDING: "예약 접수", APPROVED: "예약 승인", WAITING: "운항 대기", IN_PROGRESS: "운항 중", COMPLETED: "운항 완료", CANCELLED: "예약 취소" };
    await sendDiscordWebhook({
      title: "🛫 항공편 운항 상태 업데이트",
      description: `예약 **${booking.booking_ref}** 상태가 **${statusLabels[status] || status}** 로 변경되었습니다.`,
      color: status === "CANCELLED" ? 0xFF5555 : 0x8BC5FF,
      fields: [
        { name: "예약 번호", value: booking.booking_ref, inline: true },
        { name: "항공편", value: `${booking.flight_id} (${booking.origin} → ${booking.destination})`, inline: true },
        { name: "탑승객", value: booking.passenger_name, inline: true },
        { name: "출발일", value: booking.departure_date, inline: true },
        { name: "좌석", value: bookingSeats.map((s) => s.seatNumber).join(", ") || "-", inline: true },
        { name: "운항 상태", value: statusLabels[status] || status, inline: true }
      ]
    });
    res.json({ success: true, booking: { ...booking, seats: bookingSeats } });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/admin/seats", requireAdmin, (req, res) => {
  const flightId = String(req.query.flightId || "").toUpperCase();
  const date = String(req.query.date || "");
  if (!flightId || !isValidDate(date)) return res.status(400).json({ error: "항공편 번호와 날짜가 필요합니다." });
  const flight = findBookableFlight(flightId, date);
  if (!flight) return res.status(404).json({ error: "항공편을 찾을 수 없습니다." });
  const seatMap = generateSeatMap(flight, date);
  const bookingSeats = db.prepare(`
    SELECT bs.seat_number AS seatNumber, bs.cabin, bs.booking_id AS bookingId,
           b.booking_ref AS bookingRef, b.username, b.passenger_name AS passengerName, b.status
    FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
    WHERE bs.flight_id = ? AND bs.departure_date = ? AND b.status != 'CANCELLED'
    ORDER BY bs.seat_number
  `).all(flightId, date);
  res.json({ flight, seats: seatMap, bookings: bookingSeats });
});

// =====================================================
// START SERVER
// =====================================================

app.listen(PORT, "0.0.0.0", () => {
  console.log("------------------------------------");
  console.log("REGALIA AIRLINES");
  console.log("MILEAGE & BOOKING SYSTEM");
  console.log(`Server running on port ${PORT}`);
  console.log("FLEET:", AIRCRAFT.join(", "));
  console.log("AIRPORTS:", AIRPORT_CODES.length);
  console.log("SEAT SELECTION: ENABLED");
  console.log("MULTI CITY: ENABLED");
  console.log("DISCORD WEBHOOK:", Boolean(DISCORD_WEBHOOK_URL));
  console.log("NIGHTBOT:", Boolean(process.env.NIGHTBOT_SECRET));
  console.log("ADMIN:", Boolean(ADMIN_USERNAME && ADMIN_PASSWORD));
  console.log("------------------------------------");
});