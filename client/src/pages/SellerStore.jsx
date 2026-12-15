import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Package, Star, Store } from "lucide-react";
import API from "../api/axios";
import Navbar from "../components/Navbar";
import "./SellerStore.css";

const formatPrice = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

export default function SellerStore() {
  const { sellerId } = useParams();
  const [seller, setSeller] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadStore = async () => {
      try {
        setLoading(true);
        setError("");
        const { data } = await API.get(`/products/seller-profile/${sellerId}`);
        if (!active) return;
        setSeller(data.seller);
        setProducts(data.products || []);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || "Unable to load this seller storefront.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadStore();
    return () => {
      active = false;
    };
  }, [sellerId]);

  return (
    <>
      <Navbar />
      <main className="seller-store-page">
        <Link className="seller-store-back" to="/">
          <ArrowLeft size={17} />
          Back to store
        </Link>

        {loading && <div className="seller-store-state">Loading seller store…</div>}
        {error && <div className="seller-store-state seller-store-error">{error}</div>}

        {!loading && !error && seller && (
          <>
            <header className="seller-store-hero">
              <div className="seller-store-avatar">
                {seller.avatar ? (
                  <img src={seller.avatar} alt={seller.name} />
                ) : (
                  <Store size={36} />
                )}
              </div>
              <div>
                <span className="seller-store-label">Official seller store</span>
                <h1>{seller.name}</h1>
                {seller.bio && <p>{seller.bio}</p>}
              </div>
              <div className="seller-store-stats">
                <div>
                  <strong>{seller.productCount || products.length}</strong>
                  <span>Products</span>
                </div>
                <div>
                  <strong>{seller.avgRating || 0}</strong>
                  <span><Star size={14} fill="currentColor" /> Rating</span>
                </div>
              </div>
            </header>

            <section className="seller-store-products">
              <div className="seller-store-heading">
                <h2>Products from {seller.name}</h2>
                <span>{products.length} items</span>
              </div>

              {products.length === 0 ? (
                <div className="seller-store-empty">
                  <Package size={38} />
                  <h3>No products listed yet</h3>
                  <p>This seller has not published any products.</p>
                </div>
              ) : (
                <div className="seller-store-grid">
                  {products.map((product) => (
                    <Link
                      className="seller-store-card"
                      key={product._id}
                      to={`/product/${product._id}`}
                    >
                      <div className="seller-store-image-wrap">
                        <img
                          src={product.image || "/product-placeholder.svg"}
                          alt={product.name}
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = "/product-placeholder.svg";
                          }}
                        />
                        {product.stock <= 0 && <span className="seller-store-stock">Out of stock</span>}
                      </div>
                      <div className="seller-store-card-body">
                        <span>{product.brand || product.category}</span>
                        <h3>{product.name}</h3>
                        <div className="seller-store-card-footer">
                          <strong>{formatPrice(product.price)}</strong>
                          <small><Star size={13} fill="currentColor" /> {product.rating || 0}</small>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
