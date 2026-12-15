
import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    customer: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, default: "" },
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },

    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        name: { type: String, required: true },
        category: { type: String, default: "" },
        price: { type: Number, required: true },
        quantity: { type: Number, required: true, min: 1 },
        variant: { type: String, default: "" },
        image: { type: String, default: "" },
      },
    ],

    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    couponCode: { type: String, default: "" },
    coinsRedeemed: { type: Number, default: 0 },
    coinsAwarded: { type: Number, default: 0 },
    walletUsed: { type: Number, default: 0 },
    giftWrap: { type: Boolean, default: false },
    giftWrapFee: { type: Number, default: 0 },
    gstDetails: {
      companyName: { type: String, default: "" },
      gstin: { type: String, default: "" },
    },
    shipping: { type: Number, default: 0 },
    shippingMethod: { type: String, enum: ["Standard", "Express"], default: "Standard" },
    orderNote: { type: String, default: "", maxlength: 300 },
    total: { type: Number, required: true },
    tracking: {
      carrier: { type: String, default: "" },
      trackingNumber: { type: String, default: "" },
      updatedAt: { type: Date, default: null },
    },
    estimatedDelivery: { type: Date, default: null },
    cancellationReason: { type: String, default: "" },
    cancelledAt: { type: Date, default: null },

    paymentMethod: {
      type: String,
      default: "Cash on Delivery",
    },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed", "Refunded"],
      default: "Pending",
    },
    paymentId: { type: String, default: "" },
    returnRequest: {
      status: { type: String, enum: ["None", "Requested", "Approved", "Rejected", "Refunded"], default: "None" },
      resolutionType: { type: String, enum: ["Refund", "Replacement"], default: "Refund" },
      reason: { type: String, default: "" },
      requestedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
      adminNote: { type: String, default: "" },
      pickupStatus: { type: String, enum: ["Not requested", "Awaiting pickup", "Scheduled", "Picked up", "Received", "Inspected"], default: "Not requested" },
      pickupScheduledAt: { type: Date, default: null },
      carrier: { type: String, default: "" },
      trackingNumber: { type: String, default: "" },
      timeline: [{ status: String, message: String, createdAt: { type: Date, default: Date.now } }],
    },
    deliveredAt: { type: Date, default: null },
    notifications: [{ type: { type: String, default: "order" }, title: String, message: String, createdAt: { type: Date, default: Date.now }, readAt: { type: Date, default: null } }],

    inventoryManaged: { type: Boolean, default: false },
    inventoryReserved: { type: Boolean, default: false },

    status: {
      type: String,
      enum: ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"],
      default: "Placed",
    },
  },
  { timestamps: true }
);

const Order = mongoose.model("Order", orderSchema);

export default Order;
