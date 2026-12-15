import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Clock,
  Coins,
  Crown,
  LifeBuoy,
  MapPin,
  Moon,
  PackageCheck,
  Search,
  ShoppingCart,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import API from "../api/axios";
import {
  clearAuthSession,
  getAuthToken,
  getAuthUser,
} from "../utils/authStorage";
import { getCartItemCount } from "../utils/cartStorage";
import {
  addRecentSearch,
  clearRecentSearches,
  getDeliveryPincode,
  getRecentSearches,
  getTheme,
  setDeliveryPincode,
  toggleTheme,
} from "../utils/storeFeatures";
import "./Navbar.css";

const formatPrice = (val) =>
  `₹${Number(val || 0).toLocaleString("en-IN")}`;

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchWrapRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get("q") || "");
  const [recentSearches, setRecentSearches] = useState(getRecentSearches);
  const [catalogCache, setCatalogCache] = useState([]);

  const [user, setUser] = useState(() => (getAuthToken() ? getAuthUser() : null));
  const [cartCount, setCartCount] = useState(getCartItemCount);
  const [notifications, setNotifications] = useState([]);
  const [priceAlertCount, setPriceAlertCount] = useState(0);
  const [orderUpdateCount, setOrderUpdateCount] = useState(0);
  const [theme, setTheme] = useState(getTheme);

  const [pincode, setPincode] = useState(() => {
    const saved = getDeliveryPincode();
    if (saved) return saved;
    const defAddr = getAuthUser()?.addresses?.find((a) => a.isDefault) || getAuthUser()?.addresses?.[0];
    return defAddr?.pincode || "";
  });
  const [pincodeDraft, setPincodeDraft] = useState(pincode);
  const [pincodeError, setPincodeError] = useState("");

  const updateUser = () => {
    const token = getAuthToken();
    const u = token ? getAuthUser() : null;
    setUser(u);
    if (u && !getDeliveryPincode()) {
      const def = u.addresses?.find((a) => a.isDefault) || u.addresses?.[0];
      if (def?.pincode) {
        setDeliveryPincode(def.pincode);
        setPincode(def.pincode);
        setPincodeDraft(def.pincode);
      }
    }
  };

  useEffect(() => {
    const updateCartCount = () => setCartCount(getCartItemCount());
    const syncTheme = () => setTheme(getTheme());
    const syncPin = () => {
      const p = getDeliveryPincode();
      setPincode(p);
      setPincodeDraft(p);
    };

    window.addEventListener("authChanged", updateUser);
    window.addEventListener("authChanged", updateCartCount);
    window.addEventListener("cartChanged", updateCartCount);
    window.addEventListener("storage", updateCartCount);
    window.addEventListener("themeChanged", syncTheme);
    window.addEventListener("pincodeChanged", syncPin);

    return () => {
      window.removeEventListener("authChanged", updateUser);
      window.removeEventListener("authChanged", updateCartCount);
      window.removeEventListener("cartChanged", updateCartCount);
      window.removeEventListener("storage", updateCartCount);
      window.removeEventListener("themeChanged", syncTheme);
      window.removeEventListener("pincodeChanged", syncPin);
    };
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return undefined;

    Promise.allSettled([
      API.get("/wishlist"),
      API.get("/orders/my-orders"),
      API.get("/auth/my-activity"),
    ]).then(([wishRes, orderRes, actRes]) => {
      if (!active) return;
      if (wishRes.status === "fulfilled") {
        setPriceAlertCount(
          (wishRes.value.data.priceAlerts || []).filter(
            (alert) => alert.product && Number(alert.product.price) <= Number(alert.targetPrice)
          ).length
        );
      }
      if (orderRes.status === "fulfilled") {
        const orders = Array.isArray(orderRes.value.data)
          ? orderRes.value.data
          : orderRes.value.data.orders || [];
        const recentUpdates = orders.filter(
          (order) =>
            new Date(order.updatedAt).getTime() > new Date(order.createdAt).getTime() + 1000 &&
            Date.now() - new Date(order.updatedAt).getTime() < 7 * 24 * 60 * 60 * 1000
        );
        setOrderUpdateCount(recentUpdates.length);
      }
      if (actRes.status === "fulfilled") {
        setNotifications(actRes.value.data.notifications || []);
      }
    });

    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  const ensureCatalogLoaded = () => {
    if (catalogCache.length > 0) return;
    API.get("/products")
      .then(({ data }) => setCatalogCache(data.products || []))
      .catch(() => {});
  };

  const searchSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || catalogCache.length === 0) return [];
    return catalogCache
      .filter((p) =>
        [p.name, p.brand, p.category, ...(p.tags || [])]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [search, catalogCache]);

  const unreadNotifCount = user
    ? notifications.filter((n) => n.unread).length || priceAlertCount + orderUpdateCount
    : 0;
  const activeOrderUpdates = user ? orderUpdateCount : 0;

  const userName =
    user?.name ||
    user?.fullName ||
    user?.username ||
    user?.email?.split("@")[0] ||
    "My Account";

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setPriceAlertCount(0);
    setOrderUpdateCount(0);
    setNotifications([]);
    setIsOpen(false);
    window.dispatchEvent(new Event("authChanged"));
    navigate("/login", { replace: true });
  };

  const closeAllMenus = () => {
    setIsOpen(false);
    setNotifOpen(false);
    setPincodeOpen(false);
    setSearchFocused(false);
  };

  const submitSearchQuery = (term) => {
    const query = String(term ?? search).trim();
    if (query) {
      setRecentSearches(addRecentSearch(query));
    }
    setSearch(query);
    setSearchFocused(false);
    navigate(query ? `/?q=${encodeURIComponent(query)}#catalog` : "/#catalog");
  };

  const handleSearch = (event) => {
    event.preventDefault();
    submitSearchQuery(search);
  };

  const handleThemeToggle = () => {
    setTheme(toggleTheme());
  };

  const applyPincode = (event) => {
    event.preventDefault();
    const clean = pincodeDraft.trim();
    if (!/^\d{6}$/.test(clean)) {
      setPincodeError("Enter a valid 6-digit Indian pincode.");
      return;
    }
    setPincodeError("");
    setDeliveryPincode(clean);
    setPincode(clean);
    setPincodeOpen(false);
  };

  const savedAddresses = user?.addresses || [];

  return (
    <>
      <nav className="main-navbar">
        <div className="navbar-left-cluster">
          <Link to="/" className="navbar-brand" aria-label="CodeAlpha Store home">
            <span className="navbar-brand-mark">C</span>
            <span className="navbar-brand-name">CodeAlpha<span>Store</span></span>
          </Link>

          <div className="navbar-location-wrap">
            <button
              type="button"
              className="navbar-location-btn"
              onClick={() => {
                setIsOpen(false);
                setNotifOpen(false);
                setPincodeOpen((prev) => !prev);
              }}
              title="Set delivery pincode"
            >
              <MapPin size={15} />
              <span>
                <small>Deliver to</small>
                <strong>{pincode || "Set Pincode"}</strong>
              </span>
            </button>

            {pincodeOpen && (
              <>
                <div className="dropdown-overlay" onClick={() => setPincodeOpen(false)} />
                <div className="navbar-popover pincode-popover" role="dialog" aria-label="Delivery location">
                  <div className="popover-head">
                    <strong>Choose delivery location</strong>
                    <button type="button" onClick={() => setPincodeOpen(false)} aria-label="Close">
                      <X size={15} />
                    </button>
                  </div>
                  <p>See accurate delivery dates &amp; Express eligibility across the store.</p>
                  {savedAddresses.length > 0 && (
                    <div className="popover-saved-addrs">
                      {savedAddresses.slice(0, 3).map((addr) => (
                        <button
                          type="button"
                          key={addr._id}
                          onClick={() => {
                            setDeliveryPincode(addr.pincode);
                            setPincode(addr.pincode);
                            setPincodeDraft(addr.pincode);
                            setPincodeOpen(false);
                          }}
                        >
                          <strong>{addr.label || "Home"}</strong> · {addr.city} - {addr.pincode}
                        </button>
                      ))}
                    </div>
                  )}
                  <form onSubmit={applyPincode} className="popover-pin-form">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="6-digit pincode"
                      value={pincodeDraft}
                      onChange={(e) => setPincodeDraft(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    />
                    <button type="submit">Apply</button>
                  </form>
                  {pincodeError && <small className="popover-pin-err">{pincodeError}</small>}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="navbar-search-wrap" ref={searchWrapRef}>
          <form className="navbar-search" role="search" onSubmit={handleSearch}>
            <input
              type="search"
              aria-label="Search products"
              placeholder="Search for products, brands and more"
              value={search}
              onFocus={() => {
                setSearchFocused(true);
                ensureCatalogLoaded();
              }}
              onChange={(event) => {
                setSearch(event.target.value);
                setSearchFocused(true);
                ensureCatalogLoaded();
              }}
            />
            <button type="submit" aria-label="Search"><Search size={19} /></button>
          </form>

          {searchFocused && (searchSuggestions.length > 0 || recentSearches.length > 0) && (
            <div className="navbar-search-dropdown" role="listbox" aria-label="Search suggestions">
              {searchSuggestions.length > 0 ? (
                <>
                  <div className="search-dd-label">Matching Products</div>
                  {searchSuggestions.map((item) => (
                    <Link
                      key={item._id}
                      to={`/product/${item._id}`}
                      className="search-dd-item"
                      onClick={() => {
                        setRecentSearches(addRecentSearch(item.name));
                        setSearchFocused(false);
                      }}
                    >
                      <img src={item.image || "/product-placeholder.svg"} alt="" />
                      <div>
                        <strong>{item.name}</strong>
                        <small>{item.brand ? `${item.brand} · ` : ""}{item.category}</small>
                      </div>
                      <span>{formatPrice(item.price)}</span>
                    </Link>
                  ))}
                  <button
                    type="button"
                    className="search-dd-all"
                    onClick={() => submitSearchQuery(search)}
                  >
                    See all results for “{search}” →
                  </button>
                </>
              ) : (
                <>
                  <div className="search-dd-label">
                    <span>Recent Searches</span>
                    <button
                      type="button"
                      onClick={() => setRecentSearches(clearRecentSearches())}
                    >
                      Clear
                    </button>
                  </div>
                  <div className="search-dd-recent">
                    {recentSearches.map((term) => (
                      <button
                        type="button"
                        key={term}
                        onClick={() => submitSearchQuery(term)}
                      >
                        <Clock size={12} /> {term}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="navbar-actions">
          {location.pathname !== "/" && (
            <Link to="/" className="navbar-home">Home</Link>
          )}

          <button
            type="button"
            className="navbar-theme-toggle"
            onClick={handleThemeToggle}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <Link to="/cart" className="navbar-cart">
            <span className="navbar-cart-icon"><ShoppingCart size={18} /></span>
            Cart
            {cartCount > 0 && (
              <span className="navbar-cart-count" aria-label={`${cartCount} items in cart`}>
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>

          {user && (
            <div className="navbar-notif-wrap">
              <button
                type="button"
                className="navbar-alerts navbar-alerts-btn"
                onClick={() => {
                  setIsOpen(false);
                  setPincodeOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label={`Notifications${unreadNotifCount ? `, ${unreadNotifCount} unread` : ""}`}
                title="Notifications & Price Alerts"
              >
                <Bell size={17} />
                {unreadNotifCount > 0 && <span>{unreadNotifCount > 9 ? "9+" : unreadNotifCount}</span>}
              </button>

              {notifOpen && (
                <>
                  <div className="dropdown-overlay" onClick={() => setNotifOpen(false)} />
                  <div className="navbar-popover notif-popover" role="region" aria-label="Notifications">
                    <div className="popover-head">
                      <strong>Notifications ({notifications.length})</strong>
                      <Link to="/profile?tab=activity" onClick={closeAllMenus}>View all</Link>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="notif-empty">No new order updates or price drops yet.</p>
                    ) : (
                      <div className="notif-list">
                        {notifications.slice(0, 5).map((item) => (
                          <Link
                            key={item.id}
                            to={item.link}
                            className={`notif-row ${item.unread ? "unread" : ""}`}
                            onClick={closeAllMenus}
                          >
                            <strong>{item.title}</strong>
                            <small>{item.message}</small>
                          </Link>
                        ))}
                      </div>
                    )}
                    <div className="notif-footer">
                      <Link to="/wishlist" onClick={closeAllMenus}>Price Alerts ({priceAlertCount})</Link>
                      <Link to="/my-orders" onClick={closeAllMenus}>Orders</Link>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {user && (
            <Link
              to="/my-orders"
              className="navbar-alerts"
              aria-label={`Order updates${activeOrderUpdates ? `, ${activeOrderUpdates} recent` : ""}`}
              title="My Orders"
            >
              <PackageCheck size={17} />
              {activeOrderUpdates > 0 && <span>{activeOrderUpdates > 9 ? "9+" : activeOrderUpdates}</span>}
            </Link>
          )}

          {user ? (
            <div className="profile-wrapper">
              <button
                type="button"
                className="profile-button"
                onClick={() => {
                  setNotifOpen(false);
                  setPincodeOpen(false);
                  setIsOpen((prev) => !prev);
                }}
                aria-expanded={isOpen}
                aria-label="Open profile menu"
              >
                <span className="profile-avatar">
                  {user.avatar ? (
                    <img src={user.avatar} alt={userName} />
                  ) : (
                    userName.charAt(0).toUpperCase()
                  )}
                </span>

                <span className="profile-name">
                  {userName}
                  {user.membershipTier === "CodeAlpha Plus" && <Crown size={12} className="nav-plus-crown" />}
                </span>

                <span className="profile-arrow">
                  {isOpen ? "⌃" : "⌄"}
                </span>
              </button>

              {isOpen && (
                <>
                  <div className="dropdown-overlay" onClick={closeAllMenus} />

                  <div className="profile-dropdown">
                    <div className="dropdown-user">
                      <div className="dropdown-avatar">
                        {user.avatar ? (
                          <img src={user.avatar} alt={userName} />
                        ) : (
                          userName.charAt(0).toUpperCase()
                        )}
                      </div>

                      <div className="dropdown-user-info">
                        <strong>
                          {userName}
                          {user.membershipTier === "CodeAlpha Plus" && (
                            <span className="dd-plus-tag">PLUS</span>
                          )}
                        </strong>
                        <small>{user.email}</small>
                      </div>
                    </div>

                    <div className="dropdown-wallet-strip">
                      <Link to="/profile?tab=wallet" onClick={closeAllMenus}>
                        <Wallet size={13} /> {formatPrice(user.walletBalance)}
                      </Link>
                      <Link to="/profile?tab=wallet" onClick={closeAllMenus}>
                        <Coins size={13} /> {Number(user.rewardCoins || 0)} Coins
                      </Link>
                    </div>

                    <div className="dropdown-divider" />

                    <Link to="/profile" onClick={closeAllMenus}>
                      <span>👤</span>
                      My Profile &amp; Account
                    </Link>

                    <Link to="/profile?tab=wallet" onClick={closeAllMenus}>
                      <span>💳</span>
                      Pay Wallet &amp; SuperCoins
                    </Link>

                    <Link to="/my-orders" onClick={closeAllMenus}>
                      <span>📦</span>
                      My Orders
                    </Link>

                    <Link to="/wishlist" onClick={closeAllMenus}>
                      <span>♥</span>
                      Wishlist &amp; Price Alerts
                    </Link>

                    <Link to="/profile?tab=support" onClick={closeAllMenus}>
                      <LifeBuoy size={15} />
                      24×7 Help Center
                    </Link>

                    <div className="dropdown-divider" />

                    {user.role === "admin" && (
                      <>
                        <Link to="/admin" onClick={closeAllMenus}>
                          <span>▦</span>
                          Admin Dashboard
                        </Link>
                        <Link to="/admin/tools" onClick={closeAllMenus}>
                          <span>⚙</span>
                          Store Operations
                        </Link>
                      </>
                    )}

                    {user.role === "seller" && (
                      <Link to="/seller" onClick={closeAllMenus}>
                        <span>▦</span>
                        Seller Dashboard
                      </Link>
                    )}

                    <button
                      type="button"
                      className="logout-button"
                      onClick={handleLogout}
                    >
                      <span>↪</span>
                      Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="navbar-auth">
              <Link to="/login" className="login-link">
                Login
              </Link>

              <Link to="/register" className="register-link">
                Register
              </Link>
            </div>
          )}
        </div>
      </nav>
      {location.pathname === "/" && (
        <div className="market-subnav">
          <Link to="/#catalog">All products</Link>
          <Link to="/?deals=true#catalog">Deals &amp; offers</Link>
          <Link to="/?sort=rating#catalog">Top rated</Link>
          <Link to="/?sort=newest#catalog">New arrivals</Link>
          <Link to="/offers">Offers &amp; coupons</Link>
          <Link to="/return-policy">Return policy</Link>
          {user && <Link to="/profile?tab=support">24×7 Support</Link>}
          {!user && <Link to="/register">Become a seller</Link>}
          <span>Secure payments · Easy returns · Express &amp; free delivery</span>
        </div>
      )}
    </>
  );
}

export default Navbar;
