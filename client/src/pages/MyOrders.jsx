import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  Package,
  CheckCircle,
  Clock,
  Truck,
  ShoppingBag,
  Bell,
  Printer,
  RotateCcw,
  XCircle,
  Search,
} from "lucide-react";

import API from "../api/axios";
import { getAuthToken } from "../utils/authStorage";
import { addProductToCart } from "../utils/cartStorage";
import Navbar from "../components/Navbar";
import "./MyOrders.css";

const trackingSteps = [
  { name: "Placed", label: "Order Placed", icon: ShoppingBag },
  { name: "Processing", label: "Processing", icon: Clock },
  { name: "Shipped", label: "Shipped", icon: Truck },
  { name: "Delivered", label: "Delivered", icon: CheckCircle },
];

function OrderTracking({ status }) {
  const currentIndex = trackingSteps.findIndex((step) => step.name === status);

  if (status === "Cancelled") {
    return (
      <div className="cancelled-tracking">
        <span>✕</span>
        <div>
          <strong>Order Cancelled</strong>
          <p>This order has been cancelled.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="tracking-section">
      <h3>Order Tracking</h3>

      <div className="tracking-timeline">
        {trackingSteps.map((step, index) => {
          const Icon = step.icon;
          const completed = index <= currentIndex;
          const active = index === currentIndex;

          return (
            <div
              className={`tracking-step ${completed ? "completed" : ""} ${active ? "active" : ""}`}
              key={step.name}
            >
              <div className="tracking-icon">
                <Icon size={19} />
              </div>

              <div className="tracking-step-info">
                <strong>{step.label}</strong>
                <span>{completed ? (active ? "Current status" : "Completed") : "Pending"}</span>
              </div>

              {index !== trackingSteps.length - 1 && (
                <div className={`tracking-line ${index < currentIndex ? "line-completed" : ""}`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MyOrders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnMessage, setReturnMessage] = useState("");
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [returnPolicies, setReturnPolicies] = useState([]);
  const [nowMs] = useState(() => Date.now());

  const token = getAuthToken();

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const { data } = await API.get("/orders/my-orders");
        setOrders(Array.isArray(data) ? data : data.orders || []);
      } catch (err) {
        setError(err.response?.data?.message || "Unable to load your orders.");
      } finally {
        setLoading(false);
      }
    };

    if (token) fetchOrders();
    API.get("/return-policies").then(({ data }) => setReturnPolicies(data.policies || [])).catch(() => {});
  }, [token]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesTab =
        statusFilter === "All" ||
        (statusFilter === "Active" && ["Placed", "Processing", "Shipped"].includes(order.status)) ||
        (statusFilter === "Delivered" && order.status === "Delivered") ||
        (statusFilter === "Cancelled" && order.status === "Cancelled") ||
        (statusFilter === "Returns" && order.returnRequest?.status && order.returnRequest.status !== "None");

      const matchesSearch =
        !q ||
        String(order.orderId || "").toLowerCase().includes(q) ||
        (order.items || []).some((item) => String(item.name || "").toLowerCase().includes(q));

      return matchesTab && matchesSearch;
    });
  }, [orders, statusFilter, searchQuery]);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const formatDate = (date) => {
    if (!date) return "Not available";
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const getApplicableReturnPolicies = (order) => {
    if (!order) return [];
    const byCategory = new Map(
      returnPolicies.map((policy) => [String(policy.category).trim().toLocaleLowerCase("en-US"), policy])
    );
    const categories = [
      ...new Set(
        (order.items || []).map((item) => String(item.category || "").trim().toLocaleLowerCase("en-US")).filter(Boolean)
      ),
    ];
    return (categories.length ? categories : ["default"])
      .map((category) => byCategory.get(category) || byCategory.get("default"))
      .filter(Boolean);
  };

  const getReturnWindow = (order) => {
    const applicable = getApplicableReturnPolicies(order);
    return applicable.length ? Math.min(...applicable.map((policy) => policy.returnWindowDays)) : 14;
  };

  const canRequestReturn = (order) => {
    const applicable = getApplicableReturnPolicies(order);
    if (applicable.some((policy) => !policy.active || policy.returnWindowDays === 0)) return false;
    const deliveredAt = order.deliveredAt || order.updatedAt;
    return !deliveredAt || nowMs - new Date(deliveredAt).getTime() <= getReturnWindow(order) * 86400000;
  };

  const markNotificationsRead = async (order) => {
    try {
      const { data } = await API.put(`/orders/${order.orderId}/notifications/read`);
      setOrders((current) =>
        current.map((item) => (item.orderId === order.orderId ? { ...item, notifications: data.notifications } : item))
      );
    } catch (err) {
      setError(err.response?.data?.message || "Could not mark notifications as read.");
    }
  };

  const handleCancelOrder = async (event) => {
    event.preventDefault();
    if (!cancelTarget) return;
    try {
      setCancelling(true);
      const { data } = await API.put(`/orders/${cancelTarget}/cancel`, { reason: cancelReason });
      setOrders((prev) => prev.map((o) => (o.orderId === cancelTarget ? data.order : o)));
      setReturnMessage(data.message || "Order cancelled.");
      setCancelTarget(null);
      setCancelReason("");
    } catch (err) {
      setReturnMessage(err.response?.data?.message || "Could not cancel this order.");
    } finally {
      setCancelling(false);
    }
  };

  const handleReorder = async (order) => {
    try {
      const { data } = await API.get("/products");
      const liveMap = new Map((data.products || []).map((p) => [p._id, p]));
      let addedCount = 0;
      for (const item of order.items || []) {
        const product = liveMap.get(String(item.product));
        if (product && Number(product.stock) > 0) {
          const res = addProductToCart(product, Math.min(Number(item.quantity) || 1, Number(product.stock)), item.variant || "");
          if (res.ok) addedCount += 1;
        }
      }
      if (addedCount > 0) {
        navigate("/cart");
      } else {
        setReturnMessage("None of the items from this order are currently in stock.");
      }
    } catch {
      setReturnMessage("Could not add items to cart right now.");
    }
  };

  const printInvoice = (order) => {
    const popup = window.open("", "_blank");
    if (!popup) {
      setError("Allow pop-ups to print or save your invoice.");
      return;
    }
    const escape = (value) =>
      String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]);
    const rows = (order.items || [])
      .map(
        (item) =>
          `<tr><td>${escape(item.name)}${item.variant ? ` (${escape(item.variant)})` : ""}</td><td>${Number(item.quantity)}</td><td>₹${Number(item.price).toLocaleString("en-IN")}</td><td>₹${(Number(item.price) * Number(item.quantity)).toLocaleString("en-IN")}</td></tr>`
      )
      .join("");
    popup.document.write(
      `<!doctype html><html><head><title>Invoice ${escape(order.orderId)}</title><meta charset="utf-8"><style>body{font:14px Arial,sans-serif;color:#222;margin:40px}header{display:flex;justify-content:space-between;border-bottom:2px solid #302a5f;padding-bottom:18px}h1{font-size:24px}table{width:100%;border-collapse:collapse;margin-top:28px}th,td{text-align:left;padding:12px;border-bottom:1px solid #ddd}th{background:#f5f3fa}.summary{text-align:right;margin-top:16px;line-height:1.8}.total{font-size:18px;font-weight:bold}.muted{color:#666;line-height:1.6}@media print{button{display:none}}</style></head><body><header><div><h1>CodeAlpha Store · Invoice</h1><p class="muted">Order ${escape(order.orderId)}<br>Placed ${escape(formatDate(order.createdAt))}<br>Status: ${escape(order.status)} · ${escape(order.shippingMethod || "Standard")} delivery</p></div><div><strong>${escape(order.customer?.fullName)}</strong><p class="muted">${escape(order.customer?.address)}<br>${escape([order.customer?.city, order.customer?.state, order.customer?.pincode].filter(Boolean).join(", "))}<br>${escape(order.customer?.email)}</p></div></header><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="summary"><div>Subtotal: ₹${Number(order.subtotal || 0).toLocaleString("en-IN")}</div>${order.discount ? `<div>Coupon (${escape(order.couponCode)}): −₹${Number(order.discount).toLocaleString("en-IN")}</div>` : ""}<div>Shipping: ${order.shipping ? `₹${Number(order.shipping).toLocaleString("en-IN")}` : "FREE"}</div><div class="total">Total: ₹${Number(order.total || 0).toLocaleString("en-IN")}</div></div><p class="muted">Payment: ${escape(order.paymentStatus === "Paid" ? "Successful" : order.paymentStatus)} · ${escape(order.paymentMethod)}</p><button onclick="window.print()">Print / Save as PDF</button><script>window.onload=()=>window.print()</script></body></html>`
    );
    popup.document.close();
  };

  const submitReturn = async (event) => {
    event.preventDefault();
    if (!returnTarget) return;
    try {
      setReturnSubmitting(true);
      setReturnMessage("");
      const { data } = await API.post(`/orders/${returnTarget}/return`, { reason: returnReason });
      setOrders((previous) => previous.map((order) => (order.orderId === returnTarget ? data.order : order)));
      setReturnTarget(null);
      setReturnReason("");
      setReturnMessage(data.message);
    } catch (requestError) {
      setReturnMessage(requestError.response?.data?.message || "Unable to send return request.");
    } finally {
      setReturnSubmitting(false);
    }
  };

  return (
    <div className="my-orders-page">
      <Navbar />

      <main className="orders-container">
        <div className="orders-heading">
          <div>
            <h1>My Orders</h1>
            <p>Track shipments, cancel active orders, reorder favorites, and manage returns.</p>
          </div>

          <Link to="/" className="continue-shopping">Continue Shopping →</Link>
        </div>

        <div className="orders-filter-bar">
          <div className="orders-tabs" role="tablist">
            {["All", "Active", "Delivered", "Cancelled", "Returns"].map((tab) => (
              <button
                type="button"
                key={tab}
                className={statusFilter === tab ? "active" : ""}
                onClick={() => setStatusFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
          <label className="orders-search-box">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search order ID or item..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
        </div>

        {returnMessage && !returnTarget && !cancelTarget && (
          <p className="return-feedback" role="status">{returnMessage}</p>
        )}

        {loading ? (
          <div className="orders-message">Loading your orders...</div>
        ) : error ? (
          <div className="orders-message error">{error}</div>
        ) : filteredOrders.length === 0 ? (
          <div className="empty-orders">
            <Package size={55} />
            <h2>{orders.length ? "No matching orders" : "No Orders Yet"}</h2>
            <p>{orders.length ? "Try clearing your status tab or search term." : "You haven't placed any orders yet."}</p>
            <Link to="/">Start Shopping</Link>
          </div>
        ) : (
          <div className="orders-list">
            {filteredOrders.map((order) => (
              <div className="order-card" key={order._id}>
                <div className="order-top">
                  <div>
                    <span className="order-label">Order ID</span>
                    <strong>{order.orderId}</strong>
                    <small>
                      Placed {formatDate(order.createdAt)}
                      {order.estimatedDelivery && order.status !== "Cancelled" && order.status !== "Delivered"
                        ? ` · Est. delivery ${formatDate(order.estimatedDelivery)}`
                        : ""}
                    </small>
                  </div>

                  <span className={`order-status ${order.status?.toLowerCase()}`}>{order.status}</span>
                  <div className="order-top-buttons">
                    <button className="invoice-button" type="button" onClick={() => handleReorder(order)}>
                      <RotateCcw size={15} /> Buy Again
                    </button>
                    <button className="invoice-button" type="button" onClick={() => printInvoice(order)}>
                      <Printer size={15} /> Invoice
                    </button>
                  </div>
                </div>

                <div className="order-info">
                  <div>
                    <span>Items &amp; Delivery</span>
                    <strong>{order.items?.length || 0} Product(s) · {order.shippingMethod || "Standard"}</strong>
                    {order.orderNote && <small>Note: {order.orderNote}</small>}
                  </div>

                  <div>
                    <span>Payment Method</span>
                    <strong>{order.paymentMethod}</strong>
                    <small>
                      Payment: {order.paymentStatus === "Paid" ? "Successful" : order.paymentStatus === "Refunded" ? "Refunded" : order.paymentStatus || "Pending"}
                    </small>
                  </div>

                  <div>
                    <span>Total Amount</span>
                    <strong className="order-total">₹{Number(order.total || 0).toLocaleString("en-IN")}</strong>
                    {Number(order.discount) > 0 && (
                      <small>Saved ₹{Number(order.discount).toLocaleString("en-IN")} ({order.couponCode})</small>
                    )}
                  </div>
                </div>

                {order.tracking?.trackingNumber && (
                  <div className="order-shipment-banner">
                    <Truck size={16} />
                    <span>
                      <strong>Shipment tracking:</strong> {order.tracking.carrier || "Carrier"} · {order.tracking.trackingNumber}
                    </span>
                  </div>
                )}

                <div className="order-products">
                  {order.items?.map((item, index) => (
                    <div className="order-product" key={item._id || index}>
                      <div className="order-product-image">
                        {item.image ? <img src={item.image} alt={item.name} /> : <Package size={25} />}
                      </div>

                      <div className="order-product-details">
                        <strong>{item.name}</strong>
                        <span>
                          Quantity: {item.quantity}
                          {item.variant ? ` · ${item.variant}` : ""}
                        </span>
                      </div>

                      <strong>₹{Number(item.price * item.quantity).toLocaleString("en-IN")}</strong>
                    </div>
                  ))}
                </div>

                <OrderTracking status={order.status} />

                {order.status === "Cancelled" && order.cancellationReason && (
                  <p className="order-cancel-note">Cancellation reason: {order.cancellationReason}</p>
                )}

                {order.notifications?.length > 0 && (
                  <section className="order-notifications">
                    <div className="order-notifications-heading">
                      <h3><Bell size={17} /> Updates</h3>
                      {order.notifications.some((item) => !item.readAt) && (
                        <button type="button" onClick={() => markNotificationsRead(order)}>Mark all read</button>
                      )}
                    </div>
                    <div className="order-notifications-list">
                      {[...order.notifications].reverse().map((item, index) => (
                        <article className={!item.readAt ? "unread" : ""} key={`${item.createdAt}-${index}`}>
                          <strong>{item.title}</strong>
                          <p>{item.message}</p>
                          <small>{new Date(item.createdAt).toLocaleString("en-IN")}</small>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {order.returnRequest?.status && order.returnRequest.status !== "None" && (
                  <section className="return-timeline">
                    <div className="return-timeline-heading">
                      <h3>Return &amp; refund progress</h3>
                      <span className={`return-state ${order.returnRequest.status.toLowerCase()}`}>
                        {order.returnRequest.status === "Refunded" ? "Refund successful" : order.returnRequest.status}
                      </span>
                    </div>
                    <p className="return-reason">{order.returnRequest.reason}</p>
                    {order.returnRequest.pickupStatus && order.returnRequest.pickupStatus !== "Not requested" && (
                      <div className="return-pickup-info">
                        <Truck size={17} />
                        <span>
                          <strong>Pickup: {order.returnRequest.pickupStatus}</strong>
                          {order.returnRequest.pickupScheduledAt && <> · {formatDate(order.returnRequest.pickupScheduledAt)}</>}
                          {order.returnRequest.trackingNumber && <> · {order.returnRequest.carrier} {order.returnRequest.trackingNumber}</>}
                        </span>
                      </div>
                    )}
                    <ol>
                      {(order.returnRequest.timeline || []).map((event, index) => (
                        <li key={`${event.createdAt}-${index}`}>
                          <span className="return-timeline-dot" />
                          <div>
                            <strong>{event.status}</strong>
                            <p>{event.message}</p>
                            <small>{new Date(event.createdAt).toLocaleString("en-IN")}</small>
                          </div>
                        </li>
                      ))}
                      {order.returnRequest.status === "Approved" && order.returnRequest.pickupStatus !== "Inspected" && (
                        <li className="upcoming">
                          <span className="return-timeline-dot" />
                          <div>
                            <strong>Refund pending</strong>
                            <p>Refund will be processed after pickup and item inspection.</p>
                          </div>
                        </li>
                      )}
                    </ol>
                  </section>
                )}

                {order.returnRequest?.status === "Refunded" && (
                  <div className="refund-success-card" role="status">
                    <CheckCircle size={24} />
                    <div>
                      <strong>Refund successful</strong>
                      <p>
                        {order.items?.map((item) => item.name).join(", ")} ·{" "}
                        {`₹${Number(order.total || 0).toLocaleString("en-IN")}`} refunded on{" "}
                        {formatDate(order.returnRequest.resolvedAt)}.
                      </p>
                      {order.returnRequest.adminNote && <small>{order.returnRequest.adminNote}</small>}
                    </div>
                  </div>
                )}

                {order.returnRequest?.status === "Approved" && (
                  <div className="refund-pending-card" role="status">
                    <Clock size={21} />
                    <div>
                      <strong>Return approved · Refund pending</strong>
                      <p>The administrator is processing your refund. This order will show “Refund successful” once the refund is completed.</p>
                    </div>
                  </div>
                )}

                <div className="order-return-area">
                  {["Placed", "Processing"].includes(order.status) && (
                    <button
                      type="button"
                      className="cancel-order-btn"
                      onClick={() => {
                        setCancelTarget(order.orderId);
                        setCancelReason("");
                      }}
                    >
                      <XCircle size={15} /> Cancel Order
                    </button>
                  )}

                  {order.returnRequest?.status === "Requested" ? (
                    <p>Return request: <strong>Under review</strong></p>
                  ) : order.returnRequest?.status === "Rejected" ? (
                    <p>
                      Return request: <strong>Declined</strong>
                      {order.returnRequest.adminNote ? ` · ${order.returnRequest.adminNote}` : ""}
                    </p>
                  ) : (order.returnRequest?.status === "None" || !order.returnRequest?.status) &&
                    order.status === "Delivered" ? (
                    canRequestReturn(order) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReturnTarget(order.orderId);
                          setReturnMessage("");
                        }}
                      >
                        Request a return
                      </button>
                    ) : (
                      <p>This order is outside its category return policy.</p>
                    )
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        {returnTarget && (
          <div className="return-dialog-backdrop">
            <form className="return-dialog" onSubmit={submitReturn}>
              <h2>Request a return</h2>
              <p>
                Order {returnTarget}. Category policy:{" "}
                {getReturnWindow(orders.find((order) => order.orderId === returnTarget))} days from delivery.
              </p>
              <label htmlFor="return-reason">Reason for return</label>
              <textarea
                id="return-reason"
                value={returnReason}
                onChange={(event) => setReturnReason(event.target.value)}
                minLength="5"
                maxLength="500"
                required
                placeholder="Tell us why you’d like to return this order"
              />
              <div>
                <button type="button" onClick={() => { setReturnTarget(null); setReturnMessage(""); }}>Cancel</button>
                <button type="submit" disabled={returnSubmitting}>{returnSubmitting ? "Sending..." : "Send request"}</button>
              </div>
            </form>
          </div>
        )}

        {cancelTarget && (
          <div className="return-dialog-backdrop">
            <form className="return-dialog" onSubmit={handleCancelOrder}>
              <h2>Cancel Order</h2>
              <p>Are you sure you want to cancel order <strong>{cancelTarget}</strong>?</p>
              <label htmlFor="cancel-reason">Reason (optional)</label>
              <textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                maxLength="300"
                placeholder="Changed my mind / ordered by mistake"
              />
              <div>
                <button type="button" onClick={() => setCancelTarget(null)}>Keep Order</button>
                <button type="submit" disabled={cancelling}>{cancelling ? "Cancelling..." : "Confirm Cancel"}</button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

export default MyOrders;
