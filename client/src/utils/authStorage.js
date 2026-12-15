const TOKEN_KEY = "token";
const USER_KEY = "user";

export const initializeAuthSession = () => {
  const sessionToken = sessionStorage.getItem(TOKEN_KEY);
  const legacyToken = localStorage.getItem(TOKEN_KEY);

  // Move an existing login into this tab before removing the shared legacy keys.
  if (!sessionToken && legacyToken) {
    sessionStorage.setItem(TOKEN_KEY, legacyToken);
    const legacyUser = localStorage.getItem(USER_KEY);

    if (legacyUser) {
      sessionStorage.setItem(USER_KEY, legacyUser);
    }
  }

  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

export const getAuthToken = () => sessionStorage.getItem(TOKEN_KEY);

export const getAuthUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
};

export const saveAuthSession = ({ token, user }) => {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));

  const userId = user?.id || user?._id;
  if (userId) {
    const guestId = sessionStorage.getItem("guestCartId");
    const guestKey = guestId ? `cart:guest:${guestId}` : "cart:guest";
    const guestCart = localStorage.getItem(guestKey);

    if (guestCart) {
      try {
        const existingCart = JSON.parse(localStorage.getItem(`cart:${userId}`) || "[]");
        const incomingCart = JSON.parse(guestCart);
        const mergedCart = Array.isArray(existingCart) ? [...existingCart] : [];

        if (Array.isArray(incomingCart)) {
          incomingCart.forEach((item) => {
            const existingItem = mergedCart.find(
              (entry) =>
                entry._id === item._id &&
                (entry.selectedVariant || "") === (item.selectedVariant || "")
            );
            if (existingItem) {
              existingItem.quantity = Math.min(
                Number(existingItem.stock) || Number.MAX_SAFE_INTEGER,
                Number(existingItem.quantity || 0) + Number(item.quantity || 0)
              );
            } else {
              mergedCart.push(item);
            }
          });
        }

        localStorage.setItem(`cart:${userId}`, JSON.stringify(mergedCart));
        localStorage.removeItem(guestKey);
        sessionStorage.removeItem("guestCartId");
      } catch {
        // Preserve login even if an old cart entry is malformed.
      }
    }
  }
};

export const clearAuthSession = () => {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
};
