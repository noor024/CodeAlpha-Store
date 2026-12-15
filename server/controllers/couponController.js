import Coupon from "../models/Coupon.js";
import { recordAdminAction } from "../services/auditService.js";

export const listCoupons = async (_req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 });
  res.json({ coupons });
};

export const saveCoupon = async (req, res) => {
  try {
    const { code, type, value, maximumDiscount = 0, minimumSubtotal = 0, expiresAt = null, active = true } = req.body;
    const normalizedCode = String(code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(normalizedCode)) return res.status(400).json({ message: "Coupon code must be 3–24 letters, numbers, hyphens or underscores." });
    if (!["flat", "percent"].includes(type) || !Number.isFinite(Number(value)) || Number(value) <= 0 || (type === "percent" && Number(value) > 100)) return res.status(400).json({ message: "Enter a valid discount type and value." });
    const coupon = await Coupon.findOneAndUpdate(
      { code: normalizedCode },
      { $set: { type, value: Number(value), maximumDiscount: Number(maximumDiscount) || 0, minimumSubtotal: Number(minimumSubtotal) || 0, expiresAt: expiresAt || null, active: Boolean(active) } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    await recordAdminAction({ actor: req.user.id, action: "coupon.saved", targetType: "coupon", targetId: coupon.id, summary: `Saved ${coupon.code} coupon (${coupon.active ? "active" : "paused"}).` });
    res.status(200).json({ coupon, message: "Coupon saved." });
  } catch (error) { res.status(400).json({ message: error.code === 11000 ? "That coupon code already exists." : error.message }); }
};

export const deleteCoupon = async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) return res.status(404).json({ message: "Coupon not found." });
  await recordAdminAction({ actor: req.user.id, action: "coupon.deleted", targetType: "coupon", targetId: coupon.id, summary: `Deleted ${coupon.code} coupon.` });
  res.json({ message: "Coupon deleted." });
};
