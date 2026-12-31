
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  ClipboardList,
  Coins,
  LogOut,
  RefreshCw,
  Plus,
  Pencil,
  ShieldCheck,
  Plane,
  Search,
  Crown,
  X
} from "lucide-react";
import "./AdminDashboard.css";

const API =
  "https://stunning-space-cod-x5px9gv4pxwvf6vrw-3001.app.github.dev";

const TOKEN_KEY = "regalia-admin-token";

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || "요청에 실패했습니다.");
  }

  return data;
}

export default function AdminDashboard() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem(TOKEN_KEY) || ""
  );

  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [members, setMembers] = useState([]);

  const [search, setSearch] = useState("");
  const [newProduct, setNewProduct] = useState({
    name: "",
    description: "",
    category: "DIGITAL",
    price: "",
    stock: "-1"
  });

  const [mileageForm, setMileageForm] = useState({
    username: "",
    amount: "",
    reason: "관리자 지급"
  });

  const [careerForm, setCareerForm] = useState({
    username: "",
    title: ""
  });

  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});

  const notify = (text) => {
    setMessage(text);
    setError("");
  };

  const fail = (err) => {
    setError(err.message || "오류가 발생했습니다.");
    setMessage("");
  };

  async function loadAll(authToken = token) {
    setLoading(true);
    setError("");

    try {
      const [productData, orderData, memberData] = await Promise.all([
        request("/api/admin/products", authToken),
        request("/api/admin/orders", authToken),
        request("/api/admin/members", authToken)
      ]);

      setProducts(
        Array.isArray(productData)
          ? productData
          : productData.products || []
      );

      setOrders(
        Array.isArray(orderData)
          ? orderData
          : orderData.orders || []
      );

      setMembers(
        Array.isArray(memberData)
          ? memberData
          : memberData.members || []
      );
    } catch (err) {
      if (
        err.message.includes("인증") ||
        err.message.includes("로그인") ||
        err.message.includes("Unauthorized")
      ) {
        logout(false);
      } else {
        fail(err);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!token) return;

    request("/api/admin/me", token)
      .then(() => loadAll(token))
      .catch(() => logout(false));

    // 최초 인증 확인
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const data = await request("/api/admin/login", "", {
        method: "POST",
        body: JSON.stringify({ password })
      });

      if (!data.token) {
        throw new Error("로그인 토큰을 받지 못했습니다.");
      }

      sessionStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword("");
      notify("관리자 로그인에 성공했습니다.");

      await loadAll(data.token);
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }

  async function logout(sendRequest = true) {
    const currentToken = token;

    if (sendRequest && currentToken) {
      try {
        await request("/api/admin/logout", currentToken, {
          method: "POST"
        });
      } catch {
        // 세션이 이미 만료된 경우에도 로컬 로그아웃 처리
      }
    }

    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setProducts([]);
    setOrders([]);
    setMembers([]);
    setMessage("");
    setError("");
  }

  async function addProduct(e) {
    e.preventDefault();

    try {
      await request("/api/admin/products", token, {
        method: "POST",
        body: JSON.stringify({
          ...newProduct,
          price: Number(newProduct.price),
          stock: Number(newProduct.stock)
        })
      });

      setNewProduct({
        name: "",
        description: "",
        category: "DIGITAL",
        price: "",
        stock: "-1"
      });

      notify("상품이 등록되었습니다.");
      await loadAll();
    } catch (err) {
      fail(err);
    }
  }

  function startEdit(product) {
    setEditingId(product.id);
    setEditForm({
      name: product.name || "",
      description: product.description || "",
      category: product.category || "DIGITAL",
      price: product.price ?? 0,
      stock: product.stock ?? -1,
      active: product.active !== 0 && product.active !== false
    });
  }

  async function saveProduct(e) {
    e.preventDefault();

    try {
      await request(`/api/admin/products/${editingId}`, token, {
        method: "PUT",
        body: JSON.stringify({
          ...editForm,
          price: Number(editForm.price),
          stock: Number(editForm.stock),
          active: editForm.active
        })
      });

      setEditingId(null);
      notify("상품 정보가 수정되었습니다.");
      await loadAll();
    } catch (err) {
      fail(err);
    }
  }

  async function changeMileage(e) {
    e.preventDefault();

    const amount = Number(mileageForm.amount);

    if (!mileageForm.username.trim() || !Number.isFinite(amount) || amount === 0) {
      setError("회원명과 0이 아닌 마일리지를 입력해 주세요.");
      return;
    }

    try {
      await request("/api/admin/mileage", token, {
        method: "POST",
        body: JSON.stringify({
          username: mileageForm.username.trim(),
          amount,
          reason: mileageForm.reason
        })
      });

      setMileageForm({
        username: "",
        amount: "",
        reason: "관리자 지급"
      });

      notify("마일리지 처리가 완료되었습니다.");
      await loadAll();
    } catch (err) {
      fail(err);
    }
  }

  async function updateCareer(e) {
    e.preventDefault();

    try {
      await request(
        `/api/admin/career/${encodeURIComponent(careerForm.username.trim())}`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({ title: careerForm.title })
        }
      );

      setCareerForm({ username: "", title: "" });
      notify("회원 직책이 변경되었습니다.");
      await loadAll();
    } catch (err) {
      fail(err);
    }
  }

  async function updateOrder(id, status) {
    try {
      await request(`/api/admin/orders/${id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      notify("주문 상태가 변경되었습니다.");
      await loadAll();
    } catch (err) {
      fail(err);
    }
  }

  const filteredMembers = members.filter((member) =>
    String(member.username || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredOrders = orders.filter((order) =>
    String(order.username || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const activeProducts = products.filter(
    (product) => product.active !== 0 && product.active !== false
  );

  const money = (value) => Number(value || 0).toLocaleString("ko-KR");

  const tabs = [
    { id: "dashboard", label: "대시보드", icon: LayoutDashboard },
    { id: "members", label: "회원 관리", icon: Users },
    { id: "mileage", label: "마일리지 관리", icon: Coins },
    { id: "products", label: "상품 관리", icon: ShoppingBag },
    { id: "orders", label: "주문 관리", icon: ClipboardList }
  ];

  if (!token) {
    return (
      <main className="admin-dashboard">
        <div className="admin-container">
          <div className="admin-login-card">
            <div className="admin-login-logo">
              <Crown size={38} />
            </div>

            <p className="admin-eyebrow">REGALIA AIRLINES</p>
            <h1>ADMINISTRATION</h1>
            <p>Authorized Personnel Only</p>

            <form onSubmit={login}>
              <label>관리자 비밀번호</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="관리자 비밀번호 입력"
                required
              />

              {error && <p className="error">{error}</p>}

              <button type="submit" disabled={loading}>
                {loading ? "로그인 중..." : "ADMIN LOGIN"}
              </button>
            </form>

            <p className="admin-login-footer">
              REGALIA AIRLINES · MANAGEMENT SYSTEM
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <div className="admin-container">
        <header className="admin-topbar">
          <div>
            <p className="admin-eyebrow">REGALIA AIRLINES</p>
            <h1>ADMIN CONTROL CENTER</h1>
            <p>Airline Management System</p>
          </div>

          <button className="admin-logout" onClick={() => logout()}>
            <LogOut size={17} />
            로그아웃
          </button>
        </header>

        <nav className="admin-nav">
          {tabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSearch("");
                }}
              >
                <Icon size={17} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {(message || error) && (
          <div className={`admin-notice ${error ? "error" : "success"}`}>
            <span>{error || message}</span>
            <button onClick={() => {
              setMessage("");
              setError("");
            }}>
              <X size={16} />
            </button>
          </div>
        )}

        <div className="admin-content-heading">
          <div>
            <p className="admin-eyebrow">MANAGEMENT</p>
            <h2>{tabs.find((tab) => tab.id === activeTab)?.label}</h2>
          </div>

          <button
            className="admin-refresh"
            onClick={() => loadAll()}
            disabled={loading}
          >
            <RefreshCw size={16} />
            {loading ? "불러오는 중" : "새로고침"}
          </button>
        </div>

        {activeTab === "dashboard" && (
          <>
            <div className="admin-grid">
              <div className="admin-card">
                <LayoutDashboard size={22} />
                <p>전체 회원</p>
                <strong>{members.length.toLocaleString()}</strong>
                <small>REGISTERED MEMBERS</small>
              </div>

              <div className="admin-card">
                <ShoppingBag size={22} />
                <p>등록 상품</p>
                <strong>{activeProducts.length.toLocaleString()}</strong>
                <small>ACTIVE PRODUCTS</small>
              </div>

              <div className="admin-card">
                <ClipboardList size={22} />
                <p>전체 주문</p>
                <strong>{orders.length.toLocaleString()}</strong>
                <small>TOTAL ORDERS</small>
              </div>

              <div className="admin-card">
                <Coins size={22} />
                <p>전체 회원 마일리지</p>
                <strong>
                  {money(members.reduce(
                    (sum, member) => sum + Number(member.balance || 0),
                    0
                  ))}
                </strong>
                <small>TOTAL MILEAGE</small>
              </div>
            </div>

            <section className="admin-card admin-welcome">
              <ShieldCheck size={32} />
              <div>
                <h2>Welcome to REGALIA Control Center</h2>
                <p>
                  REGALIA AIRLINES의 회원, 마일리지, 리워드 상품 및 주문을
                  관리할 수 있습니다.
                </p>
              </div>
            </section>

            <section className="admin-card">
              <h2>최근 주문</h2>
              {orders.length === 0 ? (
                <p>아직 주문 내역이 없습니다.</p>
              ) : (
                <div className="admin-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>주문 번호</th>
                        <th>회원</th>
                        <th>상품</th>
                        <th>마일리지</th>
                        <th>상태</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td>#{order.id}</td>
                          <td>{order.username}</td>
                          <td>{order.product_name}</td>
                          <td>{money(order.price)} M</td>
                          <td>{order.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "members" && (
          <section className="admin-card">
            <div className="admin-section-title">
              <h2>회원 데이터베이스</h2>
              <span>{members.length} MEMBERS</span>
            </div>

            <div className="admin-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="회원명 검색..."
              />
            </div>

            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>회원명</th>
                    <th>보유 마일리지</th>
                    <th>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((member) => (
                    <tr key={member.username}>
                      <td>{member.username}</td>
                      <td>{money(member.balance)} M</td>
                      <td>
                        <button
                          className="admin-small-button"
                          onClick={() => {
                            setMileageForm({
                              username: member.username,
                              amount: "",
                              reason: "관리자 지급"
                            });
                            setActiveTab("mileage");
                          }}
                        >
                          <Coins size={14} /> 마일리지
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredMembers.length === 0 && <p>검색 결과가 없습니다.</p>}
            </div>
          </section>
        )}

        {activeTab === "mileage" && (
          <>
            <section className="admin-card">
              <h2>마일리지 지급 / 차감</h2>
              <p>양수는 지급, 음수는 차감으로 처리됩니다.</p>

              <form className="admin-form" onSubmit={changeMileage}>
                <label>회원명</label>
                <input
                  value={mileageForm.username}
                  onChange={(e) =>
                    setMileageForm({
                      ...mileageForm,
                      username: e.target.value
                    })
                  }
                  placeholder="@REGALIAAIRLINES"
                  required
                />

                <label>마일리지 금액</label>
                <input
                  type="number"
                  value={mileageForm.amount}
                  onChange={(e) =>
                    setMileageForm({
                      ...mileageForm,
                      amount: e.target.value
                    })
                  }
                  placeholder="예: 1000 또는 -500"
                  required
                />

                <label>처리 사유</label>
                <input
                  value={mileageForm.reason}
                  onChange={(e) =>
                    setMileageForm({
                      ...mileageForm,
                      reason: e.target.value
                    })
                  }
                  placeholder="관리자 지급"
                />

                <button type="submit">
                  <Coins size={17} /> 마일리지 처리
                </button>
              </form>
            </section>

            <section className="admin-card">
              <h2>회원 직책 설정</h2>
              <form className="admin-form" onSubmit={updateCareer}>
                <label>회원명</label>
                <input
                  value={careerForm.username}
                  onChange={(e) =>
                    setCareerForm({
                      ...careerForm,
                      username: e.target.value
                    })
                  }
                  placeholder="@REGALIAAIRLINES"
                  required
                />

                <label>부여할 직책</label>
                <input
                  value={careerForm.title}
                  onChange={(e) =>
                    setCareerForm({
                      ...careerForm,
                      title: e.target.value
                    })
                  }
                  placeholder="예: Senior Captain"
                  required
                />

                <button type="submit">
                  <Crown size={17} /> 직책 저장
                </button>
              </form>
            </section>
          </>
        )}

        {activeTab === "products" && (
          <>
            <section className="admin-card">
              <h2>새 리워드 상품 등록</h2>

              <form className="admin-form" onSubmit={addProduct}>
                <label>상품명</label>
                <input
                  value={newProduct.name}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, name: e.target.value })
                  }
                  placeholder="상품명"
                  required
                />

                <label>상품 설명</label>
                <textarea
                  value={newProduct.description}
                  onChange={(e) =>
                    setNewProduct({
                      ...newProduct,
                      description: e.target.value
                    })
                  }
                  placeholder="상품 설명"
                />

                <label>카테고리</label>
                <select
                  value={newProduct.category}
                  onChange={(e) =>
                    setNewProduct({
                      ...newProduct,
                      category: e.target.value
                    })
                  }
                >
                  <option value="DIGITAL">DIGITAL</option>
                  <option value="CAREER">CAREER</option>
                  <option value="LIVE">LIVE</option>
                  <option value="FLIGHT">FLIGHT</option>
                </select>

                <label>가격 (마일리지)</label>
                <input
                  type="number"
                  min="0"
                  value={newProduct.price}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, price: e.target.value })
                  }
                  placeholder="1000"
                  required
                />

                <label>재고 (-1 = 무제한)</label>
                <input
                  type="number"
                  min="-1"
                  value={newProduct.stock}
                  onChange={(e) =>
                    setNewProduct({ ...newProduct, stock: e.target.value })
                  }
                  required
                />

                <button type="submit">
                  <Plus size={17} /> 상품 등록
                </button>
              </form>
            </section>

            <section className="admin-card">
              <h2>등록된 상품 ({products.length})</h2>

              <div className="admin-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>상품명</th>
                      <th>카테고리</th>
                      <th>가격</th>
                      <th>재고</th>
                      <th>상태</th>
                      <th>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id}>
                        <td>{product.name}</td>
                        <td>{product.category}</td>
                        <td>{money(product.price)} M</td>
                        <td>
                          {Number(product.stock) === -1
                            ? "무제한"
                            : product.stock}
                        </td>
                        <td>
                          {product.active === 0 || product.active === false
                            ? "숨김"
                            : "판매 중"}
                        </td>
                        <td>
                          <button
                            className="admin-small-button"
                            onClick={() => startEdit(product)}
                          >
                            <Pencil size={14} /> 수정
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {editingId !== null && (
              <div className="admin-modal-backdrop">
                <section className="admin-card admin-edit-modal">
                  <div className="admin-section-title">
                    <h2>상품 수정</h2>
                    <button onClick={() => setEditingId(null)}>
                      <X size={18} />
                    </button>
                  </div>

                  <form className="admin-form" onSubmit={saveProduct}>
                    <label>상품명</label>
                    <input
                      value={editForm.name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, name: e.target.value })
                      }
                      required
                    />

                    <label>설명</label>
                    <textarea
                      value={editForm.description}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          description: e.target.value
                        })
                      }
                    />

                    <label>카테고리</label>
                    <select
                      value={editForm.category}
                      onChange={(e) =>
                        setEditForm({ ...editForm, category: e.target.value })
                      }
                    >
                      <option value="DIGITAL">DIGITAL</option>
                      <option value="CAREER">CAREER</option>
                      <option value="LIVE">LIVE</option>
                      <option value="FLIGHT">FLIGHT</option>
                    </select>

                    <label>가격</label>
                    <input
                      type="number"
                      min="0"
                      value={editForm.price}
                      onChange={(e) =>
                        setEditForm({ ...editForm, price: e.target.value })
                      }
                      required
                    />

                    <label>재고 (-1 = 무제한)</label>
                    <input
                      type="number"
                      min="-1"
                      value={editForm.stock}
                      onChange={(e) =>
                        setEditForm({ ...editForm, stock: e.target.value })
                      }
                      required
                    />

                    <label className="admin-checkbox">
                      <input
                        type="checkbox"
                        checked={editForm.active}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            active: e.target.checked
                          })
                        }
                      />
                      상품 판매 활성화
                    </label>

                    <button type="submit">변경사항 저장</button>
                  </form>
                </section>
              </div>
            )}
          </>
        )}

        {activeTab === "orders" && (
          <section className="admin-card">
            <div className="admin-section-title">
              <h2>전체 주문 관리</h2>
              <span>{orders.length} ORDERS</span>
            </div>

            <div className="admin-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="회원명 검색..."
              />
            </div>

            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>주문 번호</th>
                    <th>회원</th>
                    <th>상품</th>
                    <th>가격</th>
                    <th>상태</th>
                    <th>변경</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td>#{order.id}</td>
                      <td>{order.username}</td>
                      <td>{order.product_name}</td>
                      <td>{money(order.price)} M</td>
                      <td>{order.status}</td>
                      <td>
                        <select
                          value={order.status}
                          onChange={(e) =>
                            updateOrder(order.id, e.target.value)
                          }
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredOrders.length === 0 && <p>주문 내역이 없습니다.</p>}
            </div>
          </section>
        )}

        <footer className="admin-footer">
          <Plane size={16} />
          REGALIA AIRLINES · ADMIN CONTROL CENTER
          <span>AUTHORIZED ACCESS ONLY</span>
        </footer>
      </div>
    </main>
  );
}
