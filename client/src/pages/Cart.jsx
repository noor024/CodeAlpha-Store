import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  ShieldCheck,
  Truck,
  Heart,
  Tag,
} from "lucide-react";

import API from "../api/axios";
import "./Cart.css";
import Navbar from "../components/Navbar";
import { getCart, getCartItemKey, saveCart } from "../utils/cartStorage";
import { getAuthToken } from "../utils/authStorage";
import { getSavedCoupon, saveAppliedCoupon } from "../utils/storeFeatures";

const CURRENT_YEAR = new Date().getFullYear();

function Cart() {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState(getCart);
  const [notice, setNotice] = useState("");
  const [couponInput, setCouponInput] = useState(() => getSavedCoupon()?.code || "");
  const [appliedCoupon, setAppliedCoupon] = useState(getSavedCoupon);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [couponMessage, setCouponMessage] = useState("");

  useEffect(() => {
    API.get("/orders/coupons/available")
      .then(({ data }) => setAvailableCoupons(data.coupons || []))
      .catch(() => {});

    // Sync live prices & stock from catalog
    API.get("/products")
      .then(({ data }) => {
        const liveMap = new Map((data.products || []).map((p) => [p._id, p]));
        setCartItems((current) => {
          let changed = false;
          const synced = current
            .filter((item) => {
              const live = liveMap.get(item._id);
              if (!live) {
                changed = true;
                return false;
              }
              return true;
            })
            .map((item) => {
              const live = liveMap.get(item._id);
              const clampedQty = live.stock > 0 ? Math.min(item.quantity, live.stock) : item.quantity;
              if (live.price !== item.price || live.stock !== item.stock || clampedQty !== item.quantity) {
                changed = true;
              }
              return {
                ...item,
                name: live.name,
                price: live.price,
                originalPrice: live.originalPrice || 0,
                stock: live.stock,
                image: live.image,
                quantity: clampedQty,
              };
            });
          if (changed) saveCart(synced);
          return synced;
        });
      })
      .catch(() => {});
  }, []);

  const updateCart = (updatedCart) => {
    setCartItems(updatedCart);
    saveCart(updatedCart);
  };

  const increaseQuantity = (key) => {
    const updatedCart = cartItems.map((item) => {
      if (getCartItemKey(item) === key) {
        if (item.quantity >= item.stock) {
          setNotice("Maximum available stock reached!");
          return item;
        }
        return { ...item, quantity: item.quantity + 1 };
      }
      return item;
    });
    updateCart(updatedCart);
  };

  const decreaseQuantity = (key) => {
    const updatedCart = cartItems.map((item) => {
      if (getCartItemKey(item) === key) {
        return { ...item, quantity: Math.max(1, item.quantity - 1) };
      }
      return item;
    });
    updateCart(updatedCart);
  };

  const removeItem = (key) => {
    const updatedCart = cartItems.filter((item) => getCartItemKey(item) !== key);
    updateCart(updatedCart);
  };

  const moveToWishlist = async (item) => {
    if (!getAuthToken()) {
      setNotice("Please log in to save items to your wishlist.");
      return;
    }
    try {
      await API.put(`/wishlist/${item._id}`);
      removeItem(getCartItemKey(item));
      setNotice(`${item.name} moved to your wishlist.`);
    } catch {
      setNotice("Could not move item to wishlist.");
    }
  };

  const clearCart = () => {
    if (!window.confirm("Remove all items from your cart?")) return;
    updateCart([]);
    setAppliedCoupon(null);
    saveAppliedCoupon(null);
  };

  const totalQuantity = cartItems.reduce((total, item) => total + Number(item.quantity || 0), 0);
  const subtotal = cartItems.reduce((total, item) => total + Number(item.price) * Number(item.quantity), 0);

  const applyCoupon = async (codeOverride) => {
    const targetCode = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!targetCode) return;
    try {
      const { data } = await API.post("/orders/coupon/validate", { code: targetCode, subtotal });
      setAppliedCoupon(data);
      saveAppliedCoupon(data);
      setCouponInput(data.code);
      setCouponMessage(`${data.code} applied — you save ₹${Number(data.discount).toLocaleString("en-IN")}.`);
    } catch (err) {
      setAppliedCoupon(null);
      saveAppliedCoupon(null);
      setCouponMessage(err.response?.data?.message || "Could not apply coupon.");
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    saveAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage("");
  };

  const discount = Number(appliedCoupon?.discount || 0);
  const finalTotal = Math.max(0, subtotal - discount);
  const hasOutOfStock = cartItems.some((item) => Number(item.stock) < 1);

  const formatPrice = (price) => Number(price).toLocaleString("en-IN");

  return (
    <div className="cart-page">
      <Navbar />

      <main className="cart-container">
        <div className="cart-heading">
          <div>
            <span className="cart-label">YOUR SHOPPING BAG</span>
            <h1>Shopping Cart</h1>
            <p>You have {totalQuantity} item(s) in your cart.</p>
          </div>

          <div className="cart-heading-icon">
            <ShoppingBag size={28} />
          </div>
        </div>

        {notice && (
          <div className="cart-banner-notice" role="status">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}>×</button>
          </div>
        )}

        {cartItems.length === 0 ? (
          <div className="empty-cart">
            <div className="empty-cart-icon">
              <ShoppingBag size={45} />
            </div>

            <h2>Your Cart is Empty</h2>
            <p>Looks like you haven't added anything to your cart yet.</p>

            <Link to="/" className="shop-btn">Start Shopping</Link>
          </div>
        ) : (
          <div className="cart-layout">
            <section className="cart-items-section">
              <div className="cart-section-title">
                <h2>Cart Items</h2>
                <div className="cart-title-right">
                  <span>{totalQuantity} Items</span>
                  <button type="button" className="cart-clear-all" onClick={clearCart}>
                    Clear cart
                  </button>
                </div>
              </div>

              {cartItems.map((item) => {
                const key = getCartItemKey(item);
                const outOfStock = Number(item.stock) < 1;
                return (
                  <article className="cart-item" key={key}>
                    <div className="cart-item-image">
                      <img
                        src={item.image || "/product-placeholder.svg"}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/product-placeholder.svg";
                        }}
                      />
                    </div>

                    <div className="cart-item-details">
                      <span className="cart-item-category">{item.category}</span>
                      <h3>
                        <Link to={`/product/${item._id}`}>{item.name}</Link>
                      </h3>
                      {item.selectedVariant && (
                        <span className="cart-variant-pill">{item.selectedVariant}</span>
                      )}

                      <p className="cart-item-description">{item.description}</p>

                      <div className="cart-item-price">
                        ₹{formatPrice(item.price)}
                        {Number(item.originalPrice) > Number(item.price) && (
                          <span className="cart-item-mrp">₹{formatPrice(item.originalPrice)}</span>
                        )}
                      </div>

                      {outOfStock && (
                        <p className="cart-item-stock-warn">Out of stock — remove or move to wishlist</p>
                      )}

                      <div className="cart-item-actions">
                        <div className="cart-quantity">
                          <button
                            onClick={() => decreaseQuantity(key)}
                            disabled={item.quantity <= 1}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={15} />
                          </button>

                          <span>{item.quantity}</span>

                          <button
                            onClick={() => increaseQuantity(key)}
                            disabled={item.quantity >= item.stock}
                            aria-label="Increase quantity"
                          >
                            <Plus size={15} />
                          </button>
                        </div>

                        <button className="cart-save-later" onClick={() => moveToWishlist(item)}>
                          <Heart size={15} />
                          Save for later
                        </button>

                        <button className="cart-remove" onClick={() => removeItem(key)}>
                          <Trash2 size={16} />
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className="cart-item-subtotal">
                      <span>Subtotal</span>
                      <strong>₹{formatPrice(item.price * item.quantity)}</strong>
                    </div>
                  </article>
                );
              })}

              <Link to="/" className="back-to-shopping">
                <ArrowLeft size={17} />
                Continue Shopping
              </Link>
            </section>

            <aside className="cart-summary">
              <h2>Order Summary</h2>

              <div className="cart-coupon-box">
                <label htmlFor="cart-coupon-input"><Tag size={14} /> Have a promo code?</label>
                <div>
                  <input
                    id="cart-coupon-input"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code"
                  />
                  {appliedCoupon ? (
                    <button type="button" className="remove-coupon" onClick={removeCoupon}>Remove</button>
                  ) : (
                    <button type="button" onClick={() => applyCoupon()}>Apply</button>
                  )}
                </div>
                {couponMessage && <small role="status">{couponMessage}</small>}
                {availableCoupons.length > 0 && (
                  <div className="cart-coupon-pills">
                    {availableCoupons.slice(0, 3).map((c) => (
                      <button
                        type="button"
                        key={c._id}
                        onClick={() => applyCoupon(c.code)}
                        title={`Min order ₹${c.minimumSubtotal}`}
                      >
                        {c.code} · {c.type === "percent" ? `${c.value}% OFF` : `₹${c.value} OFF`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="summary-detail">
                <span>Items ({totalQuantity})</span>
                <strong>₹{formatPrice(subtotal)}</strong>
              </div>

              <div className="summary-detail">
                <span>Standard Shipping</span>
                <strong className="free-shipping">Free</strong>
              </div>

              <div className="summary-detail">
                <span>Discount {appliedCoupon?.code ? `(${appliedCoupon.code})` : ""}</span>
                <strong className={discount > 0 ? "free-shipping" : ""}>−₹{formatPrice(discount)}</strong>
              </div>

              <div className="summary-divider"></div>

              <div className="summary-total">
                <span>Total Amount</span>
                <strong>₹{formatPrice(finalTotal)}</strong>
              </div>

              <button
                className="checkout-btn"
                disabled={hasOutOfStock}
                onClick={() => navigate("/checkout")}
              >
                Proceed to Checkout
                <ShoppingBag size={18} />
              </button>

              <div className="cart-trust">
                <div>
                  <ShieldCheck size={20} />
                  <span>Secure Checkout (UPI, Cards, COD)</span>
                </div>
                <div>
                  <Truck size={20} />
                  <span>Standard Free &amp; Express Delivery</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      <footer className="cart-footer">
        © {CURRENT_YEAR} CodeAlpha Store. All rights reserved.
      </footer>
    </div>
  );
}

export default Cart;
