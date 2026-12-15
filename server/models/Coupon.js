import mongoose from "mongoose";

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, enum: ["percent", "flat"], required: true },
  value: { type: Number, min: 0, required: true },
  maximumDiscount: { type: Number, min: 0, default: 0 },
  minimumSubtotal: { type: Number, min: 0, default: 0 },
  expiresAt: { type: Date, default: null },
  active: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model("Coupon", couponSchema);
