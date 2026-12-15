import mongoose from "mongoose";

const paymentAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  gatewayOrderId: { type: String, required: true, unique: true },
  amountPaise: { type: Number, required: true },
  currency: { type: String, default: "INR" },
  customer: { type: mongoose.Schema.Types.Mixed, required: true },
  items: [{ productId: String, quantity: Number, variant: { type: String, default: "" } }],
  couponCode: { type: String, default: "" },
  shippingMethod: { type: String, enum: ["Standard", "Express"], default: "Standard" },
  orderNote: { type: String, default: "" },
  giftWrap: { type: Boolean, default: false },
  coinsToRedeem: { type: Number, default: 0 },
  useWallet: { type: Boolean, default: false },
  gstDetails: { type: mongoose.Schema.Types.Mixed, default: null },
  isSandbox: { type: Boolean, default: false },
  channel: { type: String, default: "Razorpay" },
  status: { type: String, enum: ["created", "processing", "paid", "failed"], default: "created" },
  paymentId: String,
  orderIds: [String],
}, { timestamps: true });

export default mongoose.model("PaymentAttempt", paymentAttemptSchema);
