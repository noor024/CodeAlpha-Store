const RECENT_KEY = "store:recentlyViewed";
const COMPARE_KEY = "store:compareIds";
const THEME_KEY = "store:theme";
const COUPON_KEY = "store:appliedCoupon";
const PINCODE_KEY = "store:deliveryPincode";
const SEARCH_HISTORY_KEY = "store:recentSearches";
const SAVED_FOR_LATER_KEY = "store:savedForLater";

export const getRecentlyViewed = () => {
  try {
    const items = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
};

export const addRecentlyViewed = (product) => {
  if (!product?._id) return;
  try {
    const entry = {
      _id: product._id,
      name: product.name,
      price: product.price,
      originalPrice: product.originalPrice || 0,
      image: product.image || "",
      category: product.category || "",
      brand: product.brand || "",
      rating: product.rating || 0,
      stock: product.stock ?? 0,
    };
    const next = [entry, ...getRecentlyViewed().filter((item) => item._id !== product._id)].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
};

export const getCompareIds = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(COMPARE_KEY) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
};

export const toggleCompareId = (productId) => {
  const current = getCompareIds();
  let next;
  let error = "";
  if (current.includes(productId)) {
    next = current.filter((id) => id !== productId);
  } else if (current.length >= 4) {
    next = current;
    error = "You can compare up to 4 products at a time.";
  } else {
    next = [...current, productId];
  }
  localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("compareChanged"));
  return { ids: next, error };
};

export const clearCompareIds = () => {
  localStorage.removeItem(COMPARE_KEY);
  window.dispatchEvent(new Event("compareChanged"));
};

export const getTheme = () => {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

export const applyTheme = (theme = getTheme()) => {
  document.documentElement.setAttribute("data-theme", theme);
  return theme;
};

export const toggleTheme = () => {
  const next = getTheme() === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
  window.dispatchEvent(new Event("themeChanged"));
  return next;
};

export const getSavedCoupon = () => {
  try {
    return JSON.parse(sessionStorage.getItem(COUPON_KEY) || "null");
  } catch {
    return null;
  }
};

export const saveAppliedCoupon = (coupon) => {
  if (!coupon) {
    sessionStorage.removeItem(COUPON_KEY);
  } else {
    sessionStorage.setItem(COUPON_KEY, JSON.stringify(coupon));
  }
};

export const getDeliveryPincode = () => {
  try {
    return localStorage.getItem(PINCODE_KEY) || "";
  } catch {
    return "";
  }
};

export const setDeliveryPincode = (pincode) => {
  const clean = String(pincode || "").trim();
  if (/^\d{6}$/.test(clean)) {
    localStorage.setItem(PINCODE_KEY, clean);
  } else if (!clean) {
    localStorage.removeItem(PINCODE_KEY);
  }
  window.dispatchEvent(new Event("pincodeChanged"));
  return clean;
};

export const getRecentSearches = () => {
  try {
    const list = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const addRecentSearch = (term) => {
  const clean = String(term || "").trim();
  if (!clean) return getRecentSearches();
  const next = [clean, ...getRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
};

export const clearRecentSearches = () => {
  localStorage.removeItem(SEARCH_HISTORY_KEY);
  return [];
};

export const getSavedForLater = () => {
  try {
    const items = JSON.parse(localStorage.getItem(SAVED_FOR_LATER_KEY) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
};

export const saveSavedForLater = (items) => {
  const safe = Array.isArray(items) ? items : [];
  try {
    localStorage.setItem(SAVED_FOR_LATER_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors.
  }
  window.dispatchEvent(new Event("savedForLaterChanged"));
  return safe;
};
