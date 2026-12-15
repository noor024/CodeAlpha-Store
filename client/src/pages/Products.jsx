import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  Clock,
  Eye,
  Filter,
  Flame,
  Heart,
  LayoutGrid,
  List,
  Mail,
  Minus,
  PackageCheck,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Truck,
  X,
} from "lucide-react";

import API from "../api/axios";
import Navbar from "../components/Navbar";
import { addProductToCart } from "../utils/cartStorage";
import {
  clearCompareIds,
  getCompareIds,
  getDeliveryPincode,
  getRecentlyViewed,
  toggleCompareId,
} from "../utils/storeFeatures";
import "./Products.css";

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(price) || 0);

const getDiscountPercent = (price, originalPrice) => {
  const p = Number(price) || 0;
  const orig = Number(originalPrice) || 0;
  if (orig <= p || orig <= 0) return 0;
  return Math.round(((orig - p) / orig) * 100);
};

const getSecondsUntilMidnight = () => {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(23, 59, 59, 999);
  return Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
};

const formatCountdown = (totalSeconds) => {
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
};

const CURRENT_YEAR = new Date().getFullYear();

function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const search = searchParams.get("q") || "";
  const categoryParam = searchParams.get("category") || "All";
  const dealsOnly = searchParams.get("deals") === "true";
  const sort = searchParams.get("sort") || "featured";
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minimumRating, setMinimumRating] = useState("0");
  const [minimumDiscount, setMinimumDiscount] = useState("0");
  const [brand, setBrand] = useState("All brands");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deliveryPincode, setDeliveryPincodeState] = useState(getDeliveryPincode);
  const [countdownSec, setCountdownSec] = useState(getSecondsUntilMidnight);
  const [viewMode, setViewMode] = useState("grid");
  const [pageSize, setPageSize] = useState(15);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [personalizedProducts, setPersonalizedProducts] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState(getRecentlyViewed);
  const [compareIds, setCompareIds] = useState(getCompareIds);
  const [compareOpen, setCompareOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewQty, setQuickViewQty] = useState(1);
  const [quickViewVariant, setQuickViewVariant] = useState("");
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("success");
  const noticeTimer = useRef(null);

  const showNotice = (msg, type = "success") => {
    setNoticeType(type);
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2800);
  };

  const fetchProducts = async () => {
    try {
      const response = await API.get("/products");
      setProducts(response.data.products || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "We could not load the catalog. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(fetchProducts);
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem("token")) {
      API.get("/wishlist")
        .then(({ data }) => setWishlistIds(data.products.map((item) => item._id)))
        .catch(() => {});
      API.get("/products/recommendations")
        .then(({ data }) => setPersonalizedProducts(data.products || []))
        .catch(() => {});
    }
    const syncCompare = () => setCompareIds(getCompareIds());
    const syncRecent = () => setRecentlyViewed(getRecentlyViewed());
    const syncPin = () => setDeliveryPincodeState(getDeliveryPincode());
    window.addEventListener("compareChanged", syncCompare);
    window.addEventListener("focus", syncRecent);
    window.addEventListener("pincodeChanged", syncPin);
    const timer = window.setInterval(() => setCountdownSec(getSecondsUntilMidnight()), 1000);
    return () => {
      window.removeEventListener("compareChanged", syncCompare);
      window.removeEventListener("focus", syncRecent);
      window.removeEventListener("pincodeChanged", syncPin);
      window.clearInterval(timer);
    };
  }, []);

  const updateCatalogParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "featured" || value === "All" || value === "false") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const categories = useMemo(
    () => ["All", ...new Set(products.map((item) => item.category).filter(Boolean))],
    [products]
  );
  const brands = useMemo(
    () => ["All brands", ...new Set(products.map((item) => item.brand).filter(Boolean))],
    [products]
  );

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = products.filter((product) => {
      const matchesSearch =
        !query ||
        [product.name, product.description, product.category, product.brand, ...(product.tags || [])]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const discount = getDiscountPercent(product.price, product.originalPrice);

      return (
        matchesSearch &&
        (categoryParam === "All" || product.category === categoryParam) &&
        (brand === "All brands" || product.brand === brand) &&
        (!inStockOnly || Number(product.stock) > 0) &&
        (!dealsOnly || discount > 0 || product.isFeatured) &&
        (!minPrice || Number(product.price) >= Number(minPrice)) &&
        (!maxPrice || Number(product.price) <= Number(maxPrice)) &&
        Number(product.rating || 0) >= Number(minimumRating) &&
        discount >= Number(minimumDiscount)
      );
    });

    if (sort === "price-low") result.sort((a, b) => a.price - b.price);
    if (sort === "price-high") result.sort((a, b) => b.price - a.price);
    if (sort === "name") result.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "rating") result.sort((a, b) => b.rating - a.rating);
    if (sort === "discount") {
      result.sort(
        (a, b) =>
          getDiscountPercent(b.price, b.originalPrice) -
          getDiscountPercent(a.price, a.originalPrice)
      );
    }
    if (sort === "newest") {
      result.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return result;
  }, [products, search, categoryParam, brand, inStockOnly, dealsOnly, sort, minPrice, maxPrice, minimumRating, minimumDiscount]);

  const topRatedProducts = useMemo(
    () => [...products].filter((p) => Number(p.stock) > 0 && Number(p.rating) >= 4).sort((a, b) => b.rating - a.rating).slice(0, 4),
    [products]
  );

  const deliveryEstimateLabel = useMemo(() => {
    if (!/^\d{6}$/.test(deliveryPincode)) return "";
    const isMetro = ["1", "4", "5", "6", "7"].includes(deliveryPincode[0]);
    const days = isMetro ? 3 : 5;
    return new Date(Date.now() + days * 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }, [deliveryPincode]);

  const paginatedProducts = visibleProducts.slice(0, pageSize);
  const compareProducts = useMemo(
    () => products.filter((item) => compareIds.includes(item._id)),
    [products, compareIds]
  );

  const toggleWishlist = async (product) => {
    if (!sessionStorage.getItem("token")) {
      showNotice("Log in to save products to your wishlist.", "error");
      return;
    }
    try {
      const { data } = await API.put(`/wishlist/${product._id}`);
      setWishlistIds(data.products.map((item) => item._id));
      showNotice(data.saved ? "Added to your wishlist." : "Removed from your wishlist.");
    } catch {
      showNotice("Could not update your wishlist.", "error");
    }
  };

  const handleToggleCompare = (product) => {
    const result = toggleCompareId(product._id);
    if (result.error) {
      showNotice(result.error, "error");
    } else {
      const added = result.ids.includes(product._id);
      showNotice(added ? `${product.name} added to compare.` : `${product.name} removed from compare.`);
    }
  };

  const openQuickView = (product) => {
    setQuickViewProduct(product);
    setQuickViewQty(1);
    const firstVariant = product.variants?.[0]?.options?.[0]
      ? `${product.variants[0].name}: ${product.variants[0].options[0]}`
      : "";
    setQuickViewVariant(firstVariant);
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
    setInStockOnly(false);
    setBrand("All brands");
    setMinPrice("");
    setMaxPrice("");
    setMinimumRating("0");
    setMinimumDiscount("0");
    setPageSize(15);
  };

  const addToCart = (product, qty = 1, variant = "") => {
    try {
      const result = addProductToCart(product, qty, variant);
      showNotice(result.message, result.ok ? "success" : "error");
    } catch {
      showNotice("Unable to update your cart. Please try again.", "error");
    }
  };

  const submitNewsletter = async (event) => {
    event.preventDefault();
    try {
      const { data } = await API.post("/newsletter/subscribe", { email: newsletterEmail });
      setNewsletterStatus(data.message);
      setNewsletterEmail("");
    } catch (err) {
      setNewsletterStatus(err.response?.data?.message || "Could not subscribe right now.");
    }
  };

  const inStockCount = products.filter((item) => Number(item.stock) > 0).length;
  const dealsCount = products.filter(
    (item) => getDiscountPercent(item.price, item.originalPrice) > 0 || item.isFeatured
  ).length;

  return (
    <div className="store">
      <Navbar />

      <section className="store-hero">
        <div className="store-hero-inner">
          <div className="store-hero-copy">
            <span className="store-eyebrow">
              <Sparkles size={14} /> A better way to shop
            </span>
            <h1>Good finds.<br /><span>Better everyday.</span></h1>
            <p>Explore curated products, compare specs side-by-side, track price drops, and check out securely.</p>
            <div className="store-hero-actions">
              <a href="#catalog" className="store-hero-button">
                Browse the collection <ArrowRight size={17} />
              </a>
              {dealsCount > 0 && (
                <button
                  type="button"
                  className="store-hero-secondary"
                  onClick={() => updateCatalogParam("deals", dealsOnly ? "false" : "true")}
                >
                  <Tag size={15} /> {dealsOnly ? "Show all items" : `View ${dealsCount} deals`}
                </button>
              )}
            </div>
            <div className="store-trust-row">
              <span><ShieldCheck size={16} /> Secure checkout</span>
              <span><Truck size={16} /> Free &amp; express shipping</span>
              <span><PackageCheck size={16} /> Stock shown live</span>
            </div>
          </div>
          <div className="store-hero-art" aria-hidden="true">
            <div className="store-hero-orbit orbit-one" />
            <div className="store-hero-orbit orbit-two" />
            <div className="store-hero-tile">
              <ShoppingCart size={42} strokeWidth={1.5} />
              <span>Thoughtful picks</span>
              <strong>Made for your day.</strong>
            </div>
            <span className="store-hero-spark spark-one">✦</span>
            <span className="store-hero-spark spark-two">✳</span>
          </div>
        </div>
      </section>

      <main className="catalog-shell" id="catalog">
        {dealsCount > 0 && (
          <section className="deal-countdown-banner" aria-label="Deal of the day">
            <div className="deal-banner-left">
              <span className="deal-pill"><Flame size={14} /> DEAL OF THE DAY</span>
              <div>
                <strong>Up to 50% OFF on curated bestsellers</strong>
                <small>Extra 10% OFF with code WELCOME10 + earn SuperCoins on delivery</small>
              </div>
            </div>
            <div className="deal-banner-right">
              <span className="deal-timer" aria-live="off">
                <Clock size={14} /> Ends in {formatCountdown(countdownSec)}
              </span>
              <button
                type="button"
                onClick={() => updateCatalogParam("deals", dealsOnly ? "false" : "true")}
              >
                {dealsOnly ? "Show All" : "Shop Deals →"}
              </button>
            </div>
          </section>
        )}

        <div className="catalog-heading">
          <div>
            <span className="catalog-kicker">THE COLLECTION</span>
            <h2>Shop products</h2>
            <p>Find something you’ll love, compare options, and check out fast.</p>
          </div>
          <div className="catalog-heading-meta">
            <button
              type="button"
              className="catalog-mobile-filter-btn"
              onClick={() => setFiltersOpen((prev) => !prev)}
            >
              <Filter size={15} /> {filtersOpen ? "Hide Filters" : "Filters"}
            </button>
            <div className="catalog-live-count">
              <strong>{products.length}</strong>
              <span>products</span>
            </div>
            <div className="catalog-view-toggle" role="group" aria-label="View layout">
              <button
                type="button"
                className={viewMode === "grid" ? "active" : ""}
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                title="Grid view"
              >
                <LayoutGrid size={16} />
              </button>
              <button
                type="button"
                className={viewMode === "list" ? "active" : ""}
                onClick={() => setViewMode("list")}
                aria-label="List view"
                title="List view"
              >
                <List size={16} />
              </button>
            </div>
          </div>
        </div>

        {notice && (
          <div className={`cart-notice ${noticeType}`} role={noticeType === "error" ? "alert" : "status"}>
            <Check size={17} /> {notice}
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">
              <X size={16} />
            </button>
          </div>
        )}

        {personalizedProducts.length > 0 && (
          <section className="personalized-shelf" aria-labelledby="personalized-heading">
            <div className="personalized-shelf-heading">
              <span><Sparkles size={15} /> PICKED FOR YOU</span>
              <h2 id="personalized-heading">More you might like</h2>
            </div>
            <div className="personalized-shelf-grid">
              {personalizedProducts.slice(0, 4).map((product) => (
                <Link to={`/product/${product._id}`} key={product._id}>
                  <img src={product.image || "/product-placeholder.svg"} alt="" />
                  <span>
                    <strong>{product.name}</strong>
                    <small>{formatPrice(product.price)}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="catalog-toolbar">
          <label className="catalog-search">
            <Search size={19} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search products, brands, tags..."
              value={search}
              onChange={(event) => updateCatalogParam("q", event.target.value)}
              aria-label="Search products"
            />
            {search && (
              <button type="button" onClick={() => updateCatalogParam("q", "")} aria-label="Clear search">
                <X size={16} />
              </button>
            )}
          </label>

          <label className="catalog-stock-filter">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(event) => setInStockOnly(event.target.checked)}
            />
            <span>In stock</span>
            <small>{inStockCount}</small>
          </label>

          <label className="catalog-stock-filter">
            <input
              type="checkbox"
              checked={dealsOnly}
              onChange={(event) => updateCatalogParam("deals", event.target.checked ? "true" : "false")}
            />
            <span>Deals</span>
            <small>{dealsCount}</small>
          </label>

          <label className="catalog-sort">
            <SlidersHorizontal size={16} />
            <span>Sort</span>
            <select value={sort} onChange={(event) => updateCatalogParam("sort", event.target.value)} aria-label="Sort products">
              <option value="featured">Featured</option>
              <option value="newest">Newest first</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="discount">Biggest discount</option>
              <option value="rating">Top rated</option>
              <option value="name">Name: A to Z</option>
            </select>
            <ChevronDown size={15} className="catalog-sort-chevron" />
          </label>
          <div className="catalog-extra-filters" aria-label="Additional product filters">
            <label>Min ₹ <input type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} aria-label="Minimum price" /></label>
            <label>Max ₹ <input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} aria-label="Maximum price" /></label>
            <label>Rating <select value={minimumRating} onChange={(event) => setMinimumRating(event.target.value)} aria-label="Minimum customer rating"><option value="0">Any</option><option value="3">3★+</option><option value="4">4★+</option><option value="4.5">4.5★+</option></select></label>
            <label>Brand <select value={brand} onChange={(event) => setBrand(event.target.value)} aria-label="Filter by brand">{brands.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
        </div>

        <div className="catalog-categories" aria-label="Product categories">
          {categories.map((item) => (
            <button
              type="button"
              key={item}
              className={categoryParam === item ? "category-chip active" : "category-chip"}
              onClick={() => updateCatalogParam("category", item)}
              aria-pressed={categoryParam === item}
            >
              {item}
              {item === "All" && <span>{products.length}</span>}
            </button>
          ))}
        </div>

        {(search || categoryParam !== "All" || brand !== "All brands" || inStockOnly || dealsOnly || minPrice || maxPrice || minimumRating !== "0" || minimumDiscount !== "0") && (
          <div className="active-filter-chips">
            {categoryParam !== "All" && (
              <button type="button" onClick={() => updateCatalogParam("category", "All")}>
                Category: {categoryParam} <X size={12} />
              </button>
            )}
            {brand !== "All brands" && (
              <button type="button" onClick={() => setBrand("All brands")}>
                Brand: {brand} <X size={12} />
              </button>
            )}
            {(minPrice || maxPrice) && (
              <button type="button" onClick={() => { setMinPrice(""); setMaxPrice(""); }}>
                Price: ₹{minPrice || 0} – {maxPrice ? `₹${maxPrice}` : "∞"} <X size={12} />
              </button>
            )}
            {minimumRating !== "0" && (
              <button type="button" onClick={() => setMinimumRating("0")}>
                {minimumRating}★ &amp; up <X size={12} />
              </button>
            )}
            {minimumDiscount !== "0" && (
              <button type="button" onClick={() => setMinimumDiscount("0")}>
                {minimumDiscount}%+ OFF <X size={12} />
              </button>
            )}
            {dealsOnly && (
              <button type="button" onClick={() => updateCatalogParam("deals", "false")}>
                Deals only <X size={12} />
              </button>
            )}
            {inStockOnly && (
              <button type="button" onClick={() => setInStockOnly(false)}>
                In stock <X size={12} />
              </button>
            )}
            <button type="button" className="chip-reset-all" onClick={resetFilters}>
              Clear all
            </button>
          </div>
        )}

        <div className="catalog-results-line" aria-live="polite">
          <span>
            {loading
              ? "Loading products..."
              : `Showing ${paginatedProducts.length} of ${visibleProducts.length} matching products`}
          </span>
        </div>

        <div className="catalog-faceted-layout">
          <aside className={`catalog-filter-sidebar ${filtersOpen ? "open" : ""}`} aria-label="Faceted filters">
            <div className="sidebar-filter-head">
              <strong>Refine Results</strong>
              <button type="button" onClick={resetFilters}>Reset</button>
            </div>

            <div className="sidebar-filter-group">
              <h4>Price Brackets</h4>
              {[
                { label: "Any price", min: "", max: "" },
                { label: "Under ₹500", min: "", max: "500" },
                { label: "₹500 – ₹2,000", min: "500", max: "2000" },
                { label: "₹2,000 – ₹10,000", min: "2000", max: "10000" },
                { label: "Above ₹10,000", min: "10000", max: "" },
              ].map((b) => {
                const active = minPrice === b.min && maxPrice === b.max;
                return (
                  <button
                    type="button"
                    key={b.label}
                    className={active ? "active" : ""}
                    onClick={() => { setMinPrice(b.min); setMaxPrice(b.max); }}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <div className="sidebar-filter-group">
              <h4>Minimum Discount</h4>
              {[
                { label: "Any discount", val: "0" },
                { label: "10% OFF or more", val: "10" },
                { label: "25% OFF or more", val: "25" },
                { label: "40% OFF or more", val: "40" },
              ].map((d) => (
                <button
                  type="button"
                  key={d.val}
                  className={minimumDiscount === d.val ? "active" : ""}
                  onClick={() => setMinimumDiscount(d.val)}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="sidebar-filter-group">
              <h4>Customer Rating</h4>
              {[
                { label: "All ratings", val: "0" },
                { label: "4.5★ & above", val: "4.5" },
                { label: "4★ & above", val: "4" },
                { label: "3★ & above", val: "3" },
              ].map((r) => (
                <button
                  type="button"
                  key={r.val}
                  className={minimumRating === r.val ? "active" : ""}
                  onClick={() => setMinimumRating(r.val)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </aside>

          <div className="catalog-main-column">
            {loading ? (
              <div className="catalog-skeleton-grid" aria-label="Loading products">
                {Array.from({ length: 8 }, (_, index) => <div className="catalog-skeleton" key={index} />)}
              </div>
            ) : error ? (
              <div className="catalog-state catalog-error">
                <PackageCheck size={34} />
                <h3>We couldn’t load the catalog</h3>
                <p>{error}</p>
                <button type="button" onClick={() => { setError(""); setLoading(true); fetchProducts(); }}>Try again</button>
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="catalog-state">
                <Search size={34} />
                <h3>No matching products</h3>
                <p>Try another search or clear your filters.</p>
                <button type="button" onClick={resetFilters}>Clear filters</button>
              </div>
            ) : (
              <>
                <section className={viewMode === "list" ? "products-grid list-view" : "products-grid"} aria-label="Products">
                  {paginatedProducts.map((product) => {
                    const discount = getDiscountPercent(product.price, product.originalPrice);
                    const isCompared = compareIds.includes(product._id);
                    const defaultVariantsLabel = (product.variants || [])
                      .map((v) => (v.options?.[0] ? `${v.name}: ${v.options[0]}` : ""))
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <article className="product-card" key={product._id}>
                        <Link
                          to={`/product/${product._id}`}
                          className="product-image-link"
                          aria-label={`View ${product.name}`}
                        >
                          <div className="product-image">
                            <span className="product-category">{product.category}</span>
                            {discount > 0 && <span className="product-discount-badge">{discount}% OFF</span>}
                            <img
                              src={product.image || "/product-placeholder.svg"}
                              alt={product.name}
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.onerror = null;
                                event.currentTarget.src = "/product-placeholder.svg";
                              }}
                            />
                            {Number(product.stock) > 0 && Number(product.stock) <= 5 && (
                              <span className="product-low-stock">Only {product.stock} left</span>
                            )}
                          </div>
                        </Link>
                        <div className="product-card-floating-actions">
                          <button
                            type="button"
                            className={`product-wishlist ${wishlistIds.includes(product._id) ? "saved" : ""}`}
                            onClick={() => toggleWishlist(product)}
                            aria-label={`${wishlistIds.includes(product._id) ? "Remove" : "Add"} ${product.name} wishlist`}
                            title="Save to wishlist"
                          >
                            <Heart size={16} fill={wishlistIds.includes(product._id) ? "currentColor" : "none"} />
                          </button>
                          <button
                            type="button"
                            className="product-action-icon"
                            onClick={() => openQuickView(product)}
                            aria-label={`Quick view ${product.name}`}
                            title="Quick view"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            type="button"
                            className={`product-action-icon ${isCompared ? "active" : ""}`}
                            onClick={() => handleToggleCompare(product)}
                            aria-label={`Compare ${product.name}`}
                            title={isCompared ? "Remove from compare" : "Add to compare"}
                          >
                            <Scale size={16} />
                          </button>
                        </div>

                        <div className="product-info">
                          <span className="product-category-label">
                            {product.brand ? `${product.brand} · ${product.category}` : product.category}
                          </span>
                          <span className="product-seller">
                            Sold by{" "}
                            {product.seller?._id ? (
                              <Link to={`/seller-store/${product.seller._id}`}>
                                {product.seller.name || "Seller Store"}
                              </Link>
                            ) : (
                              "CodeAlpha Store"
                            )}
                          </span>
                          <Link to={`/product/${product._id}`} className="product-title-link">
                            <h3>{product.name}</h3>
                          </Link>
                          <p className="product-description">{product.description}</p>

                          <div className="product-rating-stock">
                            {Number(product.rating) > 0 ? (
                              <span className="product-rating">
                                <span aria-label={`${product.rating} out of 5 stars`}>★</span>
                                {Number(product.rating).toFixed(1)}
                              </span>
                            ) : <span className="product-unrated">New</span>}
                            <span className={Number(product.stock) > 0 ? "product-stock" : "product-stock sold-out"}>
                              {Number(product.stock) > 0 ? "In stock" : "Out of stock"}
                            </span>
                          </div>

                          {deliveryEstimateLabel && Number(product.stock) > 0 && (
                            <span className="product-delivery-eta">
                              <Truck size={12} /> Free delivery by {deliveryEstimateLabel}
                            </span>
                          )}

                          <div className="product-card-bottom">
                            <div className="product-price-stack">
                              <strong className="product-price">{formatPrice(product.price)}</strong>
                              {discount > 0 && (
                                <span className="product-mrp">{formatPrice(product.originalPrice)}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              className="product-add-button"
                              onClick={() => addToCart(product, 1, defaultVariantsLabel)}
                              disabled={Number(product.stock) < 1}
                              aria-label={`Add ${product.name} to cart`}
                            >
                              <ShoppingCart size={16} />
                              <span>Add</span>
                            </button>
                          </div>
                          <Link to={`/product/${product._id}`} className="product-details-link">
                            View details <ArrowRight size={14} />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </section>

                {visibleProducts.length > pageSize && (
                  <div className="catalog-load-more">
                    <button type="button" onClick={() => setPageSize((prev) => prev + 15)}>
                      Load more products ({visibleProducts.length - pageSize} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {topRatedProducts.length > 0 && (
          <section className="personalized-shelf top-rated-shelf" aria-labelledby="bestsellers-heading">
            <div className="personalized-shelf-heading">
              <span><Award size={15} /> TOP RATED BESTSELLERS</span>
              <h2 id="bestsellers-heading">Customer favorites (4★ &amp; above)</h2>
            </div>
            <div className="personalized-shelf-grid">
              {topRatedProducts.map((product) => (
                <Link to={`/product/${product._id}`} key={product._id}>
                  <img src={product.image || "/product-placeholder.svg"} alt="" />
                  <span>
                    <strong>{product.name}</strong>
                    <small>★ {Number(product.rating).toFixed(1)} · {formatPrice(product.price)}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {recentlyViewed.length > 0 && (
          <section className="personalized-shelf recently-viewed-shelf" aria-labelledby="recent-heading">
            <div className="personalized-shelf-heading">
              <span><Clock size={15} /> RECENTLY VIEWED</span>
              <h2 id="recent-heading">Continue where you left off</h2>
            </div>
            <div className="personalized-shelf-grid">
              {recentlyViewed.slice(0, 4).map((item) => (
                <Link to={`/product/${item._id}`} key={item._id}>
                  <img src={item.image || "/product-placeholder.svg"} alt="" />
                  <span>
                    <strong>{item.name}</strong>
                    <small>{formatPrice(item.price)}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {compareProducts.length > 0 && (
        <div className="compare-floating-bar" role="region" aria-label="Product comparison bar">
          <span>
            <Scale size={17} /> <strong>{compareProducts.length}</strong> product{compareProducts.length > 1 ? "s" : ""} selected for comparison
          </span>
          <div>
            <button type="button" className="compare-open-btn" onClick={() => setCompareOpen(true)}>
              Compare now
            </button>
            <button type="button" className="compare-clear-btn" onClick={clearCompareIds}>
              Clear
            </button>
          </div>
        </div>
      )}

      {quickViewProduct && (
        <div
          className="store-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuickViewProduct(null);
          }}
        >
          <div className="quick-view-modal" role="dialog" aria-modal="true" aria-labelledby="qv-title">
            <button type="button" className="store-modal-close" onClick={() => setQuickViewProduct(null)} aria-label="Close quick view">
              <X size={19} />
            </button>
            <div className="quick-view-grid">
              <div className="quick-view-media">
                <img
                  src={quickViewProduct.image || "/product-placeholder.svg"}
                  alt={quickViewProduct.name}
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = "/product-placeholder.svg";
                  }}
                />
              </div>
              <div className="quick-view-body">
                <span className="product-category-label">
                  {quickViewProduct.brand ? `${quickViewProduct.brand} · ${quickViewProduct.category}` : quickViewProduct.category}
                </span>
                <h2 id="qv-title">{quickViewProduct.name}</h2>
                <div className="quick-view-price-row">
                  <strong>{formatPrice(quickViewProduct.price)}</strong>
                  {getDiscountPercent(quickViewProduct.price, quickViewProduct.originalPrice) > 0 && (
                    <>
                      <span className="product-mrp">{formatPrice(quickViewProduct.originalPrice)}</span>
                      <span className="quick-view-off">
                        {getDiscountPercent(quickViewProduct.price, quickViewProduct.originalPrice)}% OFF
                      </span>
                    </>
                  )}
                </div>
                <p>{quickViewProduct.description}</p>
                {quickViewProduct.highlights?.length > 0 && (
                  <ul className="quick-view-highlights">
                    {quickViewProduct.highlights.slice(0, 4).map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
                {quickViewProduct.variants?.length > 0 && (
                  <div className="quick-view-variants">
                    {quickViewProduct.variants.map((variant) => (
                      <div key={variant.name}>
                        <small>{variant.name}</small>
                        <div>
                          {variant.options.map((opt) => {
                            const label = `${variant.name}: ${opt}`;
                            return (
                              <button
                                type="button"
                                key={opt}
                                className={quickViewVariant === label ? "active" : ""}
                                onClick={() => setQuickViewVariant(label)}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="quick-view-actions">
                  <div className="quick-view-qty">
                    <button type="button" onClick={() => setQuickViewQty((q) => Math.max(1, q - 1))} aria-label="Decrease">
                      <Minus size={14} />
                    </button>
                    <span>{quickViewQty}</span>
                    <button
                      type="button"
                      onClick={() => setQuickViewQty((q) => Math.min(Number(quickViewProduct.stock) || 1, q + 1))}
                      aria-label="Increase"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="quick-view-add"
                    disabled={Number(quickViewProduct.stock) < 1}
                    onClick={() => {
                      addToCart(quickViewProduct, quickViewQty, quickViewVariant);
                      setQuickViewProduct(null);
                    }}
                  >
                    <ShoppingCart size={16} />
                    {Number(quickViewProduct.stock) > 0 ? "Add to Cart" : "Out of stock"}
                  </button>
                </div>
                <Link to={`/product/${quickViewProduct._id}`} className="quick-view-full-link">
                  View full specifications, Q&amp;A &amp; reviews →
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {compareOpen && compareProducts.length > 0 && (
        <div
          className="store-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCompareOpen(false);
          }}
        >
          <div className="compare-modal" role="dialog" aria-modal="true" aria-labelledby="compare-title">
            <div className="compare-modal-head">
              <h2 id="compare-title">Compare products ({compareProducts.length})</h2>
              <button type="button" onClick={() => setCompareOpen(false)} aria-label="Close compare">
                <X size={19} />
              </button>
            </div>
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    {compareProducts.map((item) => (
                      <th key={item._id}>
                        <img src={item.image || "/product-placeholder.svg"} alt={item.name} />
                        <Link to={`/product/${item._id}`}>{item.name}</Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Price</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}><strong>{formatPrice(item.price)}</strong></td>
                    ))}
                  </tr>
                  <tr>
                    <td>Brand</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>{item.brand || "CodeAlpha"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Category</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>{item.category}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Rating</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>★ {Number(item.rating || 0).toFixed(1)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Availability</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>{Number(item.stock) > 0 ? `${item.stock} in stock` : "Out of stock"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Summary</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>{item.description}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Action</td>
                    {compareProducts.map((item) => (
                      <td key={item._id}>
                        <button
                          type="button"
                          className="compare-add-btn"
                          disabled={Number(item.stock) < 1}
                          onClick={() => addToCart(item)}
                        >
                          Add to cart
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <footer className="store-footer">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <Link to="/" className="footer-logo">CodeAlpha <span>Store</span></Link>
            <p>Useful products, verified reviews, fast delivery, and hassle-free returns.</p>
          </div>
          <div className="footer-links-col">
            <strong>Shop &amp; Account</strong>
            <Link to="/#catalog">All Products</Link>
            <Link to="/?deals=true#catalog">Deals &amp; Offers</Link>
            <Link to="/cart">Shopping Cart</Link>
            <Link to="/wishlist">Wishlist &amp; Price Alerts</Link>
            <Link to="/my-orders">Track Orders</Link>
          </div>
          <div className="footer-newsletter-col">
            <strong><Mail size={15} /> Get deal &amp; restock alerts</strong>
            <form onSubmit={submitNewsletter}>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={newsletterEmail}
                onChange={(event) => setNewsletterEmail(event.target.value)}
                aria-label="Email for deal alerts"
              />
              <button type="submit">Subscribe</button>
            </form>
            {newsletterStatus && <small role="status">{newsletterStatus}</small>}
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {CURRENT_YEAR} CodeAlpha Store. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}

export default Products;
