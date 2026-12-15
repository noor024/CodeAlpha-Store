import { useEffect, useState } from "react";
import {
  BadgePercent,
  ClipboardList,
  Mail,
  MessageCircleQuestion,
  MessageSquareWarning,
  PackageCheck,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import "./AdminTools.css";

const emptyCoupon = {
  code: "",
  type: "percent",
  value: "10",
  maximumDiscount: "",
  minimumSubtotal: "",
  expiresAt: "",
  active: true,
};
const emptyPolicy = { category: "", returnWindowDays: "14", conditions: "", active: true };
const nextPickup = {
  "Awaiting pickup": "Scheduled",
  Scheduled: "Picked up",
  "Picked up": "Received",
  Received: "Inspected",
};

function ReturnProcessing({ orders, updatePickup, resolveReturn, pickupForms, setPickupForms }) {
  if (!orders.length) return null;
  return (
    <section className="manual-refund-section">
      <h2>
        Return pickup &amp; refund timeline <span>{orders.length} approved returns</span>
      </h2>
      <div className="admin-tool-list">
        {orders.map((order) => {
          const form = pickupForms[order.orderId] || {};
          const nextStatus = nextPickup[order.returnRequest.pickupStatus];
          const gatewayRefund =
            order.paymentMethod !== "Cash on Delivery" && order.paymentStatus === "Paid" && Boolean(order.paymentId);
          return (
            <article className="admin-tool-card return-processing-card" key={order._id}>
              <div>
                <strong>{order.orderId} · {order.customer?.fullName}</strong>
                <p>
                  Refund amount: ₹{Number(order.total || 0).toLocaleString("en-IN")} ·{" "}
                  {gatewayRefund ? "Razorpay" : "Manual refund"}
                </p>
                <small>Current pickup status: {order.returnRequest.pickupStatus}</small>
                {order.returnRequest.trackingNumber && (
                  <small>{order.returnRequest.carrier} · {order.returnRequest.trackingNumber}</small>
                )}
              </div>
              {nextStatus && (
                <div className="pickup-update-fields">
                  <input
                    aria-label="Return carrier"
                    value={form.carrier ?? order.returnRequest.carrier ?? ""}
                    onChange={(event) =>
                      setPickupForms((current) => ({
                        ...current,
                        [order.orderId]: { ...form, carrier: event.target.value },
                      }))
                    }
                    placeholder="Carrier"
                  />
                  <input
                    aria-label="Pickup tracking number"
                    value={form.trackingNumber ?? order.returnRequest.trackingNumber ?? ""}
                    onChange={(event) =>
                      setPickupForms((current) => ({
                        ...current,
                        [order.orderId]: { ...form, trackingNumber: event.target.value },
                      }))
                    }
                    placeholder="Tracking number"
                  />
                  {nextStatus === "Scheduled" && (
                    <input
                      aria-label="Scheduled pickup date"
                      type="date"
                      value={form.pickupScheduledAt || ""}
                      onChange={(event) =>
                        setPickupForms((current) => ({
                          ...current,
                          [order.orderId]: { ...form, pickupScheduledAt: event.target.value },
                        }))
                      }
                    />
                  )}
                  <button type="button" onClick={() => updatePickup(order.orderId, nextStatus)}>
                    Mark {nextStatus}
                  </button>
                </div>
              )}
              {order.returnRequest.pickupStatus === "Inspected" && (
                <button
                  type="button"
                  className="refund-issue-button"
                  onClick={() => resolveReturn(order.orderId, "refunded", { manual: !gatewayRefund })}
                >
                  {gatewayRefund ? "Issue Razorpay refund" : "Confirm manual refund sent"}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function AdminTools() {
  const [tab, setTab] = useState("returns");
  const [orders, setOrders] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [auditEntries, setAuditEntries] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [users, setUsers] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [coupon, setCoupon] = useState(emptyCoupon);
  const [policyForm, setPolicyForm] = useState(emptyPolicy);
  const [pickupForms, setPickupForms] = useState({});
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const loadTools = async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      API.get("/orders/admin/all"),
      API.get("/reviews/admin/all"),
      API.get("/admin/coupons"),
      API.get("/return-policies/admin/all"),
      API.get("/admin/audit"),
      API.get("/questions/admin/all"),
      API.get("/auth/users"),
      API.get("/newsletter/admin/subscribers"),
    ]);
    if (results[0].status === "fulfilled") setOrders(results[0].value.data.orders || []);
    if (results[1].status === "fulfilled") setReviews(results[1].value.data.reviews || []);
    if (results[2].status === "fulfilled") setCoupons(results[2].value.data.coupons || []);
    if (results[3].status === "fulfilled") setPolicies(results[3].value.data.policies || []);
    if (results[4].status === "fulfilled") setAuditEntries(results[4].value.data.entries || []);
    if (results[5].status === "fulfilled") setQuestions(results[5].value.data.questions || []);
    if (results[6].status === "fulfilled") setUsers(results[6].value.data.users || []);
    if (results[7].status === "fulfilled") setSubscribers(results[7].value.data.subscribers || []);
    if (results.some((result) => result.status === "rejected")) {
      setMessage("Some admin tools could not load. Refresh after checking the API connection.");
    }
    setLoading(false);
  };

  useEffect(() => {
    Promise.resolve().then(loadTools);
  }, []);

  const resolveReturn = async (orderId, decision, extra = {}) => {
    try {
      const { data } = await API.put(`/orders/admin/${orderId}/return`, { decision, note, ...extra });
      setOrders((current) => current.map((order) => (order.orderId === orderId ? data.order : order)));
      setMessage(data.message);
      setNote("");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not update the return request.");
    }
  };

  const updatePickup = async (orderId, pickupStatus) => {
    try {
      const form = pickupForms[orderId] || {};
      const { data } = await API.put(`/orders/admin/${orderId}/return/pickup`, {
        pickupStatus,
        carrier: form.carrier || "",
        trackingNumber: form.trackingNumber || "",
        pickupScheduledAt: form.pickupScheduledAt || null,
      });
      setOrders((current) => current.map((order) => (order.orderId === orderId ? data.order : order)));
      setPickupForms((current) => ({ ...current, [orderId]: {} }));
      setMessage(data.message);
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not update pickup tracking.");
    }
  };

  const savePolicy = async (event) => {
    event.preventDefault();
    try {
      await API.post("/return-policies", { ...policyForm, returnWindowDays: Number(policyForm.returnWindowDays) });
      setPolicyForm(emptyPolicy);
      setMessage("Return policy saved.");
      await loadTools();
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not save return policy.");
    }
  };

  const deletePolicy = async (policy) => {
    try {
      await API.delete(`/return-policies/${policy._id}`);
      setPolicies((current) => current.filter((item) => item._id !== policy._id));
      setMessage(`${policy.category} policy deleted.`);
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not delete return policy.");
    }
  };

  const moderateReview = async (reviewId) => {
    if (!window.confirm("Remove this review from the storefront?")) return;
    try {
      await API.delete(`/reviews/admin/${reviewId}`);
      setReviews((current) => current.filter((review) => review._id !== reviewId));
      setMessage("Review removed.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not remove review.");
    }
  };

  const saveCoupon = async (event) => {
    event.preventDefault();
    try {
      await API.post("/admin/coupons", {
        ...coupon,
        value: Number(coupon.value),
        maximumDiscount: Number(coupon.maximumDiscount) || 0,
        minimumSubtotal: Number(coupon.minimumSubtotal) || 0,
        expiresAt: coupon.expiresAt || null,
      });
      setCoupon(emptyCoupon);
      setMessage("Coupon saved.");
      await loadTools();
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not save coupon.");
    }
  };

  const removeCoupon = async (id) => {
    try {
      await API.delete(`/admin/coupons/${id}`);
      setCoupons((current) => current.filter((item) => item._id !== id));
      setMessage("Coupon deleted.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not delete coupon.");
    }
  };

  const answerQuestion = async (questionId) => {
    const answer = (answerDrafts[questionId] || "").trim();
    if (!answer) return;
    try {
      const { data } = await API.put(`/questions/${questionId}/answer`, { answer });
      setQuestions((curr) => curr.map((q) => (q._id === questionId ? data.question : q)));
      setAnswerDrafts((curr) => ({ ...curr, [questionId]: "" }));
      setMessage("Question answered.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not save answer.");
    }
  };

  const deleteQuestion = async (questionId) => {
    if (!window.confirm("Remove this question?")) return;
    try {
      await API.delete(`/questions/admin/${questionId}`);
      setQuestions((curr) => curr.filter((q) => q._id !== questionId));
      setMessage("Question removed.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not delete question.");
    }
  };

  const toggleUser = async (userId) => {
    try {
      const { data } = await API.put(`/auth/users/${userId}/status`);
      setUsers((curr) => curr.map((u) => (u._id === userId ? { ...u, isActive: data.user.isActive } : u)));
      setMessage(data.message);
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not update user status.");
    }
  };

  const pendingReturns = orders.filter((order) => order.returnRequest?.status === "Requested");
  const approvedReturns = orders.filter((order) => order.returnRequest?.status === "Approved");

  return (
    <div className="admin-tools-page">
      <Navbar />
      <main className="admin-tools">
        <header>
          <div>
            <span>STORE OPERATIONS</span>
            <h1>Admin tools</h1>
            <p>Manage returns, reviews, Q&amp;A, coupons, users, subscribers, and audit logs.</p>
          </div>
          <button type="button" onClick={loadTools}>Refresh</button>
        </header>

        <nav aria-label="Admin tools">
          {[
            ["returns", PackageCheck, "Returns"],
            ["reviews", MessageSquareWarning, "Reviews"],
            ["questions", MessageCircleQuestion, "Q&A"],
            ["coupons", BadgePercent, "Coupons"],
            ["policies", Settings2, "Return policy"],
            ["users", Users, "Users & Sellers"],
            ["subscribers", Mail, "Subscribers"],
            ["audit", ClipboardList, "Audit log"],
          ].map(([key, Icon, label]) => (
            <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>

        {message && (
          <p className="admin-tools-message" role="status">
            {message}
            <button type="button" onClick={() => setMessage("")} aria-label="Dismiss">×</button>
          </p>
        )}

        {loading ? (
          <p className="admin-tools-empty">Loading tools…</p>
        ) : tab === "returns" ? (
          <>
            <section>
              <h2>Return requests <span>{pendingReturns.length} pending</span></h2>
              {pendingReturns.length ? (
                pendingReturns.map((order) => (
                  <article className="admin-tool-card" key={order._id}>
                    <div>
                      <strong>{order.orderId} · {order.customer?.fullName}</strong>
                      <p>{order.returnRequest.reason}</p>
                      <small>
                        {order.customer?.email} · {order.paymentMethod} · {order.paymentStatus} ·{" "}
                        {new Date(order.returnRequest.requestedAt).toLocaleDateString("en-IN")}
                      </small>
                      {order.paymentStatus === "Paid" && !order.paymentId && (
                        <em>Gateway payment ID missing: use manual refund handling.</em>
                      )}
                      {order.paymentStatus !== "Paid" && (
                        <em>Cash on Delivery order: refund must be handled manually.</em>
                      )}
                    </div>
                    <label>
                      Admin note
                      <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note to customer" />
                    </label>
                    <div className="admin-tool-actions">
                      <button type="button" className="reject" onClick={() => resolveReturn(order.orderId, "reject")}>
                        Reject
                      </button>
                      <button type="button" onClick={() => resolveReturn(order.orderId, "approve")}>
                        Approve return
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <p className="admin-tools-empty">No return requests need review.</p>
              )}
            </section>
            <ReturnProcessing
              orders={approvedReturns}
              updatePickup={updatePickup}
              resolveReturn={resolveReturn}
              pickupForms={pickupForms}
              setPickupForms={setPickupForms}
            />
          </>
        ) : tab === "reviews" ? (
          <section>
            <h2>Product reviews <span>{reviews.length} total</span></h2>
            {reviews.length ? (
              <div className="admin-tool-list">
                {reviews.map((review) => (
                  <article className="admin-tool-card" key={review._id}>
                    <div>
                      <strong>{review.product?.name || "Deleted product"}</strong>
                      <p>{review.title || "Customer review"} · {"★".repeat(review.rating)}</p>
                      <p>{review.comment}</p>
                      <small>{review.user?.name || "Customer"} · {new Date(review.createdAt).toLocaleDateString("en-IN")}</small>
                    </div>
                    <button type="button" className="admin-delete-review" onClick={() => moderateReview(review._id)}>
                      <Trash2 size={16} /> Remove
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-tools-empty">No reviews have been submitted yet.</p>
            )}
          </section>
        ) : tab === "questions" ? (
          <section>
            <h2>Product Q&amp;A <span>{questions.length} total</span></h2>
            {questions.length ? (
              <div className="admin-tool-list">
                {questions.map((q) => (
                  <article className="admin-tool-card" key={q._id}>
                    <div>
                      <strong>{q.product?.name || "Product"}</strong>
                      <p><strong>Q:</strong> {q.question}</p>
                      {q.answer ? <p><strong>A:</strong> {q.answer}</p> : <em>Unanswered</em>}
                      <small>{q.user?.name || "Shopper"} · {new Date(q.createdAt).toLocaleDateString("en-IN")}</small>
                    </div>
                    <div className="pickup-update-fields">
                      <input
                        placeholder={q.answer ? "Update answer..." : "Write answer..."}
                        value={answerDrafts[q._id] ?? ""}
                        onChange={(e) => setAnswerDrafts((curr) => ({ ...curr, [q._id]: e.target.value }))}
                      />
                      <button type="button" onClick={() => answerQuestion(q._id)}>
                        {q.answer ? "Update" : "Reply"}
                      </button>
                    </div>
                    <button type="button" className="admin-delete-review" onClick={() => deleteQuestion(q._id)}>
                      <Trash2 size={16} /> Delete
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-tools-empty">No customer questions yet.</p>
            )}
          </section>
        ) : tab === "coupons" ? (
          <section>
            <h2>Coupon manager <span>{coupons.length} codes</span></h2>
            <form className="coupon-admin-form" onSubmit={saveCoupon}>
              <label>
                Code
                <input
                  required
                  minLength="3"
                  maxLength="24"
                  value={coupon.code}
                  onChange={(event) => setCoupon({ ...coupon, code: event.target.value.toUpperCase() })}
                  placeholder="SPRING20"
                />
              </label>
              <label>
                Discount type
                <select value={coupon.type} onChange={(event) => setCoupon({ ...coupon, type: event.target.value })}>
                  <option value="percent">Percent</option>
                  <option value="flat">Flat amount</option>
                </select>
              </label>
              <label>
                Value
                <input
                  required
                  type="number"
                  min="1"
                  max={coupon.type === "percent" ? "100" : undefined}
                  value={coupon.value}
                  onChange={(event) => setCoupon({ ...coupon, value: event.target.value })}
                />
              </label>
              <label>
                Max discount (₹)
                <input
                  type="number"
                  min="0"
                  value={coupon.maximumDiscount}
                  onChange={(event) => setCoupon({ ...coupon, maximumDiscount: event.target.value })}
                  placeholder="0 = no cap"
                />
              </label>
              <label>
                Minimum cart (₹)
                <input
                  type="number"
                  min="0"
                  value={coupon.minimumSubtotal}
                  onChange={(event) => setCoupon({ ...coupon, minimumSubtotal: event.target.value })}
                />
              </label>
              <label>
                Expires on
                <input
                  type="date"
                  value={coupon.expiresAt}
                  onChange={(event) => setCoupon({ ...coupon, expiresAt: event.target.value })}
                />
              </label>
              <label className="coupon-active">
                <input
                  type="checkbox"
                  checked={coupon.active}
                  onChange={(event) => setCoupon({ ...coupon, active: event.target.checked })}
                />{" "}
                Active
              </label>
              <button type="submit">Save coupon</button>
            </form>
            <div className="admin-tool-list">
              {coupons.map((item) => (
                <article className="admin-tool-card coupon-row" key={item._id}>
                  <div>
                    <strong>{item.code} {item.active ? "· Active" : "· Paused"}</strong>
                    <p>
                      {item.type === "percent"
                        ? `${item.value}% off${item.maximumDiscount ? ` (max ₹${item.maximumDiscount})` : ""}`
                        : `₹${item.value} off`}{" "}
                      · Min ₹{item.minimumSubtotal}
                    </p>
                    {item.expiresAt && <small>Expires {new Date(item.expiresAt).toLocaleDateString("en-IN")}</small>}
                  </div>
                  <div className="coupon-row-actions">
                    <button
                      type="button"
                      className="coupon-edit"
                      onClick={() =>
                        setCoupon({
                          code: item.code,
                          type: item.type,
                          value: String(item.value),
                          maximumDiscount: String(item.maximumDiscount || ""),
                          minimumSubtotal: String(item.minimumSubtotal || ""),
                          expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 10) : "",
                          active: item.active,
                        })
                      }
                    >
                      Edit
                    </button>
                    <button type="button" className="admin-delete-review" onClick={() => removeCoupon(item._id)}>
                      <Trash2 size={16} /> Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : tab === "policies" ? (
          <section className="policy-manager">
            <h2>Return policies <span>Configured by product category</span></h2>
            <form className="policy-admin-form" onSubmit={savePolicy}>
              <label>
                Category
                <input
                  required
                  maxLength="80"
                  value={policyForm.category}
                  onChange={(event) => setPolicyForm({ ...policyForm, category: event.target.value })}
                  placeholder="Electronics"
                />
              </label>
              <label>
                Return window (days)
                <input
                  required
                  type="number"
                  min="0"
                  max="90"
                  value={policyForm.returnWindowDays}
                  onChange={(event) => setPolicyForm({ ...policyForm, returnWindowDays: event.target.value })}
                />
              </label>
              <label>
                Customer conditions
                <input
                  maxLength="500"
                  value={policyForm.conditions}
                  onChange={(event) => setPolicyForm({ ...policyForm, conditions: event.target.value })}
                  placeholder="Unused, original packaging"
                />
              </label>
              <label className="coupon-active">
                <input
                  type="checkbox"
                  checked={policyForm.active}
                  onChange={(event) => setPolicyForm({ ...policyForm, active: event.target.checked })}
                />{" "}
                Returns enabled
              </label>
              <button type="submit">Save policy</button>
            </form>
            <div className="admin-tool-list">
              {policies.map((policy) => (
                <article className="admin-tool-card coupon-row" key={policy._id}>
                  <div>
                    <strong>{policy.category} · {policy.active ? "Returns enabled" : "Returns disabled"}</strong>
                    <p>{policy.returnWindowDays} day(s) after delivery · {policy.conditions || "No extra conditions"}</p>
                  </div>
                  <div className="coupon-row-actions">
                    <button
                      type="button"
                      className="coupon-edit"
                      onClick={() =>
                        setPolicyForm({
                          category: policy.category,
                          returnWindowDays: String(policy.returnWindowDays),
                          conditions: policy.conditions || "",
                          active: policy.active,
                        })
                      }
                    >
                      Edit
                    </button>
                    <button type="button" className="admin-delete-review" onClick={() => deletePolicy(policy)}>
                      <Trash2 size={16} /> Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : tab === "users" ? (
          <section>
            <h2>Users &amp; Sellers <span>{users.length} accounts</span></h2>
            {users.length ? (
              <div className="admin-tool-list">
                {users.map((u) => (
                  <article className="admin-tool-card coupon-row" key={u._id}>
                    <div>
                      <strong>
                        {u.name} · {u.role.toUpperCase()} · {u.isActive ? "Active" : "Suspended"}
                      </strong>
                      <p>
                        {u.email}
                        {u.phone ? ` · ${u.phone}` : ""}
                      </p>
                      <small>
                        {u.role === "seller"
                          ? `${u.productCount || 0} listed products`
                          : `${u.totalOrders || 0} orders · ₹${Number(u.totalSpent || 0).toLocaleString("en-IN")} spent`}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={u.isActive ? "admin-delete-review" : "coupon-edit"}
                      onClick={() => toggleUser(u._id)}
                    >
                      {u.isActive ? "Suspend" : "Activate"}
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-tools-empty">No users or sellers registered yet.</p>
            )}
          </section>
        ) : tab === "subscribers" ? (
          <section>
            <h2>Deal alert subscribers <span>{subscribers.length} emails</span></h2>
            {subscribers.length ? (
              <div className="admin-tool-list">
                {subscribers.map((s) => (
                  <article className="admin-tool-card audit-card" key={s._id}>
                    <div>
                      <strong>{s.email}</strong>
                      <small>Subscribed on {new Date(s.createdAt).toLocaleString("en-IN")} via {s.source || "footer"}</small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-tools-empty">No newsletter subscribers yet.</p>
            )}
          </section>
        ) : (
          <section>
            <h2>Admin audit log <span>Most recent {auditEntries.length} actions</span></h2>
            {auditEntries.length ? (
              <div className="admin-tool-list">
                {auditEntries.map((entry) => (
                  <article className="admin-tool-card audit-card" key={entry._id}>
                    <div>
                      <strong>{entry.action}</strong>
                      <p>{entry.summary}</p>
                      <small>
                        {entry.actor?.name || "Admin"} · {entry.actor?.email || ""} ·{" "}
                        {new Date(entry.createdAt).toLocaleString("en-IN")}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-tools-empty">No admin actions recorded yet.</p>
            )}
          </section>
        )}

        <aside className="email-config-note">
          Email notices use Resend. Set <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> in the server environment to enable delivery; app notifications continue without them.
        </aside>
      </main>
    </div>
  );
}
