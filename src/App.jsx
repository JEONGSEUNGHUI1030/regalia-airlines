import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Plane, Menu, X, Globe2, ArrowRight, ArrowLeft, Search,
  Coins, History, RefreshCw, UserRound, ShoppingBag, Crown,
  Award, Package, ShieldCheck, LogOut, Plus, ClipboardList,
  Ticket, CalendarDays, Trash2
} from "lucide-react";
import "./App.css";

const API =
  "https://stunning-space-cod-x5px9gv4pxwvf6vrw-5173.app.github.dev"
    .replace("-5173.", "-3001.");

const DEFAULT_USER = "@REGALIAAIRLINES";

const AIRPORTS = [
  { code: "ICN", city: "Seoul Incheon" },
  { code: "GMP", city: "Seoul Gimpo" },
  { code: "CJU", city: "Jeju" },
  { code: "PUS", city: "Busan Gimhae" },
  { code: "DXB", city: "Dubai" },
  { code: "NRT", city: "Tokyo Narita" },
  { code: "HND", city: "Tokyo Haneda" },
  { code: "LHR", city: "London Heathrow" },
  { code: "JFK", city: "New York" },
  { code: "SIN", city: "Singapore" },
  { code: "CDG", city: "Paris" },
  { code: "FRA", city: "Frankfurt" },
  { code: "SYD", city: "Sydney" },
  { code: "EICK", city: "Cork" },
  { code: "EGGP", city: "Liverpool" },
  { code: "EGFF", city: "Cardiff" },
  { code: "EGSS", city: "London Stansted" },
  { code: "EHRD", city: "Rotterdam" },
  { code: "EHAM", city: "Amsterdam" },
  { code: "LFPB", city: "Paris Le Bourget" },
  { code: "EDDK", city: "Cologne Bonn" },
  { code: "EDDS", city: "Stuttgart" },
  { code: "EDDP", city: "Leipzig/Halle" },
  { code: "LKKV", city: "Karlovy Vary" },
  { code: "EDDM", city: "Munich" },
  { code: "LOWS", city: "Salzburg" },
  { code: "ESSA", city: "Stockholm Arlanda" },
  { code: "LFMN", city: "Nice" },
  { code: "LFBB", city: "Bordeaux (LFBD)" },
  { code: "LECO", city: "A Coruna" },
  { code: "LEMD", city: "Madrid" },
  { code: "LESU", city: "Andorra–La Seu" },
  { code: "LPFR", city: "Faro" },
  { code: "LEBL", city: "Barcelona" },
  { code: "LPMA", city: "Madeira" },
  { code: "LPPR", city: "Porto" },
  { code: "BIAR", city: "Akureyri" },
  { code: "BIKF", city: "Reykjavik Keflavik" },
  { code: "ENGM", city: "Oslo Gardermoen" },
  { code: "LICJ", city: "Palermo" },
  { code: "LXGB", city: "Gibraltar" },
  { code: "LGAV", city: "Athens" },
  { code: "LSZH", city: "Zurich" },
  { code: "LOWI", city: "Innsbruck" }
];

const TIERS = [
  { name: "STANDARD", min: 0 },
  { name: "SILVER", min: 10000 },
  { name: "GOLD", min: 50000 },
  { name: "PLATINUM", min: 100000 },
  { name: "DIAMOND", min: 250000 }
];

const CABIN_MULTIPLIERS = {
  ECONOMY: 1,
  PREMIUM_ECONOMY: 1.5,
  BUSINESS: 2,
  FIRST: 3
};

const CABIN_LABELS = {
  ECONOMY: "ECONOMY",
  PREMIUM_ECONOMY: "PREMIUM ECONOMY",
  BUSINESS: "BUSINESS",
  FIRST: "FIRST CLASS"
};

const BOOKING_STATUSES = [
  { value: "PENDING", label: "예약 접수" },
  { value: "APPROVED", label: "예약 승인" },
  { value: "WAITING", label: "운항 대기" },
  { value: "IN_PROGRESS", label: "운항 중" },
  { value: "COMPLETED", label: "운항 완료" },
  { value: "CANCELLED", label: "예약 취소" }
];

const formatNumber = (value) => Number(value || 0).toLocaleString("ko-KR");
const formatCabin = (cabin) => CABIN_LABELS[cabin] || cabin || "ECONOMY";

const formatAircraftLabel = (aircraft) => {
  const shortName = String(aircraft || "B787-10")
    .replace("Airbus A380-800", "A380-800")
    .replace("Boeing 787-10", "B787-10")
    .replace("Boeing 747-8i", "B747-8i")
    .replace("Airbus A330-300", "A330-300")
    .replace("Airbus A330-200", "A330-200")
    .replace("Airbus A321LR", "A321LR")
    .replace("Airbus A320neo", "A320neo");

  return `REGALIA AIRLINES ${shortName}`;
};

const getSeatNumbers = (seats) => {
  if (!Array.isArray(seats)) return [];
  return seats
    .map((seat) => (typeof seat === "string" ? seat : seat?.seatNumber || seat?.seat_number || ""))
    .filter(Boolean);
};

async function api(path, options = {}, token = "") {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || data.error || `요청 실패 (${response.status})`);
  }
  return data;
}

function SectionTitle({ eyebrow, title, description }) {
  return (
    <div className="section-title">
      {eyebrow && <p className="section-eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
    </div>
  );
}

function Notice({ children, error = false }) {
  if (!children) return null;
  return (
    <div
      style={{
        padding: 14,
        margin: "16px 0",
        border: "1px solid #D4AF37",
        borderRadius: 8,
        color: error ? "#ff8585" : "#D4AF37",
        background: "#101827"
      }}
    >
      {children}
    </div>
  );
}

function StatusLabel({ status }) {
  const labels = {
    ...Object.fromEntries(BOOKING_STATUSES.map((item) => [item.value, item.label])),
    CONFIRMED: "기존 예약 확정"
  };
  const colors = {
    PENDING: "#F5D778",
    APPROVED: "#8BC5FF",
    WAITING: "#C5A3FF",
    IN_PROGRESS: "#FFB86B",
    COMPLETED: "#77D6A0",
    CANCELLED: "#FF8585",
    CONFIRMED: "#D4AF37"
  };
  return <strong style={{ color: colors[status] || "#D4AF37" }}>{labels[status] || status || "UNKNOWN"}</strong>;
}

function DigitalTicket({ booking, onClose }) {
  if (!booking) return null;
  const seatNumbers = getSeatNumbers(booking.seats);

  return (
    <div
      className="mileage-history"
      style={{
        marginTop: 25,
        border: "1px solid #D4AF37",
        borderRadius: 15,
        padding: 22,
        background: "#101827"
      }}
    >
      <div style={{ textAlign: "center" }}>
        <Plane size={34} color="#D4AF37" />
        <p style={{ color: "#D4AF37", letterSpacing: 3, marginTop: 12 }}>REGALIA AIRLINES</p>
        <h2 style={{ color: "#F5D778" }}>ELECTRONIC TICKET</h2>
        <p style={{ color: "#ffb86b", fontWeight: 700 }}>DEMO — NOT VALID FOR TRAVEL</p>
      </div>

      <div style={{ borderTop: "1px dashed #D4AF37", borderBottom: "1px dashed #D4AF37", padding: "20px 0", margin: "20px 0" }}>
        <p style={{ color: "#AAA18E", fontSize: 12 }}>BOOKING REFERENCE</p>
        <h2 style={{ color: "#F5D778", letterSpacing: 2 }}>{booking.booking_ref}</h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 20, marginTop: 25 }}>
          <div><p>FROM</p><h2>{booking.origin}</h2></div>
          <div><p>TO</p><h2>{booking.destination}</h2></div>
          <div><p>FLIGHT</p><strong>{booking.flight_id}</strong></div>
          <div><p>DATE</p><strong>{booking.departure_date}</strong></div>
          <div><p>PASSENGER</p><strong>{booking.passenger_name}</strong></div>
          <div><p>CLASS</p><strong>{formatCabin(booking.cabin)}</strong></div>
          <div><p>PASSENGERS</p><strong>{booking.passengers}</strong></div>
          <div><p>SEATS</p><strong>{seatNumbers.length ? seatNumbers.join(", ") : "NOT ASSIGNED"}</strong></div>
          <div><p>STATUS</p><StatusLabel status={booking.status} /></div>
        </div>
        {booking.return_date && <p style={{ marginTop: 16 }}>RETURN: {booking.return_date}</p>}
      </div>

      <div style={{ textAlign: "center" }}>
        <h3 style={{ color: "#D4AF37" }}>DIGITAL BOARDING PASS</h3>
        <div style={{ background: "#fff", borderRadius: 10, display: "inline-block", padding: 16, margin: "18px 0" }}>
          <QRCodeSVG value={`REGALIA-DEMO:${booking.booking_ref}`} size={190} level="H" />
        </div>
        <p style={{ fontSize: 12, color: "#AAA18E" }}>QR CODE FOR REGALIA DEMO BOOKING ONLY</p>
        <p style={{ fontSize: 12, color: "#ffb86b", marginTop: 10 }}>실제 항공권, 공항 체크인 또는 탑승에 사용할 수 없습니다.</p>
      </div>

      <div style={{ textAlign: "center", marginTop: 20 }}>
        <button className="back-button" onClick={onClose}>CLOSE TICKET</button>
      </div>
    </div>
  );
}

