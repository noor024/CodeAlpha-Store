import mongoose from "mongoose";
import Product from "../models/Product.js";
import { calculateCoupon } from "./coupons.js";

export const EXPRESS_SHIPPING_FEE = 99;
export const GIFT_WRAP_FEE = 49;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const sanitizeGstDetails = (gstDetails) => {
  if (!gstDetails || typeof gstDetails !== "object") {
    return { companyName: "", gstin: "" };
  }
  const companyName = String(gstDetails.companyName || "").trim().slice(0, 100);
  const gstin = String(gstDetails.gstin || "").trim().toUpperCase();
  if (!companyName && !gstin) return { companyName: "", gstin: "" };
  if (!companyName || !gstin) {
    const error = new Error("Enter both Company Name and 15-character GSTIN for a GST invoice.");
    error.statusCode = 400;
    throw error;
  }
  if (!GSTIN_REGEX.test(gstin)) {
    const error = new Error("Enter a valid 15-character Indian GSTIN (e.g. 22AAAAA0000A1Z5).");
    error.statusCode = 400;
    throw error;
  }
  return { companyName, gstin };
};

export const validateCustomerAndItems = (customer, items) => {
  if (!customer || !Array.isArray(items) || items.length === 0 || items.length > 50) {
    const error = new Error("Customer details and cart items are required.");
    error.statusCode = 400;
    throw error;
  }
  for (const field of ["fullName", "phone", "address", "city", "state", "pincode"]) {
    if (!customer[field]?.toString().trim()) {
      const error = new Error(`${field} is required.`);
      error.statusCode = 400;
      throw error;
    }
  }
  if (!/^[6-9]\d{9}$/.test(String(customer.phone)) || !/^\d{6}$/.test(String(customer.pincode))) {
    const error = new Error("Enter a valid mobile number and pincode.");
    error.statusCode = 400;
    throw error;
  }
};

export const computeCheckoutQuote = async ({
  user,
  items,
  couponCode = "",
  shippingMethod = "Standard",
  giftWrap = false,
  coinsToRedeem = 0,
  useWallet = false,
  gstDetails = null,
}) => {
  const cleanGst = sanitizeGstDetails(gstDetails);
  const chosenShipping = shippingMethod === "Express" ? "Express" : "Standard";
  const isPlusMember = user?.membershipTier === "CodeAlpha Plus";
  const shippingFee = chosenShipping === "Express" && !isPlusMember ? EXPRESS_SHIPPING_FEE : 0;
  const giftWrapFee = giftWrap ? GIFT_WRAP_FEE : 0;

  const sellerOrders = new Map();
  let subtotalPaise = 0;

  for (const item of items) {
    const qty = Number(item.quantity);
    if (!mongoose.Types.ObjectId.isValid(item.productId) || !Number.isInteger(qty) || qty < 1) {
      const error = new Error("Invalid product or quantity.");
      error.statusCode = 400;
      throw error;
    }
    const product = await Product.findById(item.productId);
    if (!product) {
      const error = new Error("A product in your cart was not found.");
      error.statusCode = 404;
      throw error;
    }
    if (qty > Number(product.stock)) {
      const error = new Error(`${product.name} does not have enough stock.`);
      error.statusCode = 409;
      throw error;
    }
    const sellerId = product.seller ? String(product.seller) : "store";
    if (!sellerOrders.has(sellerId)) {
      sellerOrders.set(sellerId, { seller: product.seller || null, items: [], subtotal: 0 });
    }
    const sellerOrder = sellerOrders.get(sellerId);
    sellerOrder.items.push({
      product: product._id,
      name: product.name,
      category: product.category || "",
      price: product.price,
      quantity: qty,
      variant: String(item.variant || "").trim().slice(0, 80),
      image: product.image || "",
    });
    sellerOrder.subtotal += Number(product.price) * qty;
    subtotalPaise += Math.round(Number(product.price) * 100) * qty;
  }

  const subtotal = [...sellerOrders.values()].reduce((sum, entry) => sum + entry.subtotal, 0);
  const coupon = await calculateCoupon(couponCode, subtotal);
  const discountPaise = Math.round(coupon.discount * 100);
  const shippingPaise = shippingFee * 100;
  const giftWrapPaise = giftWrapFee * 100;

  const afterCouponRupees = Math.max(0, subtotal - coupon.discount);
  const availableCoins = Math.max(0, Math.floor(Number(user?.rewardCoins || 0)));
  const maxRedeemableCoins = Math.min(availableCoins, Math.floor(afterCouponRupees * 0.2), 500);
  const requestedCoins = Math.max(0, Math.floor(Number(coinsToRedeem || 0)));
  const coinsRedeemed = Math.min(requestedCoins, maxRedeemableCoins);
  const coinsPaise = coinsRedeemed * 100;

  const invoiceTotalPaise = Math.max(
    0,
    subtotalPaise - discountPaise + shippingPaise + giftWrapPaise - coinsPaise
  );

  const walletAvailablePaise = Math.round(Math.max(0, Number(user?.walletBalance || 0)) * 100);
  const walletAppliedPaise = useWallet ? Math.min(walletAvailablePaise, invoiceTotalPaise) : 0;
  const walletUsed = Number((walletAppliedPaise / 100).toFixed(2));
  const netPayablePaise = invoiceTotalPaise - walletAppliedPaise;

  return {
    sellerOrders,
    subtotal,
    coupon,
    chosenShipping,
    isPlusMember,
    shippingFee,
    giftWrap: Boolean(giftWrap),
    giftWrapFee,
    coinsRedeemed,
    walletUsed,
    gstDetails: cleanGst,
    invoiceTotalPaise,
    netPayablePaise,
    netPayable: Number((netPayablePaise / 100).toFixed(2)),
  };
};

export const calculatePincodeEstimate = (pincode) => {
  const clean = String(pincode || "").trim();
  if (!/^\d{6}$/.test(clean)) return null;
  const firstDigit = Number(clean[0]);
  const isMetro = ["1", "4", "5", "6", "7"].includes(clean[0]);
  const stdDays = isMetro ? 4 : firstDigit >= 8 ? 6 : 5;
  const expDays = isMetro ? 1 : 2;
  const now = Date.now();
  return {
    pincode: clean,
    serviceable: true,
    codEligible: true,
    zone: isMetro ? "Metro / Express Hub" : "Standard National Zone",
    standardDays: stdDays,
    expressDays: expDays,
    standardDate: new Date(now + stdDays * 86400000).toISOString(),
    expressDate: new Date(now + expDays * 86400000).toISOString(),
  };
};
