import { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Download,
  Eye,
  IndianRupee,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";

import API from "../api/axios";
import Navbar from "../components/Navbar";
import ImagePicker from "../components/ImagePicker";
import {
  formatSpecsText,
  formatVariantsText,
  parseLines,
  parseSpecsText,
  parseVariantsText,
} from "../utils/productFormHelpers";
import "./SellerDashboard.css";

const EMPTY_PRODUCT = {
  name: "",
  description: "",
  price: "",
  originalPrice: "",
  category: "",
  brand: "",
  sku: "",
  image: "",
  galleryImagesText: "",
  highlightsText: "",
  variantsText: "",
  specsText: "",
  stock: "",
  rating: "0",
};

const ORDER_STATUSES = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

function SellerDashboard() {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [returns, setReturns] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [view, setView] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [trackingForm, setTrackingForm] = useState({ carrier: "", trackingNumber: "" });

  const loadWorkspace = async () => {
    try {
      setError("");
      const [productResponse, orderResponse, returnsResponse, questionsResponse] = await Promise.all([
        API.get("/products/seller/mine"),
        API.get("/orders/seller/mine"),
        API.get("/orders/seller/returns"),
        API.get("/questions/seller/mine"),
      ]);
      setProducts(productResponse.data.products || []);
      setOrders(orderResponse.data.orders || []);
      setReturns(returnsResponse.data.orders || []);
      setQuestions(questionsResponse.data.questions || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your seller workspace.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(loadWorkspace);
  }, []);

  const visibleProducts = useMemo(() => {
    const term = query.trim().toLowerCase();
    return products.filter((product) =>
      [product.name, product.category, product.brand].some((value) =>
        String(value || "").toLowerCase().includes(term)
      )
    );
  }, [products, query]);

  const visibleOrders = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders.filter((order) =>
      [order.orderId, order.customer?.fullName, order.customer?.email].some((value) =>
        String(value || "").toLowerCase().includes(term)
      )
    );
  }, [orders, query]);

  const revenue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce((sum, order) => sum + Number(order.total || 0), 0);
  const monthlySales = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const amount = orders
      .filter((order) => {
        const created = new Date(order.createdAt);
        return (
          order.status !== "Cancelled" &&
          created.getFullYear() === date.getFullYear() &&
          created.getMonth() === date.getMonth()
        );
      })
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    return { key, label: date.toLocaleDateString("en-IN", { month: "short" }), amount };
  });

  const exportSalesReport = () => {
    const rows = [
      ["Order ID", "Date", "Customer", "Status", "Payment", "Amount"],
      ...orders.map((order) => [
        order.orderId,
        new Date(order.createdAt).toISOString(),
        order.customer?.fullName || "",
        order.status,
        order.paymentStatus,
        order.total,
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "codealpha-sales-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const openProductForm = (product = null) => {
    setEditingId(product?._id || "");
    setForm(
      product
        ? {
            name: product.name || "",
            description: product.description || "",
            price: String(product.price ?? ""),
            originalPrice: String(product.originalPrice || ""),
            category: product.category || "",
            brand: product.brand || "",
            sku: product.sku || "",
            image: product.image || "",
            galleryImagesText: (product.images || []).join("\n"),
            highlightsText: (product.highlights || []).join("\n"),
            variantsText: formatVariantsText(product.variants),
            specsText: formatSpecsText(product.specifications),
            stock: String(product.stock ?? ""),
            rating: String(product.rating ?? 0),
          }
        : EMPTY_PRODUCT
    );
    setFormOpen(true);
  };

  const saveProduct = async (event) => {
    event.preventDefault();
    const price = Number(form.price);
    const originalPrice = Number(form.originalPrice) || 0;
    const stock = Number(form.stock);
    const rating = Number(form.rating);

    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0 || rating < 0 || rating > 5) {
      setError("Enter a valid price, stock quantity, and rating from 0 to 5.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      const payload = {
        name: form.name,
        description: form.description,
        price,
        originalPrice,
        category: form.category,
        brand: form.brand,
        sku: form.sku,
        image: form.image,
        images: parseLines(form.galleryImagesText),
        highlights: parseLines(form.highlightsText),
        variants: parseVariantsText(form.variantsText),
        specifications: parseSpecsText(form.specsText),
        stock,
        rating,
      };
      if (editingId) {
        await API.put(`/products/seller/${editingId}`, payload);
      } else {
        await API.post("/products/seller", payload);
      }
      setFormOpen(false);
      setEditingId("");
      setForm(EMPTY_PRODUCT);
      await loadWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save this product.");
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (product) => {
    if (!window.confirm(`Remove “${product.name}” from your catalog?`)) return;
    try {
      await API.delete(`/products/seller/${product._id}`);
      setProducts((previous) => previous.filter((item) => item._id !== product._id));
    } catch (err) {
      setError(err.response?.data?.message || "Unable to remove this product.");
    }
  };

  const updateStatus = async (orderId, status) => {
    try {
      setUpdating(orderId);
      const { data } = await API.put(`/orders/seller/${orderId}/status`, { status });
      setOrders((previous) => previous.map((order) => (order.orderId === orderId ? data.order : order)));
      setSelectedOrder((previous) => (previous?.orderId === orderId ? data.order : previous));
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update order status.");
    } finally {
      setUpdating("");
    }
  };

  const openOrderModal = (order) => {
    setSelectedOrder(order);
    setTrackingForm({
      carrier: order.tracking?.carrier || "",
      trackingNumber: order.tracking?.trackingNumber || "",
    });
  };

  const saveOrderTracking = async (event) => {
    event.preventDefault();
    if (!selectedOrder) return;
    try {
      const { data } = await API.put(`/orders/seller/${selectedOrder.orderId}/tracking`, trackingForm);
      setOrders((prev) => prev.map((o) => (o.orderId === selectedOrder.orderId ? data.order : o)));
      setSelectedOrder(data.order);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update shipment tracking.");
    }
  };

  const answerQuestion = async (questionId) => {
    const answer = (answerDrafts[questionId] || "").trim();
    if (!answer) return;
    try {
      const { data } = await API.put(`/questions/${questionId}/answer`, { answer });
      setQuestions((curr) => curr.map((q) => (q._id === questionId ? data.question : q)));
      setAnswerDrafts((curr) => ({ ...curr, [questionId]: "" }));
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save answer.");
    }
  };

  return (
    <div className="seller-page">
      <Navbar />
      <main className="seller-shell">
        <header className="seller-heading">
          <div>
            <span className="seller-eyebrow">SELLER WORKSPACE</span>
            <h1>Your store, at a glance</h1>
            <p>Manage your catalog, shipments, returns, and customer Q&amp;A.</p>
          </div>
          <button type="button" className="seller-primary-button" onClick={() => openProductForm()}>
            <Plus size={17} /> Add product
          </button>
        </header>

        <nav className="seller-tabs" aria-label="Seller workspace sections">
          {[
            ["overview", "Overview"],
            ["products", "Products"],
            ["orders", "Orders"],
            ["returns", "Returns"],
            ["questions", "Q&A"],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={view === key ? "active" : ""}
              onClick={() => {
                setView(key);
                setQuery("");
              }}
            >
              {label}
              <span>
                {key === "products"
                  ? products.length
                  : key === "orders"
                    ? orders.length
                    : key === "returns"
                      ? returns.length
                      : key === "questions"
                        ? questions.length
                        : ""}
              </span>
            </button>
          ))}
        </nav>

        {error && (
          <div className="seller-alert" role="alert">
            {error}
            <button type="button" onClick={() => setError("")} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        {view === "overview" ? (
          <>
            <section className="seller-stats">
              <article>
                <span className="seller-stat-icon indigo"><Boxes size={20} /></span>
                <div><small>Your products</small><strong>{products.length}</strong></div>
              </article>
              <article>
                <span className="seller-stat-icon blue"><ShoppingBag size={20} /></span>
                <div><small>Total orders</small><strong>{orders.length}</strong></div>
              </article>
              <article>
                <span className="seller-stat-icon green"><IndianRupee size={20} /></span>
                <div><small>Order value</small><strong>{formatCurrency(revenue)}</strong></div>
              </article>
              <article>
                <span className="seller-stat-icon amber"><Truck size={20} /></span>
                <div>
                  <small>Needs attention</small>
                  <strong>{orders.filter((order) => ["Placed", "Processing"].includes(order.status)).length}</strong>
                </div>
              </article>
            </section>

            <section className="seller-panel seller-analytics">
              <div className="seller-panel-heading">
                <div><h2>Sales report</h2><p>Order revenue over the last six months.</p></div>
                <button type="button" className="seller-primary-button compact" onClick={exportSalesReport}>
                  <Download size={16} /> Export CSV
                </button>
              </div>
              <div className="seller-sales-chart" role="img" aria-label="Monthly order revenue for the last six months">
                {monthlySales.map((month) => (
                  <div key={month.key}>
                    <span
                      title={formatCurrency(month.amount)}
                      style={{
                        height: `${Math.max(4, revenue ? (month.amount / Math.max(...monthlySales.map((entry) => entry.amount), 1)) * 100 : 4)}%`,
                      }}
                    />
                    <strong>{formatCurrency(month.amount)}</strong>
                    <small>{month.label}</small>
                  </div>
                ))}
              </div>
              <p className="seller-low-stock">
                Low stock: {products.filter((product) => Number(product.stock) > 0 && Number(product.stock) <= 5).length} products need restocking · Out of stock: {products.filter((product) => Number(product.stock) === 0).length}
              </p>
            </section>

            <section className="seller-panel">
              <div className="seller-panel-heading">
                <div><h2>Recent orders</h2><p>Latest orders for products in your catalog.</p></div>
                <button type="button" className="seller-text-button" onClick={() => setView("orders")}>View all orders →</button>
              </div>
              {loading ? (
                <div className="seller-empty">Loading your workspace...</div>
              ) : orders.length === 0 ? (
                <div className="seller-empty">
                  <ShoppingBag size={30} />
                  <strong>No orders yet</strong>
                  <span>Orders for your products will show up here.</span>
                </div>
              ) : (
                <div className="seller-order-list">
                  {orders.slice(0, 5).map((order) => (
                    <button type="button" className="seller-order-row" key={order._id} onClick={() => openOrderModal(order)}>
                      <span className="seller-order-symbol"><Package size={18} /></span>
                      <span className="seller-order-main">
                        <strong>{order.orderId}</strong>
                        <small>{order.customer?.fullName || "Customer"} · {order.items?.length || 0} item(s)</small>
                      </span>
                      <span className={`seller-status ${order.status?.toLowerCase()}`}>{order.status}</span>
                      <strong className="seller-order-price">{formatCurrency(order.total)}</strong>
                      <Eye size={16} className="seller-order-eye" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : view === "returns" ? (
          <section className="seller-panel">
            <div className="seller-panel-heading">
              <div><h2>Customer return requests</h2><p>Track return status and pickup progress on your orders.</p></div>
            </div>
            {returns.length === 0 ? (
              <div className="seller-empty"><strong>No return requests</strong><span>Returned orders from your store will appear here.</span></div>
            ) : (
              <div className="seller-table-wrap">
                <table className="seller-table">
                  <thead>
                    <tr><th>Order</th><th>Customer</th><th>Return Status</th><th>Pickup</th><th>Reason</th><th>Amount</th></tr>
                  </thead>
                  <tbody>
                    {returns.map((o) => (
                      <tr key={o._id}>
                        <td><strong>{o.orderId}</strong></td>
                        <td>{o.customer?.fullName || "Customer"}</td>
                        <td><span className="seller-status">{o.returnRequest?.status}</span></td>
                        <td>{o.returnRequest?.pickupStatus || "Not requested"}</td>
                        <td>{o.returnRequest?.reason}</td>
                        <td>{formatCurrency(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : view === "questions" ? (
          <section className="seller-panel">
            <div className="seller-panel-heading">
              <div><h2>Customer Q&amp;A</h2><p>Answer shopper questions about your listed products.</p></div>
            </div>
            {questions.length === 0 ? (
              <div className="seller-empty"><strong>No questions yet</strong><span>Questions asked on your product pages will appear here.</span></div>
            ) : (
              <div className="seller-qa-list">
                {questions.map((q) => (
                  <article key={q._id} className="seller-qa-card">
                    <div>
                      <strong>{q.product?.name || "Product"}</strong>
                      <p><strong>Q:</strong> {q.question}</p>
                      {q.answer && <p className="seller-qa-answer"><strong>A:</strong> {q.answer}</p>}
                    </div>
                    <div className="seller-qa-reply">
                      <input
                        type="text"
                        placeholder={q.answer ? "Update answer..." : "Write your answer..."}
                        value={answerDrafts[q._id] ?? ""}
                        onChange={(e) => setAnswerDrafts((curr) => ({ ...curr, [q._id]: e.target.value }))}
                      />
                      <button type="button" className="seller-primary-button compact" onClick={() => answerQuestion(q._id)}>
                        {q.answer ? "Update" : "Reply"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="seller-panel">
            <div className="seller-panel-heading seller-list-heading">
              <div>
                <h2>{view === "products" ? "Your catalog" : "Customer orders"}</h2>
                <p>{view === "products" ? "Only you can edit these products." : "Each order contains products from your store only."}</p>
              </div>
              <label className="seller-search">
                <Search size={17} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={view === "products" ? "Search products..." : "Search orders..."}
                />
              </label>
              {view === "products" && (
                <button type="button" className="seller-primary-button compact" onClick={() => openProductForm()}>
                  <Plus size={16} /> Add
                </button>
              )}
            </div>

            {loading ? (
              <div className="seller-empty">Loading your workspace...</div>
            ) : view === "products" ? (
              visibleProducts.length === 0 ? (
                <div className="seller-empty">
                  <Boxes size={30} />
                  <strong>No products found</strong>
                  <span>Add products to list them in the store.</span>
                  <button type="button" className="seller-primary-button" onClick={() => openProductForm()}>
                    <Plus size={16} /> Add product
                  </button>
                </div>
              ) : (
                <div className="seller-table-wrap">
                  <table className="seller-table">
                    <thead>
                      <tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Rating</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {visibleProducts.map((product) => (
                        <tr key={product._id}>
                          <td>
                            <div className="seller-product-cell">
                              <img
                                src={product.image || "/product-placeholder.svg"}
                                alt=""
                                onError={(event) => {
                                  event.currentTarget.onerror = null;
                                  event.currentTarget.src = "/product-placeholder.svg";
                                }}
                              />
                              <div>
                                <strong>{product.name}</strong>
                                {product.brand && <small>{product.brand}</small>}
                              </div>
                            </div>
                          </td>
                          <td>{product.category}</td>
                          <td>{formatCurrency(product.price)}</td>
                          <td>{product.stock}</td>
                          <td>{Number(product.rating || 0).toFixed(1)}</td>
                          <td>
                            <div className="seller-row-actions">
                              <button type="button" onClick={() => openProductForm(product)} aria-label={`Edit ${product.name}`}>
                                <Pencil size={15} />
                              </button>
                              <button type="button" onClick={() => deleteProduct(product)} aria-label={`Delete ${product.name}`}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : visibleOrders.length === 0 ? (
              <div className="seller-empty">
                <ShoppingBag size={30} />
                <strong>No orders found</strong>
                <span>New customer orders will appear here.</span>
              </div>
            ) : (
              <div className="seller-table-wrap">
                <table className="seller-table">
                  <thead>
                    <tr><th>Order</th><th>Customer</th><th>Date</th><th>Amount</th><th>Payment</th><th>Status</th><th>Details</th></tr>
                  </thead>
                  <tbody>
                    {visibleOrders.map((order) => (
                      <tr key={order._id}>
                        <td><strong>{order.orderId}</strong></td>
                        <td>
                          {order.customer?.fullName || order.user?.name || "Customer"}
                          <small>{order.customer?.email || order.user?.email}</small>
                        </td>
                        <td>{order.createdAt ? new Date(order.createdAt).toLocaleDateString("en-IN") : "—"}</td>
                        <td>{formatCurrency(order.total)}</td>
                        <td>
                          {order.paymentMethod || "Cash on Delivery"}
                          <small>{order.paymentStatus === "Paid" ? "Successful" : order.paymentStatus || "Pending"}</small>
                        </td>
                        <td>
                          <select
                            className="seller-status-select"
                            value={order.status}
                            disabled={updating === order.orderId}
                            onChange={(event) => updateStatus(order.orderId, event.target.value)}
                            aria-label={`Update ${order.orderId} status`}
                          >
                            {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
                          </select>
                        </td>
                        <td>
                          <button type="button" className="seller-view-button" onClick={() => openOrderModal(order)}>
                            <Eye size={15} /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {formOpen && (
        <div className="seller-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
          <form className="seller-modal" onSubmit={saveProduct}>
            <div className="seller-modal-heading">
              <div><span>PRODUCT CATALOG</span><h2>{editingId ? "Edit product" : "Add product"}</h2></div>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Close product form"><X size={19} /></button>
            </div>
            <div className="seller-form-grid">
              <label>Product name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Category<input required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
              <label>Brand<input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} placeholder="Optional" /></label>
              <label>SKU<input value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} placeholder="Optional" /></label>
              <label>Selling price (₹)<input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
              <label>Original MRP (₹)<input type="number" min="0" step="0.01" value={form.originalPrice} onChange={(event) => setForm({ ...form, originalPrice: event.target.value })} placeholder="Optional (for discount badge)" /></label>
              <label>Stock quantity<input required type="number" min="0" step="1" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></label>
              <label>Rating (0–5)<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(event) => setForm({ ...form, rating: event.target.value })} /></label>
              <div className="seller-form-wide"><ImagePicker value={form.image} onChange={(image) => setForm({ ...form, image })} /></div>
              <label className="seller-form-wide">Additional gallery image URLs (one per line)<textarea rows="2" value={form.galleryImagesText} onChange={(event) => setForm({ ...form, galleryImagesText: event.target.value })} placeholder="https://..." /></label>
              <label className="seller-form-wide">Description<textarea required rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
              <label>Key highlights (one per line)<textarea rows="3" value={form.highlightsText} onChange={(event) => setForm({ ...form, highlightsText: event.target.value })} placeholder="Fast charging&#10;1-year warranty" /></label>
              <label>Variants (Name: Opt1, Opt2)<textarea rows="3" value={form.variantsText} onChange={(event) => setForm({ ...form, variantsText: event.target.value })} placeholder="Size: S, M, L" /></label>
              <label className="seller-form-wide">Specifications (Key: Value per line)<textarea rows="2" value={form.specsText} onChange={(event) => setForm({ ...form, specsText: event.target.value })} placeholder="Material: Cotton&#10;Weight: 250g" /></label>
            </div>
            <div className="seller-modal-actions">
              <button type="button" className="seller-secondary-button" onClick={() => setFormOpen(false)}>Cancel</button>
              <button type="submit" className="seller-primary-button" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Add product"}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedOrder && (
        <div className="seller-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}>
          <section className="seller-modal seller-order-modal">
            <div className="seller-modal-heading">
              <div><span>ORDER DETAILS</span><h2>{selectedOrder.orderId}</h2></div>
              <button type="button" onClick={() => setSelectedOrder(null)} aria-label="Close order details"><X size={19} /></button>
            </div>
            <div className="seller-order-information">
              <div>
                <span>Customer</span>
                <strong>{selectedOrder.customer?.fullName || "Customer"}</strong>
                <small>{selectedOrder.customer?.email || ""} · {selectedOrder.customer?.phone || ""}</small>
              </div>
              <div>
                <span>Delivery address ({selectedOrder.shippingMethod || "Standard"})</span>
                <strong>{[selectedOrder.customer?.address, selectedOrder.customer?.city, selectedOrder.customer?.state, selectedOrder.customer?.pincode].filter(Boolean).join(", ") || "Not available"}</strong>
                {selectedOrder.orderNote && <small>Customer note: {selectedOrder.orderNote}</small>}
              </div>
              <div>
                <span>Payment</span>
                <strong>{selectedOrder.paymentMethod || "Cash on Delivery"}</strong>
                <small>{selectedOrder.paymentStatus === "Paid" ? "Successful" : selectedOrder.paymentStatus || "Pending"}</small>
              </div>
            </div>
            <div className="seller-order-modal-items">
              {selectedOrder.items?.map((item, index) => (
                <div key={item._id || `${item.name}-${index}`}>
                  <span>{item.name}{item.variant ? ` (${item.variant})` : ""} × {item.quantity}</span>
                  <strong>{formatCurrency(Number(item.price) * Number(item.quantity))}</strong>
                </div>
              ))}
            </div>
            <form className="seller-tracking-form" onSubmit={saveOrderTracking}>
              <input
                placeholder="Carrier (e.g. BlueDart)"
                value={trackingForm.carrier}
                onChange={(e) => setTrackingForm({ ...trackingForm, carrier: e.target.value })}
              />
              <input
                placeholder="Tracking number"
                value={trackingForm.trackingNumber}
                onChange={(e) => setTrackingForm({ ...trackingForm, trackingNumber: e.target.value })}
              />
              <button type="submit" className="seller-primary-button compact">Save tracking</button>
            </form>
            <div className="seller-modal-actions seller-order-total">
              <span>Total</span>
              <strong>{formatCurrency(selectedOrder.total)}</strong>
            </div>
            <div className="seller-modal-actions">
              <button type="button" className="seller-secondary-button" onClick={() => setSelectedOrder(null)}>Close</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default SellerDashboard;