function CabinSeatMap({ seats, cabin, aircraft, layoutInfo, selectedSeats, onToggleSeat }) {
  const cabinSeats = seats
    .filter((seat) => seat.cabin === cabin)
    .sort((a, b) => {
      if (Number(a.row) !== Number(b.row)) return Number(a.row) - Number(b.row);
      return String(a.letter).localeCompare(String(b.letter));
    });

  if (cabinSeats.length === 0) {
    return (
      <p style={{ color: "#AAA18E", marginTop: 12 }}>
        선택한 기종에는 {formatCabin(cabin)} 좌석이 운영되지 않습니다. 다른 좌석 등급을 선택해 주세요.
      </p>
    );
  }

  const columnGroups = layoutInfo?.columnGroups;
  if (Array.isArray(columnGroups) && columnGroups.length > 0) {
    const rowsMap = new Map();
    for (const seat of cabinSeats) {
      if (!rowsMap.has(seat.row)) rowsMap.set(seat.row, new Map());
      rowsMap.get(seat.row).set(seat.letter, seat);
    }

    const rowNumbers = Array.from(rowsMap.keys()).sort((a, b) => a - b);
    const isSuite = cabin === "FIRST" || cabin === "BUSINESS";
    const seatWidth = isSuite ? 42 : 36;

    return (
      <div style={{ marginTop: 16 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14, fontSize: 12 }}>
          {layoutInfo.deck && (
            <span style={{ padding: "4px 10px", borderRadius: 999, background: "#1B263B", border: "1px solid #D4AF37", color: "#F5D778", fontWeight: 700, letterSpacing: 1 }}>
              {layoutInfo.deck}
            </span>
          )}
          {layoutInfo.configuration && (
            <span style={{ padding: "4px 10px", borderRadius: 999, background: "#101827", border: "1px solid #455064", color: "#AAA18E", fontWeight: 700 }}>
              {formatAircraftLabel(aircraft)} · {layoutInfo.configuration}
            </span>
          )}
        </div>

        <div style={{ maxHeight: 440, overflowY: "auto", overflowX: "auto", padding: "14px 10px", background: "#0B1322", borderRadius: 10, border: "1px solid #263248" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, marginBottom: 10, minWidth: "max-content" }}>
            <span style={{ width: 28 }} />
            {columnGroups.map((group, groupIdx) => (
              <div key={groupIdx} style={{ display: "flex", gap: 5 }}>
                {group.map((letter) => (
                  <span key={letter} style={{ width: seatWidth, textAlign: "center", fontSize: 11, color: "#AAA18E", fontWeight: 700 }}>
                    {letter}
                  </span>
                ))}
              </div>
            ))}
            <span style={{ width: 28 }} />
          </div>

          <div style={{ display: "grid", gap: 6, minWidth: "max-content" }}>
            {rowNumbers.map((rowNum, idx) => {
              const rowSeats = rowsMap.get(rowNum);
              const prevRow = idx > 0 ? rowNumbers[idx - 1] : rowNum;
              const hasGap = rowNum - prevRow > 1;

              return (
                <div key={rowNum}>
                  {hasGap && (
                    <div style={{ textAlign: "center", fontSize: 10, letterSpacing: 1.5, color: "#7E8A9E", padding: "6px 0", margin: "4px 0", borderTop: "1px dashed #263248", borderBottom: "1px dashed #263248" }}>
                      GALLEY / LAVATORY / EXIT
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16 }}>
                    <span style={{ width: 28, textAlign: "right", fontSize: 11, color: "#7E8A9E", fontWeight: 700 }}>{rowNum}</span>
                    {columnGroups.map((group, groupIdx) => (
                      <div key={groupIdx} style={{ display: "flex", gap: 5 }}>
                        {group.map((letter) => {
                          const seat = rowSeats.get(letter);
                          if (!seat) return <span key={letter} style={{ width: seatWidth, height: isSuite ? 34 : 30, display: "inline-block" }} />;
                          const selected = selectedSeats.includes(seat.seatNumber);
                          return (
                            <button
                              key={seat.seatNumber}
                              type="button"
                              disabled={!seat.available}
                              onClick={() => onToggleSeat(seat)}
                              style={{
                                width: seatWidth,
                                height: isSuite ? 34 : 30,
                                padding: 0,
                                borderRadius: isSuite ? 7 : 5,
                                border: selected ? "1px solid #F5D778" : isSuite && seat.available ? "1px solid #8A722B" : "1px solid #455064",
                                background: !seat.available ? "#252B35" : selected ? "#D4AF37" : "#173D32",
                                color: !seat.available ? "#777" : selected ? "#080F1D" : "#FFFFFF",
                                fontWeight: 700,
                                cursor: seat.available ? "pointer" : "not-allowed",
                                fontSize: 10
                              }}
                            >
                              {seat.seatNumber}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                    <span style={{ width: 28, textAlign: "left", fontSize: 11, color: "#7E8A9E", fontWeight: 700 }}>{rowNum}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

// ADMIN PAGE
function AdminPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem("regalia-admin") || "");
  const [adminUsername, setAdminUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState(false);
  const [busy, setBusy] = useState(false);

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [members, setMembers] = useState([]);
  const [bookings, setBookings] = useState([]);

  const [productForm, setProductForm] = useState({ name: "", description: "", price: "", stock: "-1" });
  const [mileageForm, setMileageForm] = useState({ username: "", amount: "", reason: "" });
  const [careerForm, setCareerForm] = useState({ username: "", career: "PILOT" });

  const notify = (text, isError = false) => {
    setMessage(text);
    setErrorMessage(isError);
  };

  const loadAdmin = async (activeToken = token) => {
    if (!activeToken) return;
    setBusy(true);
    try {
      await api("/api/admin/me", {}, activeToken);
      const [productData, orderData, memberData, bookingData] = await Promise.all([
        api("/api/admin/products", {}, activeToken),
        api("/api/admin/orders", {}, activeToken),
        api("/api/admin/members", {}, activeToken),
        api("/api/admin/bookings", {}, activeToken)
      ]);
      setProducts(Array.isArray(productData) ? productData : []);
      setOrders(Array.isArray(orderData) ? orderData : []);
      setMembers(Array.isArray(memberData) ? memberData : []);
      setBookings(Array.isArray(bookingData) ? bookingData : []);
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (token) loadAdmin(token);
  }, []);

  const login = async (event) => {
    event.preventDefault();
    setBusy(true);
    notify("");
    try {
      const result = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ username: adminUsername, password })
      });
      if (!result.token) throw new Error("로그인 토큰을 받지 못했습니다.");
      sessionStorage.setItem("regalia-admin", result.token);
      setToken(result.token);
      setPassword("");
      notify("관리자 로그인 성공");
      await loadAdmin(result.token);
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    try { await api("/api/admin/logout", { method: "POST" }, token); } catch {}
    sessionStorage.removeItem("regalia-admin");
    setToken("");
    setProducts([]); setOrders([]); setMembers([]); setBookings([]);
    notify("로그아웃되었습니다.");
  };

  const addProduct = async (event) => {
    event.preventDefault();
    try {
      setBusy(true);
      await api("/api/admin/products", { method: "POST", body: JSON.stringify({ ...productForm, price: Number(productForm.price), stock: Number(productForm.stock) }) }, token);
      setProductForm({ name: "", description: "", price: "", stock: "-1" });
      notify("상품이 등록되었습니다.");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const changeProduct = async (product) => {
    const nextPrice = window.prompt("새로운 마일리지 가격", String(product.price));
    if (nextPrice === null) return;
    const nextStock = window.prompt("재고 수량 (-1은 무제한)", String(product.stock));
    if (nextStock === null) return;
    try {
      setBusy(true);
      await api(`/api/admin/products/${product.id}`, { method: "PUT", body: JSON.stringify({ ...product, price: Number(nextPrice), stock: Number(nextStock) }) }, token);
      notify("상품이 수정되었습니다.");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const deleteProduct = async (product) => {
    if (!window.confirm(`"${product.name}" 상품을 정말 삭제할까요?`)) return;
    try {
      setBusy(true);
      await api(`/api/admin/products/${product.id}`, { method: "DELETE" }, token);
      notify("상품이 삭제되었습니다.");
      await loadAdmin();
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBusy(false);
    }
  };

  const changeOrder = async (order, status) => {
    try {
      setBusy(true);
      await api(`/api/admin/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ status }) }, token);
      notify("주문 상태가 변경되었습니다.");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const changeBookingStatus = async (booking, status) => {
    const statusLabel = BOOKING_STATUSES.find((item) => item.value === status)?.label || status;
    if (!window.confirm(`${booking.booking_ref}\n예약 상태를 "${statusLabel}"(으)로 변경할까요?`)) return;
    try {
      setBusy(true);
      await api(`/api/admin/bookings/${booking.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }, token);
      notify("항공편 운항 상태가 변경되었습니다.");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const adjustMileage = async (event) => {
    event.preventDefault();
    try {
      setBusy(true);
      await api("/api/admin/mileage", { method: "POST", body: JSON.stringify({ username: mileageForm.username, amount: Number(mileageForm.amount), reason: mileageForm.reason }) }, token);
      setMileageForm({ username: "", amount: "", reason: "" });
      notify("마일리지 조정 완료");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const assignCareer = async (event) => {
    event.preventDefault();
    try {
      setBusy(true);
      await api(`/api/admin/career/${encodeURIComponent(careerForm.username)}`, { method: "PUT", body: JSON.stringify({ title: careerForm.career }) }, token);
      setCareerForm({ username: "", career: "PILOT" });
      notify("커리어가 배정되었습니다.");
      await loadAdmin();
    } catch (error) { notify(error.message, true); } finally { setBusy(false); }
  };

  const totalMileage = members.reduce((sum, member) => sum + Number(member.balance || 0), 0);
  const completedOrders = orders.filter((order) => order.status === "COMPLETED");
  const completedBookings = bookings.filter((booking) => booking.status === "COMPLETED");
  const activeBookings = bookings.filter((booking) => !["COMPLETED", "CANCELLED"].includes(booking.status));

  if (!token) {
    return (
      <main className="admin-section">
        <div className="admin-container" style={{ maxWidth: 480 }}>
          <div className="admin-card">
            <div style={{ textAlign: "center", marginBottom: 28 }}>
              <ShieldCheck size={42} color="#D4AF37" />
              <h1 className="admin-title">REGALIA ADMIN</h1>
              <p>Administrator Authentication</p>
            </div>
            <form onSubmit={login}>
              <label>ADMIN USERNAME</label>
              <input value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} placeholder="관리자 아이디" required />
              <label>ADMIN PASSWORD</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="관리자 비밀번호" required />
              <button className="gold-button" type="submit" disabled={busy}>{busy ? "SIGNING IN..." : "ADMIN LOGIN"}</button>
            </form>
            <Notice error={errorMessage}>{message}</Notice>
            <button className="back-button" onClick={() => (window.location.href = "/")} style={{ marginTop: 20 }}>
              <ArrowLeft size={16} /> BACK TO WEBSITE
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-section">
      <div className="admin-container">
        <div className="admin-header" style={headerStyle}>
          <div>
            <p className="section-eyebrow">REGALIA AIRLINES</p>
            <h1 className="admin-title">ADMIN CONTROL CENTER</h1>
            <p>Airline Management System</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="back-button" onClick={() => loadAdmin()} disabled={busy}><RefreshCw size={16} /> REFRESH</button>
            <button className="back-button" onClick={logout}><LogOut size={16} /> LOG OUT</button>
          </div>
        </div>
        <Notice error={errorMessage}>{message}</Notice>

        <section className="admin-dashboard">
          <div className="admin-section-heading"><h2>OVERVIEW</h2><p>REGALIA AIRLINES performance summary</p></div>
          <div className="admin-grid" style={statsGridStyle}>
            {[
              ["TOTAL MEMBERS", members.length, "MEMBERS"],
              ["TOTAL MILEAGE", formatNumber(totalMileage), "MILES"],
              ["TOTAL PRODUCTS", products.length, "PRODUCTS"],
              ["TOTAL ORDERS", orders.length, "ORDERS"],
              ["COMPLETED ORDERS", completedOrders.length, "ORDERS"],
              ["TOTAL BOOKINGS", bookings.length, "BOOKINGS"],
              ["ACTIVE BOOKINGS", activeBookings.length, "BOOKINGS"],
              ["COMPLETED FLIGHTS", completedBookings.length, "FLIGHTS"]
            ].map(([title, value, unit]) => (
              <div className="admin-card" key={title}>
                <p style={statLabelStyle}>{title}</p>
                <h2 style={statNumberStyle}>{value}</h2>
                <span style={statUnitStyle}>{unit}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-grid" style={{ marginTop: 30 }}>
          <div className="admin-card">
            <h2 className="admin-card-title"><Plus size={19} /> ADD MILEAGE SHOP PRODUCT</h2>
            <form onSubmit={addProduct}>
              <label>PRODUCT NAME</label>
              <input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required />
              <label>DESCRIPTION</label>
              <textarea value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} />
              <label>PRICE (MILES)</label>
              <input type="number" min="0" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} required />
              <label>STOCK (-1 = UNLIMITED)</label>
              <input type="number" min="-1" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} required />
              <button className="gold-button" disabled={busy}>REGISTER PRODUCT</button>
            </form>
          </div>
          <div className="admin-card">
            <h2 className="admin-card-title"><Coins size={19} /> MILEAGE MANAGEMENT</h2>
            <form onSubmit={adjustMileage}>
              <label>MEMBER USERNAME</label>
              <input value={mileageForm.username} onChange={(e) => setMileageForm({ ...mileageForm, username: e.target.value })} required />
              <label>MILEAGE AMOUNT</label>
              <input type="number" value={mileageForm.amount} onChange={(e) => setMileageForm({ ...mileageForm, amount: e.target.value })} required />
              <label>REASON</label>
              <input value={mileageForm.reason} onChange={(e) => setMileageForm({ ...mileageForm, reason: e.target.value })} required />
              <button className="gold-button" disabled={busy}>ADJUST MILEAGE</button>
            </form>
          </div>
          <div className="admin-card">
            <h2 className="admin-card-title"><Award size={19} /> CAREER MANAGEMENT</h2>
            <form onSubmit={assignCareer}>
              <label>MEMBER USERNAME</label>
              <input value={careerForm.username} onChange={(e) => setCareerForm({ ...careerForm, username: e.target.value })} required />
              <label>CAREER</label>
              <select value={careerForm.career} onChange={(e) => setCareerForm({ ...careerForm, career: e.target.value })}>
                <option value="PILOT">PILOT</option>
                <option value="CABIN CREW">CABIN CREW</option>
                <option value="ENGINEER">ENGINEER</option>
                <option value="MECHANIC">MECHANIC</option>
                <option value="STRATEGIST">STRATEGIST</option>
                <option value="DIRECTOR">DIRECTOR</option>
                <option value="NONE">NONE</option>
              </select>
              <button className="gold-button" disabled={busy}>ASSIGN CAREER</button>
            </form>
          </div>
        </section>

        <section className="admin-card" style={{ marginTop: 28 }}>
          <h2 className="admin-card-title"><Ticket size={19} /> FLIGHT OPERATIONS CONTROL</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>OPERATIONS</th><th>BOOKING REF</th><th>MEMBER</th><th>TYPE</th><th>FLIGHT</th>
                  <th>ROUTE</th><th>DATE</th><th>PASSENGER</th><th>CLASS</th><th>SEATS</th><th>MILEAGE</th><th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id || booking.booking_ref}>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {booking.status === "PENDING" && (
                          <>
                            <button type="button" className="small-gold-button" disabled={busy} onClick={() => changeBookingStatus(booking, "APPROVED")} style={{ background: "#2E7D32", color: "#fff", border: "none" }}>수락</button>
                            <button type="button" className="small-gold-button" disabled={busy} onClick={() => changeBookingStatus(booking, "CANCELLED")} style={{ background: "#8E2424", color: "#fff", border: "none" }}>거절</button>
                          </>
                        )}
                        <select value={BOOKING_STATUSES.some((item) => item.value === booking.status) ? booking.status : "PENDING"} disabled={busy} onChange={(e) => changeBookingStatus(booking, e.target.value)}>
                          {BOOKING_STATUSES.map((status) => (<option key={status.value} value={status.value}>{status.label}</option>))}
                        </select>
                      </div>
                    </td>
                    <td>{booking.booking_ref}</td>
                    <td>{booking.username}</td>
                    <td>{booking.trip_type}</td>
                    <td><strong>{booking.flight_id}</strong></td>
                    <td>{booking.origin} → {booking.destination}</td>
                    <td>{booking.departure_date}</td>
                    <td>{booking.passenger_name}</td>
                    <td>{formatCabin(booking.cabin)}</td>
                    <td>{getSeatNumbers(booking.seats).join(", ") || "-"}</td>
                    <td>{formatNumber(booking.mileage_cost)} M</td>
                    <td><StatusLabel status={booking.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card" style={{ marginTop: 28 }}>
          <h2 className="admin-card-title"><ShoppingBag size={19} /> MILEAGE SHOP ORDERS</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ORDER ID</th><th>MEMBER</th><th>PRODUCT</th><th>PRICE</th><th>STATUS</th><th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>#{order.id}</td>
                    <td>{order.username}</td>
                    <td><strong>{order.product_name}</strong></td>
                    <td>{formatNumber(order.price)} M</td>
                    <td><StatusLabel status={order.status} /></td>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {order.status === "PENDING" && (
                          <>
                            <button type="button" className="small-gold-button" disabled={busy} onClick={() => changeOrder(order, "APPROVED")} style={{ background: "#2E7D32", color: "#fff", border: "none" }}>수락</button>
                            <button type="button" className="small-gold-button" disabled={busy} onClick={() => changeOrder(order, "CANCELLED")} style={{ background: "#8E2424", color: "#fff", border: "none" }}>거절</button>
                          </>
                        )}
                        <select value={order.status} disabled={busy} onChange={(e) => changeOrder(order, e.target.value)}>
                          <option value="PENDING">PENDING</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card" style={{ marginTop: 28 }}>
          <h2 className="admin-card-title"><Package size={19} /> MILEAGE SHOP PRODUCTS</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th><th>NAME</th><th>PRICE</th><th>STOCK</th><th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>#{product.id}</td>
                    <td><strong>{product.name}</strong></td>
                    <td>{formatNumber(product.price)} M</td>
                    <td>{product.stock === -1 ? "UNLIMITED" : product.stock}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="small-gold-button" disabled={busy} onClick={() => changeProduct(product)}>수정</button>
                        <button type="button" className="small-gold-button" disabled={busy} onClick={() => deleteProduct(product)} style={{ background: "#8E2424", color: "#fff", border: "none" }}>삭제</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card" style={{ marginTop: 28 }}>
          <h2 className="admin-card-title"><UserRound size={19} /> REGISTERED MEMBERS & MILEAGE</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>MEMBER USERNAME</th><th>BALANCE</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.username}>
                    <td><strong>{m.username}</strong></td>
                    <td style={{ color: "#F5D778", fontWeight: 700 }}>{formatNumber(m.balance)} M</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

// MAIN WEBSITE
export default function App() {
  const [language, setLanguage] = useState("EN");
  const [menuOpen, setMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState("ROUND TRIP");
  const [from, setFrom] = useState("ICN");
  const [to, setTo] = useState("CJU");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [passengers, setPassengers] = useState(1);
  const [cabin, setCabin] = useState("BUSINESS");

  const [multiSegments, setMultiSegments] = useState([
    { from: "ICN", to: "CJU", date: "", flight: null, seats: [] },
    { from: "CJU", to: "PUS", date: "", flight: null, seats: [] }
  ]);
  const [multiStep, setMultiStep] = useState(0);

  const [showFlights, setShowFlights] = useState(false);
  const [flights, setFlights] = useState([]);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [flightTotal, setFlightTotal] = useState(0);

  const [username, setUsername] = useState(DEFAULT_USER);
  const [member, setMember] = useState(null);
  const [history, setHistory] = useState([]);
  const [membership, setMembership] = useState(null);
  const [career, setCareer] = useState(null);
  const [shopProducts, setShopProducts] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [myBookings, setMyBookings] = useState([]);

  const [loadingMember, setLoadingMember] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);

  const [selectedFlight, setSelectedFlight] = useState(null);
  const [passengerName, setPassengerName] = useState("");
  const [issuedBooking, setIssuedBooking] = useState(null);

  const [seatMap, setSeatMap] = useState([]);
  const [seatLayouts, setSeatLayouts] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatError, setSeatError] = useState("");

  const isAdmin = window.location.pathname === "/admin";
  const t = (english, korean) => (language === "KO" ? korean : english);
  const notify = (text, error = false) => {
    setNotice(text);
    setNoticeError(error);
  };

  useEffect(() => {
    if (isAdmin) return;
    api("/api/products")
      .then((data) => setShopProducts(Array.isArray(data) ? data : data.products || []))
      .catch(() => setShopProducts([]));
  }, [isAdmin]);

  const loadMember = async (event) => {
    if (event) event.preventDefault();
    if (!username.trim()) { notify("회원 아이디를 입력해 주세요.", true); return; }
    setLoadingMember(true);
    notify("");
    try {
      const safeName = encodeURIComponent(username.trim());
      const [mileageResult, historyResult, membershipResult, careerResult, ordersResult, bookingsResult] =
        await Promise.allSettled([
          api(`/api/mileage/${safeName}`),
          api(`/api/history/${safeName}`),
          api(`/api/membership/${safeName}`),
          api(`/api/career/${safeName}`),
          api(`/api/orders/${safeName}`),
          api(`/api/bookings/${safeName}`)
        ]);
      setMember(mileageResult.status === "fulfilled" ? mileageResult.value : null);
      setHistory(historyResult.status === "fulfilled" && Array.isArray(historyResult.value) ? historyResult.value : []);
      setMembership(membershipResult.status === "fulfilled" ? membershipResult.value : null);
      setCareer(careerResult.status === "fulfilled" ? careerResult.value : null);
      setMyOrders(ordersResult.status === "fulfilled" && Array.isArray(ordersResult.value) ? ordersResult.value : []);
      setMyBookings(bookingsResult.status === "fulfilled" && Array.isArray(bookingsResult.value) ? bookingsResult.value : []);
      notify(mileageResult.status === "fulfilled" ? "회원 정보를 불러왔습니다." : "회원 정보를 불러오지 못했습니다.", mileageResult.status !== "fulfilled");
    } finally {
      setLoadingMember(false);
    }
  };

  const buyProduct = async (product) => {
    if (!member) { notify("먼저 마일리지 계정을 조회해 주세요.", true); return; }
    if (!window.confirm(`${product.name} 상품을 구매 신청할까요?`)) return;
    try {
      await api("/api/orders", { method: "POST", body: JSON.stringify({ username, productId: product.id }) });
      notify("상품 구매 신청이 완료되었습니다.");
      await loadMember();
    } catch (error) {
      notify(error.message, true);
    }
  };

  const activeFrom = activeTab === "MULTI CITY" ? multiSegments[multiStep]?.from || "ICN" : from;
  const activeTo = activeTab === "MULTI CITY" ? multiSegments[multiStep]?.to || "CJU" : to;
  const activeDate = activeTab === "MULTI CITY" ? multiSegments[multiStep]?.date || "" : departureDate;

  const updateMultiSegment = (index, patch) => {
    setMultiSegments((prev) => prev.map((seg, i) => (i === index ? { ...seg, ...patch } : seg)));
  };

  const addMultiSegment = () => {
    if (multiSegments.length >= 4) {
      notify("다구간은 최대 4개 구간까지 추가할 수 있습니다.", true);
      return;
    }
    const last = multiSegments[multiSegments.length - 1];
    setMultiSegments((prev) => [
      ...prev,
      { from: last?.to || "PUS", to: "ICN", date: last?.date || "", flight: null, seats: [] }
    ]);
  };

  const removeMultiSegment = (index) => {
    if (multiSegments.length <= 2) return;
    setMultiSegments((prev) => prev.filter((_, i) => i !== index));
    setMultiStep((prev) => Math.max(0, Math.min(prev, multiSegments.length - 2)));
  };

  const searchFlights = async (event) => {
    if (event) event.preventDefault();
    if (activeFrom !== "ALL" && activeTo !== "ALL" && activeFrom === activeTo) {
      notify("출발지와 도착지를 다르게 선택해 주세요.", true);
      return;
    }
    if (!activeDate) {
      notify("출발일을 선택해 주세요.", true);
      return;
    }
    if (activeTab === "ROUND TRIP" && (!returnDate || returnDate < departureDate)) {
      notify("귀국일을 확인해 주세요.", true);
      return;
    }
    setSelectedFlight(null);
    setSelectedSeats([]);
    setSeatMap([]);
    setSeatLayouts(null);
    setSeatError("");
    setFlights([]);
    setShowFlights(true);
    setFlightsLoading(true);
    setFlightTotal(0);
    notify("");
    try {
      const query = new URLSearchParams({ date: activeDate, from: activeFrom, to: activeTo, cabin, page: "1", limit: "500" });
      const result = await api(`/api/flights?${query.toString()}`);
      setFlights(Array.isArray(result.flights) ? result.flights : []);
      setFlightTotal(Number(result.total || 0));
      if (!result.flights?.length) notify("해당 조건(항속거리·활주로·좌석 등급)에 맞는 항공편이 없습니다.", true);
    } catch (error) {
      notify(error.message || "항공편 검색에 실패했습니다.", true);
      setFlights([]);
    } finally {
      setFlightsLoading(false);
    }
  };

  const swapAirports = () => { setFrom(to); setTo(from); setSelectedFlight(null); };

  useEffect(() => {
    if (!selectedFlight || !activeDate) {
      setSeatMap([]); setSeatLayouts(null); setSelectedSeats([]); setSeatError(""); return;
    }
    let cancelled = false;
    const loadSeats = async () => {
      setSeatsLoading(true); setSeatError(""); setSelectedSeats([]);
      try {
        const query = new URLSearchParams({ flightId: selectedFlight.id, date: activeDate });
        const result = await api(`/api/seats?${query.toString()}`);
        if (!cancelled) {
          setSeatMap(Array.isArray(result.seats) ? result.seats : []);
          setSeatLayouts(result.layouts || null);
        }
      } catch (error) {
        if (!cancelled) { setSeatMap([]); setSeatLayouts(null); setSeatError(error.message || "좌석 정보를 불러오지 못했습니다."); }
      } finally {
        if (!cancelled) setSeatsLoading(false);
      }
    };
    loadSeats();
    return () => { cancelled = true; };
  }, [selectedFlight, activeDate]);

  useEffect(() => { setSelectedSeats([]); }, [cabin, passengers]);

  const toggleSeat = (seat) => {
    if (!seat.available) return;
    setSelectedSeats((previous) => {
      if (previous.includes(seat.seatNumber)) return previous.filter((item) => item !== seat.seatNumber);
      if (previous.length >= passengers) {
        notify(`승객은 ${passengers}명이므로 좌석도 ${passengers}개만 선택할 수 있습니다.`, true);
        return previous;
      }
      return [...previous, seat.seatNumber];
    });
  };

  const currentBalance = Number(member?.balance ?? member?.mileage ?? 0);
  const currentTier = TIERS.slice().reverse().find((tier) => currentBalance >= tier.min)?.name || "STANDARD";

  const calculateFlightCost = (flight) => {
    const cabinMultiplier = CABIN_MULTIPLIERS[cabin] || 1;
    const tripMultiplier = activeTab === "ROUND TRIP" ? 2 : 1;
    return Math.round(Number(flight.price) * cabinMultiplier * passengers * tripMultiplier);
  };

  const calculateMultiTotal = () =>
    multiSegments.reduce((sum, seg) => {
      if (!seg.flight) return sum;
      return sum + Math.round(Number(seg.flight.price) * (CABIN_MULTIPLIERS[cabin] || 1) * passengers);
    }, 0);

  const saveMultiSegmentSelection = () => {
    if (!selectedFlight) return;
    if (selectedSeats.length !== passengers) { notify(`승객 ${passengers}명에 맞춰 좌석 ${passengers}개를 선택해 주세요.`, true); return; }
    updateMultiSegment(multiStep, { flight: selectedFlight, seats: [...selectedSeats] });
    setSelectedFlight(null); setSelectedSeats([]); setSeatMap([]); setShowFlights(false);
    if (multiStep < multiSegments.length - 1) {
      setMultiStep(multiStep + 1);
      notify(`${multiStep + 1}구간 저장 완료! 이제 ${multiStep + 2}구간 항공편을 검색해 주세요.`);
    } else {
      notify("모든 구간 선택 완료! 아래에서 탑승객 이름을 입력하고 다구간 예약을 완료해 주세요.");
    }
  };

  const bookMultiCity = async () => {
    if (!member) { notify("먼저 마일리지 계정을 조회해 주세요.", true); return; }
    if (!passengerName.trim()) { notify("승객 이름을 입력해 주세요.", true); return; }
    const incomplete = multiSegments.findIndex((s) => !s.flight || s.seats.length !== passengers);
    if (incomplete !== -1) { notify(`${incomplete + 1}구간 항공편 및 좌석 선택이 완료되지 않았습니다.`, true); return; }
    const totalCost = calculateMultiTotal();
    if (currentBalance < totalCost) { notify(`마일리지가 부족합니다. 총 필요 마일리지: ${formatNumber(totalCost)} M`, true); return; }
    const summary = multiSegments.map((s, i) => `${i + 1}구간: ${s.flight.from}→${s.flight.to} (${s.date}, ${s.seats.join("/")})`).join("\n");
    if (!window.confirm(`다구간 예약 (${multiSegments.length}구간)\n${summary}\n총 ${formatNumber(totalCost)} M을 사용해 예약할까요?`)) return;
    setBookingBusy(true); notify("");
    try {
      const requestId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await api("/api/bookings/multi", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(), passengerName: passengerName.trim(), passengers, cabin, requestId,
          segments: multiSegments.map((s) => ({ flightId: s.flight.id, departureDate: s.date, seats: s.seats }))
        })
      });
      setIssuedBooking(result.bookings?.[0] || null);
      setMultiSegments([{ from: "ICN", to: "CJU", date: "", flight: null, seats: [] }, { from: "CJU", to: "PUS", date: "", flight: null, seats: [] }]);
      setMultiStep(0); setPassengerName("");
      notify(`다구간 예약(${result.groupRef})이 완료되었습니다!`);
      await loadMember();
    } catch (error) { notify(error.message || "다구간 예약에 실패했습니다.", true); } finally { setBookingBusy(false); }
  };

  const bookFlight = async () => {
    if (!member) { notify("먼저 마일리지 계정을 조회해 주세요.", true); return; }
    if (!selectedFlight) { notify("항공편을 선택해 주세요.", true); return; }
    if (!passengerName.trim()) { notify("승객 이름을 입력해 주세요.", true); return; }
    if (selectedSeats.length !== passengers) { notify(`승객 ${passengers}명에 맞춰 좌석 ${passengers}개를 선택해 주세요.`, true); return; }
    const totalCost = calculateFlightCost(selectedFlight);
    if (currentBalance < totalCost) { notify(`마일리지가 부족합니다. 필요 마일리지: ${formatNumber(totalCost)} M`, true); return; }
    if (!window.confirm(`${selectedFlight.id}\n${selectedFlight.from} → ${selectedFlight.to}\n${departureDate}\n좌석: ${selectedSeats.join(", ")}\n${formatNumber(totalCost)} M을 사용해 예약할까요?`)) return;
    setBookingBusy(true); notify("");
    try {
      const requestId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await api("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(), passengerName: passengerName.trim(), flightId: selectedFlight.id, departureDate,
          returnDate: activeTab === "ROUND TRIP" ? returnDate : "", tripType: activeTab === "ROUND TRIP" ? "ROUND TRIP" : "ONE WAY",
          passengers, cabin, seats: selectedSeats, requestId
        })
      });
      setIssuedBooking(result.booking); setSelectedFlight(null); setSelectedSeats([]); setSeatMap([]); setSeatLayouts(null); setPassengerName("");
      notify("전자 항공권과 디지털 탑승권이 발급되었습니다.");
      await loadMember();
    } catch (error) { notify(error.message || "항공권 예약에 실패했습니다.", true); } finally { setBookingBusy(false); }
  };

  const openBookingTicket = async (bookingRef) => {
    try {
      const result = await api(`/api/booking/${encodeURIComponent(bookingRef)}`);
      setIssuedBooking(result.booking);
      document.getElementById("mileage")?.scrollIntoView({ behavior: "smooth" });
    } catch (error) { notify(error.message, true); }
  };

  if (isAdmin) return <AdminPage />;

  const allMultiReady = multiSegments.length >= 2 && multiSegments.every((s) => s.flight && s.seats.length === passengers);

  return (
    <div className="regalia-app">
      <header className="site-header">
        <a className="brand" href="#">
          <span className="brand-mark"><Plane size={27} /></span>
          <span className="brand-name">REGALIA<small>AIRLINES</small></span>
        </a>
        <nav className={`main-nav ${menuOpen ? "open" : ""}`}>
          <a href="#booking" onClick={() => setMenuOpen(false)}>{t("BOOK", "항공권 예약")}</a>
          <a href="#mileage" onClick={() => setMenuOpen(false)}>{t("MILEAGE", "마일리지")}</a>
          <a href="#shop" onClick={() => setMenuOpen(false)}>{t("MILEAGE SHOP", "마일리지 샵")}</a>
          <a href="#destinations" onClick={() => setMenuOpen(false)}>{t("DESTINATIONS", "취항지")}</a>
        </nav>
        <div className="header-actions">
          <button className="language-button" onClick={() => setLanguage(language === "EN" ? "KO" : "EN")}>
            <Globe2 size={16} /> {language}
          </button>
          <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-content">
            <p className="hero-eyebrow">KOREA'S PRIDE, FLYING THE WORLD</p>
            <h1>THE WORLD<br /><span>AWAITS YOU.</span></h1>
            <p className="hero-description">
              {t("Discover a new standard of premium travel with REGALIA AIRLINES.", "REGALIA AIRLINES와 함께 새로운 프리미엄 여행을 경험하세요.")}
            </p>
            <a href="#booking" className="gold-button hero-button">
              {t("EXPLORE FLIGHTS", "항공편 알아보기")} <ArrowRight size={17} />
            </a>
          </div>
          <div className="hero-bottom"><span>REGALIA AIRLINES</span><span>RA / RGL</span></div>
        </section>

        <section id="booking" className="booking-section">
          <SectionTitle
            eyebrow="YOUR JOURNEY BEGINS HERE"
            title={t("FLIGHT BOOKING", "항공권 예약")}
            description={t("Choose your destination and discover your next journey.", "목적지를 선택하고 다음 여행을 계획해 보세요.")}
          />
          <div className="booking-card">
            <div className="booking-tabs">
              {["ROUND TRIP", "ONE WAY", "MULTI CITY"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={activeTab === tab ? "active" : ""}
                  onClick={() => { setActiveTab(tab); setSelectedFlight(null); setSelectedSeats([]); setShowFlights(false); if (tab === "MULTI CITY") setMultiStep(0); }}
                >
                  {t(tab, tab === "ROUND TRIP" ? "왕복" : tab === "ONE WAY" ? "편도" : "다구간")}
                </button>
              ))}
            </div>

            {activeTab !== "MULTI CITY" ? (
              <form onSubmit={searchFlights}>
                <div className="booking-fields">
                  <div className="booking-field">
                    <label>{t("FROM", "출발지")}</label>
                    <select value={from} onChange={(e) => { setFrom(e.target.value); setSelectedFlight(null); }}>
                      <option value="ALL">ALL AIRPORTS</option>
                      {AIRPORTS.map((airport) => (<option key={airport.code} value={airport.code}>{airport.code} - {airport.city}</option>))}
                    </select>
                  </div>
                  <button type="button" className="swap-button" onClick={swapAirports} aria-label="Swap airports"><ArrowLeft size={17} /><ArrowRight size={17} /></button>
                  <div className="booking-field">
                    <label>{t("TO", "도착지")}</label>
                    <select value={to} onChange={(e) => { setTo(e.target.value); setSelectedFlight(null); }}>
                      <option value="ALL">ALL AIRPORTS</option>
                      {AIRPORTS.map((airport) => (<option key={airport.code} value={airport.code}>{airport.code} - {airport.city}</option>))}
                    </select>
                  </div>
                  <div className="booking-field">
                    <label>{t("DEPARTURE", "출발일")}</label>
                    <input type="date" min={new Date().toISOString().slice(0, 10)} value={departureDate} onChange={(e) => { setDepartureDate(e.target.value); setShowFlights(false); setSelectedFlight(null); }} required />
                  </div>
                  {activeTab === "ROUND TRIP" && (
                    <div className="booking-field">
                      <label>{t("RETURN", "귀국일")}</label>
                      <input type="date" min={departureDate || new Date().toISOString().slice(0, 10)} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} required />
                    </div>
                  )}
                  <div className="booking-field">
                    <label>{t("PASSENGERS", "승객")}</label>
                    <select value={passengers} onChange={(e) => setPassengers(Number(e.target.value))}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (<option key={n} value={n}>{n}</option>))}
                    </select>
                  </div>
                  <div className="booking-field">
                    <label>{t("CABIN CLASS", "좌석 등급")}</label>
                    <select value={cabin} onChange={(e) => setCabin(e.target.value)}>
                      <option value="ECONOMY">ECONOMY</option>
                      <option value="PREMIUM_ECONOMY">PREMIUM ECONOMY</option>
                      <option value="BUSINESS">BUSINESS</option>
                      <option value="FIRST">FIRST CLASS</option>
                    </select>
                  </div>
                </div>
                <button className="gold-button search-flights-button" type="submit" disabled={flightsLoading}>
                  <Search size={18} /> {flightsLoading ? t("SEARCHING...", "검색 중...") : t("SEARCH FLIGHTS", "항공편 검색")}
                </button>
              </form>
            ) : (
              <div>
                <div style={{ display: "grid", gap: 14, marginBottom: 16 }}>
                  {multiSegments.map((seg, idx) => (
                    <div key={idx} style={{ padding: 16, borderRadius: 10, border: multiStep === idx ? "1px solid #F5D778" : "1px solid #263248", background: multiStep === idx ? "#152036" : "#0B1322" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <strong style={{ color: multiStep === idx ? "#F5D778" : "#D4AF37" }}>{idx + 1}구간 {seg.flight ? `· ${seg.flight.id} (${seg.seats.join(", ")})` : ""}</strong>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button type="button" className="small-gold-button" onClick={() => { setMultiStep(idx); setSelectedFlight(null); setShowFlights(false); }}>선택/검색</button>
                          {multiSegments.length > 2 && <button type="button" className="back-button" onClick={() => removeMultiSegment(idx)} style={{ padding: "4px 8px" }}><Trash2 size={14} /></button>}
                        </div>
                      </div>
                      <div className="booking-fields" style={{ marginTop: 0 }}>
                        <div className="booking-field">
                          <label>FROM</label>
                          <select value={seg.from} onChange={(e) => updateMultiSegment(idx, { from: e.target.value, flight: null, seats: [] })}>
                            {AIRPORTS.map((a) => (<option key={a.code} value={a.code}>{a.code} - {a.city}</option>))}
                          </select>
                        </div>
                        <div className="booking-field">
                          <label>TO</label>
                          <select value={seg.to} onChange={(e) => updateMultiSegment(idx, { to: e.target.value, flight: null, seats: [] })}>
                            {AIRPORTS.map((a) => (<option key={a.code} value={a.code}>{a.code} - {a.city}</option>))}
                          </select>
                        </div>
                        <div className="booking-field">
                          <label>DATE</label>
                          <input type="date" min={new Date().toISOString().slice(0, 10)} value={seg.date} onChange={(e) => updateMultiSegment(idx, { date: e.target.value, flight: null, seats: [] })} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 }}>
                  <div className="booking-field" style={{ minWidth: 120 }}>
                    <label>PASSENGERS</label>
                    <select value={passengers} onChange={(e) => { setPassengers(Number(e.target.value)); setMultiSegments((p) => p.map((s) => ({ ...s, seats: [] }))); }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (<option key={n} value={n}>{n}</option>))}
                    </select>
                  </div>
                  <div className="booking-field" style={{ minWidth: 180 }}>
                    <label>CABIN CLASS</label>
                    <select value={cabin} onChange={(e) => { setCabin(e.target.value); setMultiSegments((p) => p.map((s) => ({ ...s, flight: null, seats: [] }))); }}>
                      <option value="ECONOMY">ECONOMY</option>
                      <option value="PREMIUM_ECONOMY">PREMIUM ECONOMY</option>
                      <option value="BUSINESS">BUSINESS</option>
                      <option value="FIRST">FIRST CLASS</option>
                    </select>
                  </div>
                  <button type="button" className="back-button" onClick={addMultiSegment}><Plus size={15} /> 구간 추가 (최대 4)</button>
                  <button type="button" className="gold-button" onClick={searchFlights} disabled={flightsLoading}><Search size={16} /> {multiStep + 1}구간 항공편 검색</button>
                </div>
              </div>
            )}

            <Notice error={noticeError}>{notice}</Notice>

            {showFlights && (
              <div className="flight-results">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                  <h3>{activeTab === "MULTI CITY" ? `${multiStep + 1}구간 검색 결과` : t("AVAILABLE FLIGHTS", "검색 결과")}</h3>
                  <strong style={{ color: "#D4AF37" }}>{flightsLoading ? "LOADING..." : `${formatNumber(flightTotal)} FLIGHTS`}</strong>
                </div>
                <p style={{ color: "#AAA18E", marginBottom: 16 }}>{activeDate} · {activeFrom} → {activeTo} · {formatCabin(cabin)}</p>
                {flightsLoading ? <p>항공편을 불러오는 중입니다...</p> : flights.length === 0 ? <p>{t("No flights found for this search.", "검색 조건에 맞는 항공편이 없습니다.")}</p> : (
                  <div style={{ display: "grid", gap: 12 }}>
                    {flights.map((flight) => (
                      <div className="flight-result" key={flight.id}>
                        <div><strong>{flight.id}</strong><p>{flight.aircraft}</p></div>
                        <div><strong>{flight.from}</strong><p>{flight.time}</p></div>
                        <Plane size={20} />
                        <div><strong>{flight.to}</strong><p>{flight.arrival}</p></div>
                        <div><strong>{formatNumber(calculateFlightCost(flight))} M</strong><p>{formatCabin(cabin)}</p></div>
                        <button className="gold-button" type="button" onClick={() => { setSelectedFlight(flight); setSelectedSeats([]); setSeatMap([]); setSeatLayouts(null); setSeatError(""); }}>
                          SELECT <ArrowRight size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedFlight && (
              <div className="mileage-history" style={{ marginTop: 25 }}>
                <h3><Ticket size={19} /> {activeTab === "MULTI CITY" ? `${multiStep + 1}구간 좌석 선택` : "COMPLETE YOUR BOOKING"}</h3>
                <p style={{ margin: "12px 0" }}>{selectedFlight.id} · {selectedFlight.from} → {selectedFlight.to}</p>
                <p>AIRCRAFT: {selectedFlight.aircraft} | {selectedFlight.time} → {selectedFlight.arrival} | {activeDate}</p>
                <div style={{ marginTop: 25, padding: 20, border: "1px solid #D4AF37", borderRadius: 12, background: "#080F1D" }}>
                  <h3 style={{ color: "#F5D778" }}><Plane size={18} /> SELECT YOUR SEATS</h3>
                  <p style={{ color: "#D4AF37", marginTop: 10 }}>SELECTED: {selectedSeats.length} / {passengers}</p>
                  {seatsLoading ? <p>좌석 배치도를 불러오는 중입니다...</p> : seatError ? <p style={{ color: "#FF8585" }}>{seatError}</p> : (
                    <CabinSeatMap seats={seatMap} cabin={cabin} aircraft={selectedFlight.aircraft} layoutInfo={seatLayouts?.[cabin]} selectedSeats={selectedSeats} onToggleSeat={toggleSeat} />
                  )}
                </div>
                {activeTab === "MULTI CITY" ? (
                  <div style={{ marginTop: 18, display: "flex", gap: 10 }}>
                    <button className="gold-button" type="button" disabled={seatsLoading || !!seatError || selectedSeats.length !== passengers} onClick={saveMultiSegmentSelection}>
                      {multiStep < multiSegments.length - 1 ? `${multiStep + 1}구간 저장 후 다음 구간` : `${multiStep + 1}구간 저장 완료`} <ArrowRight size={16} />
                    </button>
                    <button className="back-button" type="button" onClick={() => setSelectedFlight(null)}>CANCEL</button>
                  </div>
                ) : (
                  <>
                    <p style={{ marginTop: 18 }}>TOTAL: <strong style={{ color: "#D4AF37" }}>{formatNumber(calculateFlightCost(selectedFlight))} M</strong></p>
                    <label>MEMBER USERNAME</label>
                    <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" />
                    <label>PASSENGER NAME</label>
                    <input value={passengerName} onChange={(e) => setPassengerName(e.target.value)} placeholder="테스트용 승객 이름" maxLength={80} />
                    <button className="gold-button" type="button" disabled={bookingBusy || seatsLoading || !!seatError || selectedSeats.length !== passengers} onClick={bookFlight} style={{ marginTop: 15 }}>
                      {bookingBusy ? "ISSUING TICKET..." : selectedSeats.length !== passengers ? `SELECT ${passengers - selectedSeats.length} MORE SEAT(S)` : "PURCHASE WITH MILES"} <ArrowRight size={16} />
                    </button>
                    <button className="back-button" type="button" onClick={() => setSelectedFlight(null)} style={{ marginLeft: 10 }}>CANCEL</button>
                  </>
                )}
              </div>
            )}

            {activeTab === "MULTI CITY" && allMultiReady && !selectedFlight && (
              <div className="mileage-history" style={{ marginTop: 25 }}>
                <h3><Ticket size={19} /> MULTI CITY CHECKOUT</h3>
                {multiSegments.map((s, i) => (
                  <p key={i} style={{ margin: "6px 0" }}><strong>{i + 1}구간:</strong> {s.flight.from} → {s.flight.to} ({s.flight.id}, {s.date}, {s.flight.aircraft}) · 좌석 {s.seats.join(", ")}</p>
                ))}
                <p style={{ marginTop: 14 }}>TOTAL: <strong style={{ color: "#F5D778" }}>{formatNumber(calculateMultiTotal())} M</strong></p>
                <label>MEMBER USERNAME</label>
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" />
                <label>PASSENGER NAME</label>
                <input value={passengerName} onChange={(e) => setPassengerName(e.target.value)} placeholder="테스트용 승객 이름" maxLength={80} />
                <button className="gold-button" type="button" disabled={bookingBusy} onClick={bookMultiCity} style={{ marginTop: 15 }}>
                  {bookingBusy ? "ISSUING TICKETS..." : "PURCHASE MULTI CITY"} <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </section>

        <section id="mileage" className="mileage-section">
          <SectionTitle eyebrow="REGALIA REWARDS" title={t("YOUR MILEAGE", "나의 마일리지")} description={t("Manage your mileage and explore your membership benefits.", "마일리지와 회원 등급을 확인하세요.")} />
          <div className="mileage-card">
            <form className="member-search" onSubmit={loadMember}>
              <label>{t("MEMBER USERNAME", "회원 아이디")}</label>
              <div className="member-search-row">
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@username" />
                <button className="gold-button" type="submit" disabled={loadingMember}>
                  <Search size={17} /> {loadingMember ? t("LOADING", "조회 중") : t("LOOK UP", "조회")}
                </button>
              </div>
            </form>
            <Notice error={noticeError}>{notice}</Notice>
            {member && (
              <div className="mileage-account">
                <div className="mileage-balance">
                  <div><p>{t("AVAILABLE MILEAGE", "사용 가능 마일리지")}</p><h2>{formatNumber(currentBalance)}<span> M</span></h2></div>
                  <Coins size={42} />
                </div>
                <div className="membership-summary">
                  <div><p>{t("MEMBERSHIP TIER", "회원 등급")}</p><h3><Crown size={18} />{membership?.tier || currentTier}</h3></div>
                  <div><p>{t("CAREER", "커리어")}</p><h3>{career?.title || "MEMBER"}</h3></div>
                </div>
              </div>
            )}
          </div>
          {issuedBooking && <DigitalTicket booking={issuedBooking} onClose={() => setIssuedBooking(null)} />}
          {myBookings.length > 0 && (
            <div className="mileage-history" style={{ marginTop: 28 }}>
              <h3><Ticket size={19} /> MY FLIGHT BOOKINGS</h3>
              {myBookings.map((booking) => (
                <div className="mileage-history-item" key={booking.booking_ref}>
                  <div>
                    <strong>{booking.origin} → {booking.destination}</strong>
                    <p>{booking.flight_id} · {booking.departure_date} · {booking.trip_type}</p>
                    <p>BOOKING REF: {booking.booking_ref}</p>
                    <p>SEATS: {getSeatNumbers(booking.seats).join(", ") || "-"}</p>
                    <p><StatusLabel status={booking.status} /></p>
                  </div>
                  <button className="small-gold-button" onClick={() => openBookingTicket(booking.booking_ref)}>VIEW TICKET</button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="shop" className="shop-section">
          <SectionTitle eyebrow="REGALIA REWARDS STORE" title={t("MILEAGE SHOP", "마일리지 샵")} description={t("Use your miles to discover exclusive rewards.", "마일리지로 다양한 리워드를 신청하세요.")} />
          <div className="shop-grid">
            {shopProducts.length === 0 ? (
              <div className="shop-empty"><ShoppingBag size={32} /><p>{t("No products available.", "등록된 상품이 없습니다.")}</p></div>
            ) : (
              shopProducts.map((product) => (
                <div className="shop-product-card" key={product.id}>
                  <div className="shop-product-icon"><Package size={34} /></div>
                  <div className="shop-product-info">
                    <h3>{product.name}</h3>
                    <p>{product.description}</p>
                    <strong>{formatNumber(product.price)} M</strong>
                    <span>STOCK: {product.stock === -1 ? "UNLIMITED" : product.stock}</span>
                  </div>
                  <button className="gold-button" onClick={() => buyProduct(product)}>{t("REDEEM", "구매 신청")} <ArrowRight size={16} /></button>
                </div>
              ))
            )}
          </div>
        </section>

        <section id="destinations" className="destinations-section">
          <SectionTitle
            eyebrow="GLOBAL NETWORK"
            title={t("DESTINATIONS", "취항지")}
            description={t(`Explore ${AIRPORTS.length} destinations served by REGALIA AIRLINES.`, `REGALIA AIRLINES가 운항하는 ${AIRPORTS.length}개 취항지를 만나보세요.`)}
          />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
            {AIRPORTS.map((airport) => (
              <div
                key={airport.code}
                className="shop-product-card"
                style={{ padding: 20, cursor: "pointer" }}
                onClick={() => { setTo(airport.code); setShowFlights(false); document.getElementById("booking")?.scrollIntoView({ behavior: "smooth" }); }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                  <div>
                    <p style={{ color: "#D4AF37", fontSize: 12, letterSpacing: 1.5, margin: 0 }}>{airport.code}</p>
                    <h3 style={{ margin: "6px 0 0", fontSize: 17 }}>{airport.city}</h3>
                  </div>
                  <Plane size={20} color="#D4AF37" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-brand"><Plane size={25} /><span>REGALIA AIRLINES<small>KOREA'S PRIDE, FLYING THE WORLD</small></span></div>
        <div className="footer-links">
          <a href="#booking">BOOKING</a>
          <a href="#mileage">MILEAGE</a>
          <a href="#shop">MILEAGE SHOP</a>
          <a href="#destinations">DESTINATIONS</a>
          <a href="/admin">ADMINISTRATOR</a>
        </div>
        <p>© 2026 REGALIA AIRLINES. ALL RIGHTS RESERVED.</p>
      </footer>
    </div>
  );
}

const headerStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap", marginBottom: 30 };
const statsGridStyle = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 16 };
const statLabelStyle = { fontSize: 11, letterSpacing: 1.4, color: "#AAA18E", marginBottom: 10 };
const statNumberStyle = { fontSize: 30, color: "#F5D778", margin: "0 0 5px" };
const statUnitStyle = { fontSize: 11, color: "#AAA18E", letterSpacing: 1 };