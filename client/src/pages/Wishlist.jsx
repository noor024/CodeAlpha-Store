import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Bell, Heart, ShoppingCart, Trash2 } from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import { getAuthToken } from "../utils/authStorage";
import { addProductToCart } from "../utils/cartStorage";
import "./Wishlist.css";

const money = (value) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(value) || 0
  );

export default function Wishlist() {
  const [products, setProducts] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    API.get("/wishlist")
      .then(({ data }) => {
        setProducts(data.products || []);
        setAlerts(data.priceAlerts || []);
      })
      .catch(() => setError("Could not load your saved items."));
  }, []);

  if (!getAuthToken()) return <Navigate to="/login" replace />;

  const removeSaved = async (id) => {
    try {
      const { data } = await API.put(`/wishlist/${id}`);
      setProducts(data.products || []);
    } catch {
      setError("Could not update your wishlist.");
    }
  };

  const moveToCart = async (product) => {
    const res = addProductToCart(product, 1);
    setNotice(res.message);
    if (res.ok) {
      try {
        const { data } = await API.put(`/wishlist/${product._id}`);
        setProducts(data.products || []);
      } catch {
        // Keep item in cart even if wishlist removal fails.
      }
    }
  };

  const moveAllToCart = () => {
    let added = 0;
    products.forEach((product) => {
      if (Number(product.stock) > 0) {
        const res = addProductToCart(product, 1);
        if (res.ok) added += 1;
      }
    });
    setNotice(added > 0 ? `Added ${added} in-stock item(s) to your cart.` : "No in-stock wishlist items to add.");
  };

  const removeAlert = async (id) => {
    try {
      const { data } = await API.delete(`/wishlist/alerts/${id}`);
      setAlerts(data.priceAlerts || []);
    } catch {
      setError("Could not update price alerts.");
    }
  };

  const reached = alerts.filter((alert) => alert.product && Number(alert.product.price) <= Number(alert.targetPrice));

  return (
    <div className="wishlist-page">
      <Navbar />
      <main className="wishlist-content">
        <header>
          <div>
            <span>YOUR SAVED PICKS</span>
            <h1>Wishlist &amp; price alerts</h1>
            <p>Keep products close, move them to your cart anytime, and get notified on price drops.</p>
          </div>
          <div className="wishlist-header-actions">
            {products.some((p) => Number(p.stock) > 0) && (
              <button type="button" onClick={moveAllToCart}>
                <ShoppingCart size={16} /> Add all available to cart
              </button>
            )}
            <Link to="/">Continue shopping</Link>
          </div>
        </header>

        {reached.length > 0 && (
          <section className="price-alert-notices" aria-live="polite">
            <Bell size={20} />
            <div>
              <strong>{reached.length} price {reached.length === 1 ? "alert" : "alerts"} reached</strong>
              {reached.map((alert) => (
                <p key={alert._id}>
                  <Link to={`/product/${alert.product._id}`}>{alert.product.name}</Link> is now {money(alert.product.price)} (target {money(alert.targetPrice)}).
                </p>
              ))}
            </div>
          </section>
        )}

        {notice && <p className="wishlist-notice" role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}

        <section>
          <h2><Heart size={20} /> Saved products ({products.length})</h2>
          {products.length ? (
            <div className="wishlist-grid">
              {products.map((product) => (
                <article key={product._id}>
                  <Link to={`/product/${product._id}`}>
                    <img src={product.image || "/product-placeholder.svg"} alt={product.name} />
                    <strong>{product.name}</strong>
                  </Link>
                  <div className="wishlist-meta-row">
                    <span>{money(product.price)}</span>
                    <small className={Number(product.stock) > 0 ? "in" : "out"}>
                      {Number(product.stock) > 0 ? "In stock" : "Out of stock"}
                    </small>
                  </div>
                  <div className="wishlist-card-actions">
                    <button
                      type="button"
                      className="wishlist-cart-btn"
                      disabled={Number(product.stock) < 1}
                      onClick={() => moveToCart(product)}
                    >
                      <ShoppingCart size={15} /> Move to cart
                    </button>
                    <button type="button" onClick={() => removeSaved(product._id)} aria-label={`Remove ${product.name}`}>
                      <Trash2 size={15} /> Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="wishlist-empty">Your wishlist is empty. Save products with the heart icon while browsing.</div>
          )}
        </section>

        <section>
          <h2><Bell size={20} /> Price alerts ({alerts.filter((a) => a.product).length})</h2>
          {alerts.filter((a) => a.product).length ? (
            <div className="alert-list">
              {alerts.filter((alert) => alert.product).map((alert) => (
                <article key={alert._id}>
                  <Link to={`/product/${alert.product._id}`}>{alert.product.name}</Link>
                  <span>Alert at {money(alert.targetPrice)} · Current price {money(alert.product.price)}</span>
                  <button type="button" onClick={() => removeAlert(alert.product._id)}>Remove alert</button>
                </article>
              ))}
            </div>
          ) : (
            <p className="wishlist-empty">Open a product and set a target price to create an alert.</p>
          )}
        </section>
      </main>
    </div>
  );
}
