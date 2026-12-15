import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api/axios";
import { getCart, saveCart } from "../utils/cartStorage";
import { getAuthUser } from "../utils/authStorage";
import { getSavedCoupon, saveAppliedCoupon } from "../utils/storeFeatures";
import "./Checkout.css";

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(price) || 0);

function Checkout() {
  const [cartItems, setCartItems] = useState(getCart);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [orders, setOrders] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("Cash on Delivery");
  const [shippingMethod, setShippingMethod] = useState("Standard");
  const [orderNote, setOrderNote] = useState("");
  const [paymentConfig, setPaymentConfig] = useState({ enabled: false });
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [couponInput, setCouponInput] = useState(() => getSavedCoupon()?.code || "");
  const [coupon, setCoupon] = useState(getSavedCoupon);
  const [couponMessage, setCouponMessage] = useState(() =>
    getSavedCoupon()?.code
      ? `${getSavedCoupon().code} applied — you save ${formatPrice(getSavedCoupon().discount)}.`
      : ""
  );

  const [formData, setFormData] = useState(() => {
    const user = getAuthUser();
    return {
      fullName: user?.name || "",
      phone: user?.phone || "",
      email: user?.email || "",
      address: "",
      city: "",
      state: "",
      pincode: "",
    };
  });

  useEffect(() => {
    API.get("/payments/config").then(({ data }) => setPaymentConfig(data)).catch(() => {});
    API.get("/orders/coupons/available").then(({ data }) => setAvailableCoupons(data.coupons || [])).catch(() => {});
    API.get("/auth/me")
      .then(({ data }) => {
        const list = data.user?.addresses || [];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setSelectedAddressId(def._id);
          setFormData({
            fullName: def.fullName || data.user?.name || "",
            phone: def.phone || data.user?.phone || "",
            email: def.email || data.user?.email || "",
            address: def.address || "",
            city: def.city || "",
            state: def.state || "",
            pincode: def.pincode || "",
          });
        }
      })
      .catch(() => {});
  }, []);

  const selectSavedAddress = (addr) => {
    setSelectedAddressId(addr._id);
    setFormData({
      fullName: addr.fullName || "",
      phone: addr.phone || "",
      email: addr.email || formData.email || "",
      address: addr.address || "",
      city: addr.city || "",
      state: addr.state || "",
      pincode: addr.pincode || "",
    });
  };

  const subtotal = cartItems.reduce(
    (total, item) => total + Number(item.price) * Number(item.quantity),
    0
  );
  const shippingFee = shippingMethod === "Express" ? 99 : 0;
  const total = Math.max(0, subtotal - Number(coupon?.discount || 0) + shippingFee);

  const applyCoupon = async (codeOverride) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code) return;
    try {
      const { data } = await API.post("/orders/coupon/validate", { code, subtotal });
      setCoupon(data);
      saveAppliedCoupon(data);
      setCouponInput(data.code);
      setCouponMessage(`${data.code} applied — you save ${formatPrice(data.discount)}.`);
    } catch (err) {
      setCoupon(null);
      saveAppliedCoupon(null);
      setCouponMessage(err.response?.data?.message || "Could not apply coupon.");
    }
  };

  const removeCoupon = () => {
    setCoupon(null);
    saveAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage("");
  };

  const handleChange = (e) => {
    setSelectedAddressId("");
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const finishOrder = (placedOrders) => {
    setOrders(placedOrders);
    saveCart([]);
    saveAppliedCoupon(null);
    setCartItems([]);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError("");

    if (cartItems.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    if (!/^[6-9][0-9]{9}$/.test(formData.phone)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!/^[0-9]{6}$/.test(formData.pincode)) {
      setError("Please enter a valid 6-digit pincode.");
      return;
    }

    try {
      setSubmitting(true);

      if (saveNewAddress && !selectedAddressId) {
        API.post("/auth/addresses", { ...formData, label: "Saved", isDefault: savedAddresses.length === 0 }).catch(() => {});
      }

      const payload = {
        customer: formData,
        couponCode: coupon?.code || "",
        shippingMethod,
        orderNote,
        items: cartItems.map((item) => ({
          productId: item._id,
          quantity: Number(item.quantity),
          variant: item.selectedVariant || "",
        })),
      };

      if (paymentMethod === "Cash on Delivery") {
        const { data } = await API.post("/orders", { ...payload, paymentMethod });
        finishOrder(data.orders || (data.order ? [data.order] : []));
      } else {
        const loaded = await new Promise((resolve) => {
          if (window.Razorpay) return resolve(true);
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });
        if (!loaded) throw new Error("Secure payment checkout could not be loaded. Please try again.");
        const { data: checkout } = await API.post("/payments/create-order", payload);
        const gateway = new window.Razorpay({
          key: checkout.keyId,
          amount: checkout.amount,
          currency: checkout.currency,
          name: "CodeAlpha Store",
          description: "Secure marketplace checkout",
          order_id: checkout.razorpayOrderId,
          prefill: { name: formData.fullName, email: formData.email, contact: formData.phone },
          theme: { color: "#2874f0" },
          ...(paymentMethod === "Razorpay UPI" ? { method: "upi" } : {}),
          handler: async (result) => {
            try {
              const { data } = await API.post("/payments/verify", { ...result, attemptId: checkout.attemptId });
              finishOrder(data.orders || []);
            } catch (verifyError) {
              setError(verifyError.response?.data?.message || "Payment verification failed. Please contact support before retrying.");
            } finally {
              setSubmitting(false);
            }
          },
          modal: { ondismiss: () => setSubmitting(false) },
        });
        gateway.open();
        setSubmitting(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to place order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (orders.length > 0) {
    const orderTotal = orders.reduce((sum, item) => sum + Number(item.total || 0), 0);

    return (
      <div className="checkout-success">
        <div className="success-icon">✓</div>
        <h1>Order Placed Successfully!</h1>
        <p>Thank you for shopping with CodeAlpha Store.</p>

        {orders.map((order) => (
          <div className="order-id" key={order.orderId}>
            Order ID: <strong>{order.orderId}</strong>
            {order.estimatedDelivery && (
              <small style={{ display: "block", marginTop: 4 }}>
                Estimated delivery: {new Date(order.estimatedDelivery).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ({order.shippingMethod || "Standard"})
              </small>
            )}
          </div>
        ))}

        <h3>Total Amount: {formatPrice(orderTotal)}</h3>
        <p>Payment Method: {orders[0]?.paymentMethod || paymentMethod}</p>

        <div className="checkout-success-actions">
          <Link to="/my-orders" className="checkout-button">
            Track My Orders
          </Link>
          <Link to="/" className="checkout-button secondary">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <header className="checkout-header">
        <Link to="/" className="checkout-logo">CodeAlpha Store</Link>
        <Link to="/cart" className="back-cart">← Back to Cart</Link>
      </header>

      <div className="checkout-container">
        <div className="checkout-form-section">
          <h1>Checkout</h1>
          <p>Complete your details to place your order.</p>

          {error && <div className="checkout-error">{error}</div>}

          {savedAddresses.length > 0 && (
            <div className="saved-addresses-picker">
              <h3>Saved Delivery Addresses</h3>
              <div className="saved-addresses-grid">
                {savedAddresses.map((addr) => (
                  <button
                    type="button"
                    key={addr._id}
                    className={`saved-addr-chip ${selectedAddressId === addr._id ? "selected" : ""}`}
                    onClick={() => selectSavedAddress(addr)}
                  >
                    <strong>{addr.label || "Home"} {addr.isDefault ? "· Default" : ""}</strong>
                    <span>{addr.fullName}, {addr.city} - {addr.pincode}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handlePlaceOrder}>
            <h3>Customer Information</h3>

            <div className="checkout-input-group">
              <label>Full Name *</label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
              />
            </div>

            <div className="checkout-input-row">
              <div className="checkout-input-group">
                <label>Phone Number *</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="10-digit mobile number"
                  required
                />
              </div>

              <div className="checkout-input-group">
                <label>Email Address {paymentMethod === "Razorpay UPI" ? "*" : ""}</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Enter email"
                  required={paymentMethod === "Razorpay UPI"}
                />
              </div>
            </div>

            <div className="checkout-input-group">
              <label>Full Address *</label>
              <textarea
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="House number, street, area"
                required
              />
            </div>

            <div className="checkout-input-row">
              <div className="checkout-input-group">
                <label>City *</label>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="City"
                  required
                />
              </div>

              <div className="checkout-input-group">
                <label>State *</label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleChange}
                  placeholder="State"
                  required
                />
              </div>
            </div>

            <div className="checkout-input-group">
              <label>Pincode *</label>
              <input
                type="text"
                name="pincode"
                value={formData.pincode}
                onChange={handleChange}
                placeholder="6-digit pincode"
                required
              />
            </div>

            {!selectedAddressId && (
              <label className="checkout-save-addr">
                <input
                  type="checkbox"
                  checked={saveNewAddress}
                  onChange={(e) => setSaveNewAddress(e.target.checked)}
                />
                Save this address to my address book for future orders
              </label>
            )}

            <h3>Delivery Speed</h3>
            <div className="delivery-speed-grid">
              <label className={`payment-option ${shippingMethod === "Standard" ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="shippingMethod"
                  value="Standard"
                  checked={shippingMethod === "Standard"}
                  onChange={() => setShippingMethod("Standard")}
                />
                <div>
                  <strong>Standard Delivery · FREE</strong>
                  <p>Delivered in 4–6 business days.</p>
                </div>
              </label>
              <label className={`payment-option ${shippingMethod === "Express" ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="shippingMethod"
                  value="Express"
                  checked={shippingMethod === "Express"}
                  onChange={() => setShippingMethod("Express")}
                />
                <div>
                  <strong>Express Priority · ₹99</strong>
                  <p>Fast 1–2 day priority dispatch.</p>
                </div>
              </label>
            </div>

            <div className="checkout-input-group">
              <label>Order Note / Gift Instructions (Optional)</label>
              <input
                type="text"
                maxLength={300}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Delivery instructions or gift note"
              />
            </div>

            <h3>Payment Method</h3>
            <label className={`payment-option ${paymentMethod === "Cash on Delivery" ? "selected" : ""}`}>
              <input
                type="radio"
                name="paymentMethod"
                value="Cash on Delivery"
                checked={paymentMethod === "Cash on Delivery"}
                onChange={() => setPaymentMethod("Cash on Delivery")}
              />
              <span>💵</span>
              <div>
                <strong>Cash on Delivery</strong>
                <p>Pay when your order arrives.</p>
              </div>
            </label>
            <label className={`payment-option ${paymentMethod === "Razorpay UPI" ? "selected" : ""} ${!paymentConfig.enabled ? "unavailable" : ""}`}>
              <input
                type="radio"
                name="paymentMethod"
                value="Razorpay UPI"
                checked={paymentMethod === "Razorpay UPI"}
                onChange={() => setPaymentMethod("Razorpay UPI")}
                disabled={!paymentConfig.enabled}
              />
              <span>▣</span>
              <div>
                <strong>UPI / Scan QR</strong>
                <p>Scan QR on desktop or open a supported UPI app on mobile.</p>
                {!paymentConfig.enabled && (
                  <small>Add real matching Razorpay test keys to the project root .env, then restart the API.</small>
                )}
              </div>
            </label>
            <label className={`payment-option ${paymentMethod === "Razorpay Other" ? "selected" : ""} ${!paymentConfig.enabled ? "unavailable" : ""}`}>
              <input
                type="radio"
                name="paymentMethod"
                value="Razorpay Other"
                checked={paymentMethod === "Razorpay Other"}
                onChange={() => setPaymentMethod("Razorpay Other")}
                disabled={!paymentConfig.enabled}
              />
              <span>▤</span>
              <div>
                <strong>Cards, netbanking &amp; wallets</strong>
                <p>Choose an available payment method in Razorpay secure checkout.</p>
              </div>
            </label>

            <button type="submit" className="checkout-button" disabled={submitting || cartItems.length === 0}>
              {submitting
                ? "Opening secure checkout..."
                : paymentMethod !== "Cash on Delivery"
                  ? "Continue to payment"
                  : `Place Order (${formatPrice(total)})`}
            </button>
          </form>
        </div>

        <div className="checkout-summary">
          <h2>Order Summary</h2>

          {cartItems.map((item) => (
            <div className="summary-item" key={`${item._id}-${item.selectedVariant || ""}`}>
              <span>
                {item.name}
                {item.selectedVariant ? ` (${item.selectedVariant})` : ""} × {item.quantity}
              </span>
              <strong>{formatPrice(Number(item.price) * Number(item.quantity))}</strong>
            </div>
          ))}

          <hr />

          <div className="checkout-coupon">
            <label htmlFor="checkout-coupon-code">Discount code</label>
            {availableCoupons.length > 0 && (
              <div className="checkout-coupon-chips">
                {availableCoupons.slice(0, 4).map((c) => (
                  <button type="button" key={c._id} onClick={() => applyCoupon(c.code)}>
                    {c.code}
                  </button>
                ))}
              </div>
            )}
            <div>
              <input
                id="checkout-coupon-code"
                value={couponInput}
                onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                placeholder="Enter a code"
              />
              {coupon ? (
                <button type="button" onClick={removeCoupon}>Remove</button>
              ) : (
                <button type="button" onClick={() => applyCoupon()}>Apply</button>
              )}
            </div>
            {couponMessage && <small role="status">{couponMessage}</small>}
          </div>

          <div className="summary-item">
            <span>Subtotal</span>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          <div className="summary-item">
            <span>Shipping ({shippingMethod})</span>
            <strong>{shippingFee > 0 ? formatPrice(shippingFee) : "FREE"}</strong>
          </div>

          {coupon?.discount > 0 && (
            <div className="summary-item coupon-saving">
              <span>Coupon ({coupon.code})</span>
              <strong>−{formatPrice(coupon.discount)}</strong>
            </div>
          )}

          <hr />

          <div className="summary-total">
            <span>Total</span>
            <strong>{formatPrice(total)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Checkout;
