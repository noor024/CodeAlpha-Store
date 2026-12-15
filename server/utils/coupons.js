import Coupon from "../models/Coupon.js";

export const seedDefaultCoupons = async () => {
  const defaults = [
    { code: "WELCOME10", type: "percent", value: 10, maximumDiscount: 500, minimumSubtotal: 999, active: true },
    { code: "FLAT200", type: "flat", value: 200, maximumDiscount: 0, minimumSubtotal: 1999, active: true },
  ];
  await Promise.all(defaults.map((coupon) => Coupon.updateOne({ code: coupon.code }, { $setOnInsert: coupon }, { upsert: true })));
};

export const calculateCoupon = async (code, subtotal) => {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return { code: "", discount: 0 };
  const coupon = await Coupon.findOne({ code: normalized });
  if (!coupon || !coupon.active) { const error = new Error("That coupon code is not active or valid."); error.statusCode = 400; throw error; }
  if (coupon.expiresAt && coupon.expiresAt.getTime() + 24 * 60 * 60 * 1000 < Date.now()) { const error = new Error("That coupon has expired."); error.statusCode = 400; throw error; }
  if (subtotal < coupon.minimumSubtotal) { const error = new Error(`Add items worth ₹${coupon.minimumSubtotal.toLocaleString("en-IN")} to use ${normalized}.`); error.statusCode = 400; throw error; }
  let discount = coupon.type === "percent" ? subtotal * coupon.value / 100 : coupon.value;
  if (coupon.maximumDiscount > 0) discount = Math.min(discount, coupon.maximumDiscount);
  discount = Math.round(Math.min(discount, subtotal));
  return { code: normalized, discount };
};

export const validateCoupon = async (req, res) => {
  try {
    const subtotal = Number(req.body.subtotal);
    if (!Number.isFinite(subtotal) || subtotal < 0) return res.status(400).json({ message: "Invalid order subtotal." });
    res.json(await calculateCoupon(req.body.code, subtotal));
  } catch (error) { res.status(error.statusCode || 500).json({ message: error.message }); }
};
