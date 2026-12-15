import crypto from "node:crypto";
import PaymentAttempt from "../models/PaymentAttempt.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { placeOrders } from "./orderController.js";
import { credentials, razorpayRequest } from "../services/razorpayService.js";
import { computeCheckoutQuote, validateCustomerAndItems } from "../utils/checkoutPricing.js";

export const getPaymentConfig = (_req, res) => {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const secret = process.env.RAZORPAY_KEY_SECRET || "";
  const enabled = /^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) && Boolean(secret.trim()) && !/(?:\.\.\.|your_|placeholder)/i.test(secret);
  res.json({ enabled, keyId: enabled ? keyId : "" });
};

export const createPaymentOrder = async (req, res) => {
  try {
    const {
      customer,
      items,
      couponCode = "",
      shippingMethod = "Standard",
      orderNote = "",
      giftWrap = false,
      coinsToRedeem = 0,
      useWallet = false,
      gstDetails = null,
    } = req.body;
    validateCustomerAndItems(customer, items);
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });

    const quote = await computeCheckoutQuote({
      user,
      items,
      couponCode,
      shippingMethod,
      giftWrap,
      coinsToRedeem,
      useWallet,
      gstDetails,
    });

    const amountPaise = quote.netPayablePaise;
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
      return res.status(400).json({
        message: "Remaining payable total must be at least ₹1 for online payment. Use CodeAlpha Wallet if covered in full.",
      });
    }

    const gatewayOrder = await razorpayRequest("/orders", "POST", {
      amount: amountPaise,
      currency: "INR",
      receipt: `ca_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    });

    const normalizedItems = [];
    for (const item of items) {
      normalizedItems.push({
        productId: String(item.productId),
        quantity: Number(item.quantity),
        variant: String(item.variant || "").trim().slice(0, 80),
      });
    }

    const attempt = await PaymentAttempt.create({
      user: req.user.id,
      gatewayOrderId: gatewayOrder.id,
      amountPaise,
      currency: "INR",
      customer,
      items: normalizedItems,
      couponCode: quote.coupon.code,
      shippingMethod: quote.chosenShipping,
      orderNote: String(orderNote || "").trim().slice(0, 300),
      giftWrap: quote.giftWrap,
      coinsToRedeem: quote.coinsRedeemed,
      useWallet: quote.walletUsed > 0,
      gstDetails: quote.gstDetails,
    });
    res.status(201).json({
      keyId: process.env.RAZORPAY_KEY_ID,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      razorpayOrderId: gatewayOrder.id,
      attemptId: attempt.id,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Unable to start online payment." });
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { attemptId, razorpay_payment_id: paymentId, razorpay_order_id: gatewayOrderId, razorpay_signature: signature } = req.body;
    const attempt = await PaymentAttempt.findOne({ _id: attemptId, user: req.user.id });
    if (!attempt) return res.status(404).json({ message: "Payment attempt not found." });
    if (attempt.status === "paid") {
      const orders = await Order.find({ orderId: { $in: attempt.orderIds } });
      return res.json({ success: true, orders });
    }
    if (attempt.status !== "created") return res.status(409).json({ message: "This payment attempt is already being processed or has been closed." });
    if (!paymentId || gatewayOrderId !== attempt.gatewayOrderId || !signature) return res.status(400).json({ message: "Payment details do not match this order." });
    const { secret } = credentials();
    const expected = crypto.createHmac("sha256", secret).update(`${attempt.gatewayOrderId}|${paymentId}`).digest();
    let supplied;
    try { supplied = Buffer.from(signature, "hex"); } catch { supplied = Buffer.alloc(0); }
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return res.status(400).json({ message: "Payment signature verification failed." });
    let payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`, "GET");
    if (payment.status === "authorized" && payment.order_id === attempt.gatewayOrderId) {
      payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/capture`, "POST", { amount: attempt.amountPaise, currency: attempt.currency });
    }
    if (payment.order_id !== attempt.gatewayOrderId || payment.status !== "captured" || payment.amount !== attempt.amountPaise || payment.currency !== attempt.currency) {
      return res.status(409).json({ message: "Payment is not captured or does not match the order amount." });
    }
    const claimedAttempt = await PaymentAttempt.findOneAndUpdate(
      { _id: attempt._id, status: "created" },
      { $set: { status: "processing" } },
      { new: true }
    );
    if (!claimedAttempt) return res.status(409).json({ message: "This payment attempt is already being processed." });
    attempt.status = "processing";
    let placed;
    try {
      placed = await placeOrders({
        userId: req.user.id,
        customer: attempt.customer,
        items: attempt.items,
        couponCode: attempt.couponCode,
        shippingMethod: attempt.shippingMethod || "Standard",
        orderNote: attempt.orderNote || "",
        giftWrap: Boolean(attempt.giftWrap),
        coinsToRedeem: Number(attempt.coinsToRedeem || 0),
        useWallet: Boolean(attempt.useWallet),
        gstDetails: attempt.gstDetails || null,
        paymentMethod: `Razorpay (${payment.method || "online"})`,
        paymentStatus: "Paid",
        expectedAmountPaise: attempt.amountPaise,
      });
    } catch (placementError) {
      try {
        await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/refund`, "POST", {});
        attempt.status = "failed";
        await attempt.save();
        return res.status(409).json({ message: `${placementError.message} The captured payment has been submitted for refund.` });
      } catch (refundError) {
        console.error("Captured payment refund failed:", refundError.message);
        return res.status(502).json({ message: "Payment was captured, but order placement and automatic refund need support attention. Contact support with payment ID " + paymentId });
      }
    }
    attempt.status = "paid";
    attempt.paymentId = paymentId;
    attempt.orderIds = placed.map((order) => order.orderId);
    await attempt.save();
    await Order.updateMany({ orderId: { $in: attempt.orderIds } }, { $set: { paymentId } });
    res.json({ success: true, orders: placed });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Unable to verify payment." });
  }
};
