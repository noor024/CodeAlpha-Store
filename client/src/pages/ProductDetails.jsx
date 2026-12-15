import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ShoppingCart,
  ArrowLeft,
  Star,
  Truck,
  ShieldCheck,
  RefreshCcw,
  CheckCircle,
  Heart,
  Minus,
  Plus,
  Share2,
  Scale,
  ThumbsUp,
  MessageCircleQuestion,
  Trash2,
  MapPin,
  Tag,
  Coins,
  Maximize2,
  X,
  Copy,
} from "lucide-react";

import API from "../api/axios";
import Navbar from "../components/Navbar";
import { addProductToCart } from "../utils/cartStorage";
import { getAuthUser } from "../utils/authStorage";
import {
  addRecentlyViewed,
  getCompareIds,
  getDeliveryPincode,
  setDeliveryPincode,
  toggleCompareId,
} from "../utils/storeFeatures";
import "./ProductDetails.css";

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(price) || 0);

const CURRENT_YEAR = new Date().getFullYear();

function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = getAuthUser();

  const [product, setProduct] = useState(null);
  const [activeImage, setActiveImage] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reviewSort, setReviewSort] = useState("newest");
  const [starFilter, setStarFilter] = useState(0);
  const [canReview, setCanReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [questions, setQuestions] = useState([]);
  const [questionText, setQuestionText] = useState("");
  const [questionMessage, setQuestionMessage] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [targetPrice, setTargetPrice] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [isCompared, setIsCompared] = useState(() => getCompareIds().includes(id));
  const [pincode, setPincode] = useState(getDeliveryPincode);
  const [pincodeInfo, setPincodeInfo] = useState(null);
  const [returnWindowDays, setReturnWindowDays] = useState(14);
  const [recommendations, setRecommendations] = useState([]);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [bundleChecked, setBundleChecked] = useState({});

  const runPincodeLookup = async (pin) => {
    const clean = String(pin || "").trim();
    if (!/^\d{6}$/.test(clean)) {
      setPincodeInfo({ valid: false, text: "Enter a valid 6-digit Indian pincode." });
      return;
    }
    try {
      const { data } = await API.get(`/orders/pincode/${clean}`);
      const std = new Date(data.standardDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const exp = new Date(data.expressDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const isPlus = currentUser?.membershipTier === "CodeAlpha Plus";
      setPincodeInfo({
        valid: true,
        text: `Delivery to ${clean} (${data.zone}): Free Standard by ${std} · Express (${isPlus ? "FREE with Plus" : "₹99"}) by ${exp}. COD & UPI eligible.`,
      });
      setDeliveryPincode(clean);
    } catch {
      const now = new Date();
      const std = new Date(now.getTime() + 5 * 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const exp = new Date(now.getTime() + 2 * 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      setPincodeInfo({
        valid: true,
        text: `Delivery available to ${clean}: Free Standard by ${std} · Express (₹99) by ${exp}. Cash on Delivery & UPI eligible.`,
      });
    }
  };

  useEffect(() => {
    const syncCompare = () => setIsCompared(getCompareIds().includes(id));
    const syncPin = () => {
      const saved = getDeliveryPincode();
      if (saved) {
        setPincode(saved);
        runPincodeLookup(saved);
      }
    };
    window.addEventListener("compareChanged", syncCompare);
    window.addEventListener("pincodeChanged", syncPin);
    return () => {
      window.removeEventListener("compareChanged", syncCompare);
      window.removeEventListener("pincodeChanged", syncPin);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError("");
        setPincodeInfo(null);
        setMessage("");

        const response = await API.get(`/products/${id}`);
        const loadedProduct = response.data.product;
        setProduct(loadedProduct);
        setActiveImage(loadedProduct.image || loadedProduct.images?.[0] || "");
        const defaults = {};
        (loadedProduct.variants || []).forEach((v) => {
          if (v.options?.[0]) defaults[v.name] = v.options[0];
        });
        setSelectedVariants(defaults);
        addRecentlyViewed(loadedProduct);

        const savedPin = getDeliveryPincode();
        if (savedPin && /^\d{6}$/.test(savedPin)) {
          setPincode(savedPin);
          runPincodeLookup(savedPin);
        }

        const [reviewResult, productsResult, questionResult, policyResult, recommendationResult, couponsResult] =
          await Promise.allSettled([
            API.get(`/reviews/${id}`),
            API.get("/products"),
            API.get(`/questions/${id}`),
            API.get("/return-policies"),
            sessionStorage.getItem("token")
              ? API.get("/products/recommendations", { params: { productId: id } }).catch(() => null)
              : Promise.resolve(null),
            API.get("/orders/coupons/available"),
          ]);

        if (reviewResult.status === "fulfilled") setReviews(reviewResult.value.data.reviews || []);
        if (questionResult.status === "fulfilled") setQuestions(questionResult.value.data.questions || []);
        if (couponsResult.status === "fulfilled") setAvailableCoupons(couponsResult.value.data.coupons || []);
        if (policyResult.status === "fulfilled") {
          const policies = policyResult.value.data.policies || [];
          const cat = String(loadedProduct.category || "").trim().toLowerCase();
          const matched =
            policies.find((p) => String(p.category || "").trim().toLowerCase() === cat) ||
            policies.find((p) => String(p.category || "").trim().toLowerCase() === "default");
          if (matched) setReturnWindowDays(matched.active ? matched.returnWindowDays : 0);
        }

        const fallbackProducts = productsResult.status === "fulfilled" ? productsResult.value.data.products || [] : [];
        const recommendationResponse = recommendationResult.status === "fulfilled" ? recommendationResult.value : null;
        const relatedProducts =
          recommendationResponse?.data?.products?.slice(0, 4) ||
          fallbackProducts.filter((item) => item._id !== id && item.category === loadedProduct.category).slice(0, 4);
        setRecommendations(relatedProducts);
        const initialBundle = {};
        relatedProducts.slice(0, 2).forEach((rp) => {
          if (Number(rp.stock) > 0) initialBundle[rp._id] = true;
        });
        setBundleChecked(initialBundle);

        if (sessionStorage.getItem("token")) {
          const [eligibilityResult, wishlistResult] = await Promise.allSettled([
            API.get(`/reviews/${id}/eligibility`),
            API.get("/wishlist"),
          ]);
          if (eligibilityResult.status === "fulfilled") setCanReview(eligibilityResult.value.data.eligible);
          if (wishlistResult.status === "fulfilled") {
            const wishlist = wishlistResult.value.data;
            setIsSaved(wishlist.products.some((item) => item._id === id));
            const alert = wishlist.priceAlerts?.find((item) => item.product === id || item.product?._id === id);
            if (alert?.targetPrice) setTargetPrice(String(alert.targetPrice));
          }
        }
      } catch (err) {
        console.error("Product Details Error:", err);
        setError(err.response?.data?.message || "Unable to load product details.");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [id]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    return [...new Set([product.image, ...(product.images || [])].filter(Boolean))];
  }, [product]);

  const selectedVariantLabel = useMemo(() => {
    if (!product?.variants?.length) return "";
    return product.variants
      .map((v) => {
        const chosen = selectedVariants[v.name] || v.options?.[0];
        return chosen ? `${v.name}: ${chosen}` : "";
      })
      .filter(Boolean)
      .join(" · ");
  }, [product, selectedVariants]);

  const sortedReviews = useMemo(() => {
    const filtered = starFilter ? reviews.filter((r) => r.rating === starFilter) : reviews;
    const list = [...filtered];
    if (reviewSort === "highest") list.sort((a, b) => b.rating - a.rating);
    if (reviewSort === "lowest") list.sort((a, b) => a.rating - b.rating);
    if (reviewSort === "helpful") list.sort((a, b) => (b.helpfulVotes?.length || 0) - (a.helpfulVotes?.length || 0));
    return list;
  }, [reviews, reviewSort, starFilter]);

  const ratingBreakdown = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      if (counts[r.rating] !== undefined) counts[r.rating] += 1;
    });
    return counts;
  }, [reviews]);

  const toggleSaved = async () => {
    if (!sessionStorage.getItem("token")) {
      setMessage("Log in to use wishlist and price alerts.");
      return;
    }
    try {
      const { data } = await API.put(`/wishlist/${id}`);
      setIsSaved(data.saved);
    } catch {
      setMessage("Could not update your wishlist.");
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage("Product link copied to clipboard.");
    } catch {
      setMessage("Copy the page URL from your browser address bar to share.");
    }
  };

  const handleCompare = () => {
    const res = toggleCompareId(id);
    if (res.error) setMessage(res.error);
    else setMessage(res.ids.includes(id) ? "Added to comparison bar." : "Removed from comparison bar.");
  };

  const checkPincode = (event) => {
    event.preventDefault();
    runPincodeLookup(pincode);
  };

  const savePriceAlert = async (event) => {
    event.preventDefault();
    try {
      await API.put(`/wishlist/alerts/${id}`, { targetPrice });
      setMessage("Price alert saved. You’ll see an alert here when the price reaches your target.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Could not save price alert.");
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    try {
      const { data } = await API.post(`/reviews/${id}`, {
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      setReviews((current) => [data.review, ...current.filter((review) => review.user?._id !== data.review.user?._id)]);
      setReviewMessage(data.message);
      setCanReview(false);
      setReviewComment("");
      setReviewTitle("");
    } catch (err) {
      setReviewMessage(err.response?.data?.message || "Unable to submit your review.");
    }
  };

  const voteHelpful = async (reviewId) => {
    if (!sessionStorage.getItem("token")) {
      setReviewMessage("Log in to mark a review helpful.");
      return;
    }
    try {
      const { data } = await API.post(`/reviews/${reviewId}/helpful`);
      setReviews((curr) =>
        curr.map((r) => (r._id === reviewId ? { ...r, helpfulVotes: data.helpfulVotes } : r))
      );
    } catch {
      // Ignore transient vote failure
    }
  };

  const deleteOwnReview = async (reviewId) => {
    try {
      await API.delete(`/reviews/${reviewId}`);
      setReviews((curr) => curr.filter((r) => r._id !== reviewId));
      setCanReview(true);
      setReviewMessage("Your review was deleted.");
    } catch (err) {
      setReviewMessage(err.response?.data?.message || "Could not delete review.");
    }
  };

  const submitQuestion = async (event) => {
    event.preventDefault();
    if (!sessionStorage.getItem("token")) {
      setQuestionMessage("Please log in to ask a question.");
      return;
    }
    try {
      const { data } = await API.post(`/questions/${id}`, { question: questionText });
      setQuestions((curr) => [data.question, ...curr]);
      setQuestionText("");
      setQuestionMessage(data.message);
    } catch (err) {
      setQuestionMessage(err.response?.data?.message || "Could not post your question.");
    }
  };

  const submitAnswer = async (questionId) => {
    const answer = (answerDrafts[questionId] || "").trim();
    if (!answer) return;
    try {
      const { data } = await API.put(`/questions/${questionId}/answer`, { answer });
      setQuestions((curr) => curr.map((q) => (q._id === questionId ? data.question : q)));
      setAnswerDrafts((curr) => ({ ...curr, [questionId]: "" }));
    } catch (err) {
      setQuestionMessage(err.response?.data?.message || "Could not save answer.");
    }
  };

  const addToCart = () => {
    if (!product || product.stock < 1) {
      setMessage("This product is currently out of stock.");
      return false;
    }
    const result = addProductToCart(product, quantity, selectedVariantLabel);
    setMessage(result.message);
    return result.ok;
  };

  const addBundleToCart = () => {
    if (!product || Number(product.stock) < 1) {
      setMessage("This product is currently out of stock.");
      return;
    }
    let count = 0;
    const resMain = addProductToCart(product, 1, selectedVariantLabel);
    if (resMain.ok) count += 1;
    recommendations.slice(0, 2).forEach((item) => {
      if (bundleChecked[item._id] && Number(item.stock) > 0) {
        const defaultVar = (item.variants || [])
          .map((v) => (v.options?.[0] ? `${v.name}: ${v.options[0]}` : ""))
          .filter(Boolean)
          .join(" · ");
        if (addProductToCart(item, 1, defaultVar).ok) count += 1;
      }
    });
    setMessage(count > 1 ? `Added bundle (${count} items) to your cart.` : resMain.message);
  };

  const copyCouponCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setMessage(`Coupon code ${code} copied! Apply it in Cart or Checkout.`);
    } catch {
      setMessage(`Use coupon code ${code} at checkout.`);
    }
  };

  const buyNow = () => {
    if (addToCart()) navigate("/checkout");
  };

  if (loading) {
    return (
      <div className="details-page">
        <Navbar />
        <div className="details-loading">Loading product details...</div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="details-page">
        <Navbar />
        <div className="details-error">
          <h2>{error || "Product not found"}</h2>
          <Link to="/">Back to Store</Link>
        </div>
      </div>
    );
  }

  const discount =
    Number(product.originalPrice) > Number(product.price)
      ? Math.round(((Number(product.originalPrice) - Number(product.price)) / Number(product.originalPrice)) * 100)
      : 0;

  const canAnswerQuestions =
    currentUser?.role === "admin" ||
    (currentUser?.role === "seller" && product.seller?._id === currentUser?.id);

  return (
    <div className="details-page">
      <Navbar />

      <div className="details-breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to={`/?category=${encodeURIComponent(product.category)}#catalog`}>{product.category}</Link>
        <span>/</span>
        <strong>{product.name}</strong>
      </div>

      <main className="details-container">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} />
          Back to Products
        </Link>

        <div className="details-layout">
          <div className="details-media-col">
            <div className="details-image-section">
              <span className="details-image-badge">{product.category}</span>

              <img
                src={activeImage || product.image || "/product-placeholder.svg"}
                alt={product.name}
                className="details-main-image"
                loading="eager"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = "/product-placeholder.svg";
                }}
              />
            </div>

            {galleryImages.length > 1 && (
              <div className="details-thumbnails" aria-label="Product gallery">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    type="button"
                    key={`${imgUrl}-${idx}`}
                    className={activeImage === imgUrl ? "active" : ""}
                    onClick={() => setActiveImage(imgUrl)}
                  >
                    <img src={imgUrl} alt={`${product.name} view ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="details-info">
            <span className="details-category">
              {product.brand ? `${product.brand} · ${product.category}` : product.category}
            </span>

            <p className="details-seller">
              Sold by{" "}
              {product.seller?._id ? (
                <Link to={`/seller-store/${product.seller._id}`}>
                  <strong>{product.seller.name || "Seller"}</strong>
                </Link>
              ) : (
                <strong>CodeAlpha Store</strong>
              )}
              {product.sku ? ` · SKU ${product.sku}` : ""}
            </p>

            <h1>{product.name}</h1>

            <div className="details-rating">
              <Star size={18} fill="#f59e0b" color="#f59e0b" />
              <strong>{product.rating || 0}</strong>
              <span> / 5 ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})</span>
            </div>

            <div className="details-price-row">
              <div className="details-price">{formatPrice(product.price)}</div>
              {discount > 0 && (
                <>
                  <span className="details-mrp">{formatPrice(product.originalPrice)}</span>
                  <span className="details-discount-pill">{discount}% OFF</span>
                </>
              )}
            </div>

            <div className="details-extra-actions">
              <button type="button" onClick={toggleSaved}>
                <Heart size={17} fill={isSaved ? "currentColor" : "none"} />{" "}
                {isSaved ? "Saved to wishlist" : "Save to wishlist"}
              </button>
              <button type="button" onClick={handleCompare}>
                <Scale size={16} /> {isCompared ? "In compare" : "Compare"}
              </button>
              <button type="button" onClick={handleShare}>
                <Share2 size={16} /> Share
              </button>
              <form onSubmit={savePriceAlert}>
                <label htmlFor="target-price">Alert me at ₹</label>
                <input
                  id="target-price"
                  type="number"
                  min="1"
                  value={targetPrice}
                  onChange={(event) => setTargetPrice(event.target.value)}
                  placeholder="Target price"
                  required
                />
                <button type="submit">Set alert</button>
              </form>
            </div>

            <div className={product.stock > 0 ? "details-stock available" : "details-stock unavailable"}>
              <CheckCircle size={17} />
              {product.stock > 0 ? `In Stock (${product.stock} available)` : "Out of Stock"}
            </div>

            <div className="details-divider"></div>

            <h3>Product Description</h3>
            <p className="details-description">{product.description}</p>

            {product.highlights?.length > 0 && (
              <ul className="details-highlights">
                {product.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}

            {product.variants?.length > 0 && (
              <div className="details-variants">
                {product.variants.map((variant) => (
                  <div key={variant.name} className="details-variant-group">
                    <label>{variant.name}</label>
                    <div className="details-variant-options">
                      {variant.options.map((opt) => {
                        const label = `${variant.name}: ${opt}`;
                        return (
                          <button
                            type="button"
                            key={opt}
                            className={selectedVariant === label ? "active" : ""}
                            onClick={() => setSelectedVariant(label)}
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

            <div className="quantity-section">
              <label>Quantity</label>
              <div className="quantity-selector">
                <button
                  type="button"
                  onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus size={17} />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((prev) => Math.min(product.stock, prev + 1))}
                  disabled={quantity >= product.stock}
                  aria-label="Increase quantity"
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>

            <div className="details-buttons">
              <button className="add-cart-button" onClick={addToCart} disabled={product.stock < 1}>
                <ShoppingCart size={19} />
                Add to Cart
              </button>

              <button className="buy-now-button" onClick={buyNow} disabled={product.stock < 1}>
                Buy Now
              </button>
            </div>

            {message && <p className="cart-message">{message}</p>}

            <form className="details-pincode-box" onSubmit={checkPincode}>
              <label htmlFor="delivery-pincode"><MapPin size={15} /> Check delivery availability</label>
              <div>
                <input
                  id="delivery-pincode"
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                />
                <button type="submit">Check</button>
              </div>
              {pincodeInfo && (
                <small className={pincodeInfo.valid ? "ok" : "err"}>{pincodeInfo.text}</small>
              )}
            </form>

            <div className="details-services">
              <div>
                <Truck size={21} />
                <span>Free Standard Shipping</span>
              </div>
              <div>
                <ShieldCheck size={21} />
                <span>Verified Checkout</span>
              </div>
              <div>
                <RefreshCcw size={21} />
                <span>{returnWindowDays > 0 ? `${returnWindowDays}-Day Return Policy` : "Final Sale"}</span>
              </div>
            </div>
          </div>
        </div>

        {product.specifications?.length > 0 && (
          <section className="details-specs">
            <h2>Specifications</h2>
            <table>
              <tbody>
                {product.specifications.map((spec, idx) => (
                  <tr key={`${spec.key}-${idx}`}>
                    <th>{spec.key}</th>
                    <td>{spec.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="customer-reviews" aria-labelledby="reviews-heading">
          <div className="reviews-header-row">
            <h2 id="reviews-heading">Customer reviews ({reviews.length})</h2>
            <select value={reviewSort} onChange={(e) => setReviewSort(e.target.value)} aria-label="Sort reviews">
              <option value="newest">Most recent</option>
              <option value="helpful">Most helpful</option>
              <option value="highest">Highest rating</option>
              <option value="lowest">Lowest rating</option>
            </select>
          </div>

          {reviews.length > 0 && (
            <div className="rating-breakdown">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = ratingBreakdown[star];
                const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
                return (
                  <div key={star} className="rating-bar-row">
                    <span>{star}★</span>
                    <div className="rating-bar-track"><div style={{ width: `${pct}%` }} /></div>
                    <small>{count}</small>
                  </div>
                );
              })}
            </div>
          )}

          {canReview && (
            <form className="review-form" onSubmit={submitReview}>
              <label>
                Your rating
                <select value={reviewRating} onChange={(event) => setReviewRating(Number(event.target.value))}>
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>{rating} stars</option>
                  ))}
                </select>
              </label>
              <label>
                Review title
                <input
                  maxLength="100"
                  value={reviewTitle}
                  onChange={(event) => setReviewTitle(event.target.value)}
                  placeholder="Summarize your experience"
                />
              </label>
              <label>
                Your review
                <textarea
                  minLength="5"
                  maxLength="1200"
                  value={reviewComment}
                  onChange={(event) => setReviewComment(event.target.value)}
                  placeholder="What did you think of this product?"
                  required
                />
              </label>
              <button type="submit">Submit verified review</button>
            </form>
          )}
          {reviewMessage && <p role="status">{reviewMessage}</p>}
          {sortedReviews.length ? (
            <div className="review-list">
              {sortedReviews.map((review) => {
                const isMine = currentUser && review.user?._id === currentUser.id;
                const voted = currentUser && (review.helpfulVotes || []).includes(currentUser.id);
                return (
                  <article key={review._id}>
                    <div>
                      <strong>{review.user?.name || "Customer"}</strong>
                      <span>
                        {"★".repeat(review.rating)}
                        {"☆".repeat(5 - review.rating)} · Verified purchase
                      </span>
                    </div>
                    {review.title && <h3>{review.title}</h3>}
                    <p>{review.comment}</p>
                    <div className="review-actions-row">
                      <button type="button" className={voted ? "voted" : ""} onClick={() => voteHelpful(review._id)}>
                        <ThumbsUp size={14} /> Helpful ({review.helpfulVotes?.length || 0})
                      </button>
                      {isMine && (
                        <button type="button" className="delete-own" onClick={() => deleteOwnReview(review._id)}>
                          <Trash2 size={14} /> Delete my review
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p>No reviews yet. Delivered customers can leave the first review.</p>
          )}
        </section>

        <section className="product-qa-section" aria-labelledby="qa-heading">
          <h2 id="qa-heading"><MessageCircleQuestion size={20} /> Questions &amp; Answers ({questions.length})</h2>
          <form className="qa-ask-form" onSubmit={submitQuestion}>
            <input
              type="text"
              minLength={5}
              maxLength={500}
              required
              placeholder="Have a question about this product? Ask the seller..."
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
            />
            <button type="submit">Ask question</button>
          </form>
          {questionMessage && <p className="qa-feedback" role="status">{questionMessage}</p>}
          {questions.length ? (
            <div className="qa-list">
              {questions.map((item) => (
                <article key={item._id} className="qa-item">
                  <p className="qa-q"><strong>Q:</strong> {item.question} <small>— {item.user?.name || "Shopper"}</small></p>
                  {item.answer ? (
                    <p className="qa-a">
                      <strong>A:</strong> {item.answer}{" "}
                      <small>— {item.answeredBy?.name || "Seller"} ({item.answeredBy?.role || "seller"})</small>
                    </p>
                  ) : (
                    <small className="qa-pending">Waiting for seller answer</small>
                  )}
                  {canAnswerQuestions && (
                    <div className="qa-answer-box">
                      <input
                        type="text"
                        placeholder={item.answer ? "Update answer..." : "Write your answer..."}
                        value={answerDrafts[item._id] ?? ""}
                        onChange={(e) => setAnswerDrafts((curr) => ({ ...curr, [item._id]: e.target.value }))}
                      />
                      <button type="button" onClick={() => submitAnswer(item._id)}>
                        {item.answer ? "Update" : "Reply"}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="qa-empty">No questions yet. Be the first to ask about sizing, warranty, or specs!</p>
          )}
        </section>

        {recommendations.length > 0 && (
          <section className="details-recommendations">
            <h2>You may also like</h2>
            <div>
              {recommendations.map((item) => (
                <Link key={item._id} to={`/product/${item._id}`}>
                  <img src={item.image || "/product-placeholder.svg"} alt="" />
                  <strong>{item.name}</strong>
                  <span>{formatPrice(item.price)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="details-footer">© {CURRENT_YEAR} CodeAlpha Store. All rights reserved.</footer>
    </div>
  );
}

export default ProductDetails;
