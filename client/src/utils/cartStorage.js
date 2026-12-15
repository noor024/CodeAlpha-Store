import { getAuthUser } from "./authStorage";

const getCartKey = () => {
  const user = getAuthUser();
  const userId = user?.id || user?._id;
  if (userId) return `cart:${userId}`;

  let guestId = sessionStorage.getItem("guestCartId");
  if (!guestId) {
    guestId =
      globalThis.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem("guestCartId", guestId);
  }
  return `cart:guest:${guestId}`;
};

export const getCartItemKey = (item) =>
  `${item._id}::${item.selectedVariant || ""}`;

export const getCart = () => {
  const key = getCartKey();
  let savedCart = localStorage.getItem(key);

  if (!savedCart) {
    savedCart = localStorage.getItem("cart");
    if (savedCart) {
      localStorage.setItem(key, savedCart);
      localStorage.removeItem("cart");
    }
  }

  if (!savedCart && sessionStorage.getItem("guestCartId")) {
    const legacyGuestCart = localStorage.getItem("cart:guest");
    if (legacyGuestCart) {
      savedCart = legacyGuestCart;
      localStorage.setItem(key, savedCart);
      localStorage.removeItem("cart:guest");
    }
  }

  try {
    const cart = JSON.parse(savedCart || "[]");
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
};

export const saveCart = (cart) => {
  const safeCart = Array.isArray(cart) ? cart : [];
  localStorage.setItem(getCartKey(), JSON.stringify(safeCart));
  window.dispatchEvent(new Event("cartChanged"));
  return safeCart;
};

export const addProductToCart = (product, quantity = 1, selectedVariant = "") => {
  const cart = getCart();
  const variant = String(selectedVariant || "").trim();
  const targetKey = `${product._id}::${variant}`;
  const existingItem = cart.find((item) => getCartItemKey(item) === targetKey);

  if (Number(product.stock) < 1) {
    return { ok: false, message: `${product.name} is currently out of stock.` };
  }

  if (existingItem) {
    if (Number(existingItem.quantity) + quantity > Number(product.stock)) {
      return {
        ok: false,
        message: `You have reached the available stock for ${product.name}.`,
      };
    }
    existingItem.quantity += quantity;
  } else {
    cart.push({
      ...product,
      selectedVariant: variant,
      quantity,
    });
  }

  saveCart(cart);
  return { ok: true, message: `${product.name} added to your cart.` };
};

export const getCartItemCount = () =>
  getCart().reduce((sum, item) => sum + Number(item.quantity || 0), 0);
