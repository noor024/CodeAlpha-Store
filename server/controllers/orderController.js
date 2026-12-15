import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Coupon from "../models/Coupon.js";
import User from "../models/User.js";
import { refundPayment } from "../services/razorpayService.js";
import { emailStatusUpdate, sendEmail } from "../services/emailService.js";
import ReturnPolicy from "../models/ReturnPolicy.js";
import { recordAdminAction } from "../services/auditService.js";
import {
  calculatePincodeEstimate,
  computeCheckoutQuote,
  validateCustomerAndItems,
} from "../utils/checkoutPricing.js";

const addCustomerUpdate = (order, { type = "order", title, message, returnTimeline = false }) => {
  order.notifications.push({ type, title, message, createdAt: new Date() });
  if (returnTimeline) order.returnRequest.timeline.push({ status: title, message, createdAt: new Date() });
};

const changeInventory = async (items, direction) => {
  const changed = [];

  for (const item of items) {
    const filter = { _id: item.product };
    if (direction < 0) filter.stock = { $gte: item.quantity };

    const product = await Product.findOneAndUpdate(
      filter,
      { $inc: { stock: direction * item.quantity } },
      { new: true }
    );

    if (!product) {
      if (direction > 0) continue;

      for (const reservation of changed.reverse()) {
        await Product.updateOne(
          { _id: reservation.product },
          { $inc: { stock: reservation.quantity } }
        );
      }

      const error = new Error(`${item.name} no longer has enough stock.`);
      error.statusCode = 409;
      throw error;
    }

    changed.push({ product: item.product, quantity: item.quantity });
  }

  return changed;
};

const rollbackInventory = async (changes, direction) => {
  for (const item of changes) {
    await Product.updateOne(
      { _id: item.product },
      { $inc: { stock: direction * item.quantity } }
    );
  }
};

export const placeOrders = async ({
  userId,
  customer,
  items,
  paymentMethod = "Cash on Delivery",
  paymentStatus = "Pending",
  expectedAmountPaise,
  couponCode = "",
  shippingMethod = "Standard",
  orderNote = "",
  giftWrap = false,
  coinsToRedeem = 0,
  useWallet = false,
  gstDetails = null,
}) => {
  const reservedInventory = [];
  let debitedWallet = 0;
  let debitedCoins = 0;
  try {
    validateCustomerAndItems(customer, items);
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error("User account not found.");
      error.statusCode = 404;
      throw error;
    }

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

    if (expectedAmountPaise !== undefined && quote.netPayablePaise !== expectedAmountPaise) {
      const error = new Error("Product prices or wallet balance changed after payment started. Please contact support for a refund.");
      error.statusCode = 409;
      throw error;
    }

    if (quote.walletUsed > 0 || quote.coinsRedeemed > 0) {
      const walletFilter = { _id: userId };
      if (quote.walletUsed > 0) walletFilter.walletBalance = { $gte: quote.walletUsed };
      if (quote.coinsRedeemed > 0) walletFilter.rewardCoins = { $gte: quote.coinsRedeemed };

      const updateOps = {
        $inc: {
          ...(quote.walletUsed > 0 ? { walletBalance: -quote.walletUsed } : {}),
          ...(quote.coinsRedeemed > 0 ? { rewardCoins: -quote.coinsRedeemed } : {}),
        },
      };
      if (quote.walletUsed > 0) {
        updateOps.$push = {
          walletTransactions: {
            type: "debit",
            amount: quote.walletUsed,
            description: `Paid ₹${quote.walletUsed.toLocaleString("en-IN")} via CodeAlpha Wallet`,
          },
        };
      }
      const updatedUser = await User.findOneAndUpdate(walletFilter, updateOps, { new: true });
      if (!updatedUser) {
        const error = new Error("Insufficient wallet balance or SuperCoins. Refresh checkout and try again.");
        error.statusCode = 409;
        throw error;
      }
      debitedWallet = quote.walletUsed;
      debitedCoins = quote.coinsRedeemed;
    }

    const deliveryDays = quote.chosenShipping === "Express" ? (quote.isPlusMember ? 1 : 2) : 6;
    const estimatedDelivery = new Date(Date.now() + deliveryDays * 86400000);
    const cleanNote = String(orderNote || "").trim().slice(0, 300);

    const sellerEntries = Array.from(quote.sellerOrders.values());
    let remainingDiscount = quote.coupon.discount;
    let remainingCoins = quote.coinsRedeemed;
    let remainingWallet = quote.walletUsed;

    const orderDocuments = sellerEntries.map((sellerOrder, index) => {
      const isLast = index === sellerEntries.length - 1;
      const ratio = quote.subtotal ? sellerOrder.subtotal / quote.subtotal : 0;

      const sellerDiscount = isLast
        ? remainingDiscount
        : Math.min(remainingDiscount, Math.round(quote.coupon.discount * ratio));
      remainingDiscount -= sellerDiscount;

      const sellerCoins = isLast
        ? remainingCoins
        : Math.min(remainingCoins, Math.round(quote.coinsRedeemed * ratio));
      remainingCoins -= sellerCoins;

      const orderShipping = index === 0 ? quote.shippingFee : 0;
      const orderGiftWrapFee = index === 0 ? quote.giftWrapFee : 0;
      const orderTotal = Math.max(
        0,
        sellerOrder.subtotal - sellerDiscount - sellerCoins + orderShipping + orderGiftWrapFee
      );

      const sellerWallet = isLast
        ? Math.min(remainingWallet, orderTotal)
        : Math.min(remainingWallet, orderTotal, Math.round(quote.walletUsed * ratio * 100) / 100);
      remainingWallet = Number((remainingWallet - sellerWallet).toFixed(2));

      const effectiveMethod =
        quote.netPayablePaise === 0
          ? sellerWallet > 0
            ? "CodeAlpha Wallet"
            : "SuperCoins / Coupon"
          : paymentMethod;
      const effectivePaymentStatus = quote.netPayablePaise === 0 ? "Paid" : paymentStatus;

      return {
        orderId: `CA${Date.now()}${index ? `-${index + 1}` : ""}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        user: userId,
        seller: sellerOrder.seller,
        customer,
        items: sellerOrder.items,
        subtotal: sellerOrder.subtotal,
        discount: sellerDiscount,
        couponCode: quote.coupon.code,
        coinsRedeemed: sellerCoins,
        walletUsed: sellerWallet,
        giftWrap: index === 0 ? quote.giftWrap : false,
        giftWrapFee: orderGiftWrapFee,
        gstDetails: quote.gstDetails,
        shipping: orderShipping,
        shippingMethod: quote.chosenShipping,
        orderNote: cleanNote,
        estimatedDelivery,
        total: orderTotal,
        paymentMethod: effectiveMethod,
        paymentStatus: effectivePaymentStatus,
        inventoryManaged: true,
        inventoryReserved: true,
        notifications: [
          {
            type: "order",
            title: "Order Placed",
            message: `Your ${quote.chosenShipping.toLowerCase()} order has been received and is being prepared.`,
            createdAt: new Date(),
          },
        ],
      };
    });

    for (const order of orderDocuments) reservedInventory.push(...(await changeInventory(order.items, -1)));
    const placedOrders = await Order.insertMany(orderDocuments);
    if (customer.email) {
      await sendEmail({
        to: customer.email,
        subject: "Your CodeAlpha Store order is confirmed",
        text: `Hi ${customer.fullName},\n\nWe received your order${placedOrders.length > 1 ? "s" : ""}: ${placedOrders.map((order) => order.orderId).join(", ")}.\nTotal: ₹${placedOrders.reduce((sum, order) => sum + Number(order.total), 0).toLocaleString("en-IN")}\n\nYou can track delivery in My Orders.`,
      });
    }
    return placedOrders;
  } catch (error) {
    if (reservedInventory.length) await rollbackInventory(reservedInventory, 1);
    if (debitedWallet > 0 || debitedCoins > 0) {
      await User.updateOne(
        { _id: userId },
        {
          $inc: {
            ...(debitedWallet > 0 ? { walletBalance: debitedWallet } : {}),
            ...(debitedCoins > 0 ? { rewardCoins: debitedCoins } : {}),
          },
          ...(debitedWallet > 0
            ? {
                $push: {
                  walletTransactions: {
                    type: "credit",
                    amount: debitedWallet,
                    description: "Order placement reverted — wallet balance restored",
                  },
                },
              }
            : {}),
        }
      ).catch(() => {});
    }
    throw error;
  }
};

const refundWalletAndCoinsForOrder = async (order, reasonLabel = "Order refund") => {
  const walletBack = Number(order.walletUsed || 0);
  const coinsBack = Number(order.coinsRedeemed || 0);
  const earnedClawback = Number(order.coinsAwarded || 0);
  if (walletBack <= 0 && coinsBack <= 0 && earnedClawback <= 0) return;

  const user = await User.findById(order.user);
  if (!user) return;
  if (walletBack > 0) {
    user.walletBalance = Number(user.walletBalance || 0) + walletBack;
    user.walletTransactions.push({
      type: "credit",
      amount: walletBack,
      description: `${reasonLabel} (${order.orderId}) — ₹${walletBack.toLocaleString("en-IN")} returned to wallet`,
    });
  }
  if (coinsBack > 0) {
    user.rewardCoins = Number(user.rewardCoins || 0) + coinsBack;
  }
  if (earnedClawback > 0) {
    user.rewardCoins = Math.max(0, Number(user.rewardCoins || 0) - earnedClawback);
    order.coinsAwarded = 0;
  }
  await user.save();
};

const applyOrderStatus = async (order, status) => {
  let inventoryDelta = 0;
  if (order.inventoryManaged && order.inventoryReserved && status === "Cancelled") {
    inventoryDelta = 1;
  } else if (
    order.inventoryManaged &&
    !order.inventoryReserved &&
    order.status === "Cancelled" &&
    status !== "Cancelled"
  ) {
    inventoryDelta = -1;
  }

  const changes = inventoryDelta ? await changeInventory(order.items, inventoryDelta) : [];

  if (inventoryDelta) order.inventoryReserved = inventoryDelta < 0;
  order.status = status;
  if (status === "Delivered" && order.paymentMethod === "Cash on Delivery" && order.paymentStatus !== "Refunded") {
    order.paymentStatus = "Paid";
  }
  if (status === "Delivered" && !order.deliveredAt) order.deliveredAt = new Date();
  if (status === "Cancelled" && !order.cancelledAt) order.cancelledAt = new Date();

  let coinsJustAwarded = 0;
  if (status === "Delivered" && !order.coinsAwarded && Number(order.total) > 0) {
    const buyer = await User.findById(order.user).select("membershipTier");
    const rate = buyer?.membershipTier === "CodeAlpha Plus" ? 0.04 : 0.02;
    coinsJustAwarded = Math.max(5, Math.min(200, Math.floor(Number(order.total) * rate)));
    order.coinsAwarded = coinsJustAwarded;
  }

  addCustomerUpdate(order, {
    title: `Order ${status}`,
    message:
      status === "Delivered"
        ? `Your order was delivered!${coinsJustAwarded ? ` You earned ${coinsJustAwarded} SuperCoins.` : ""}`
        : `Your order status is now ${status}.`,
  });

  try {
    await order.save();
    if (coinsJustAwarded > 0) {
      await User.updateOne({ _id: order.user }, { $inc: { rewardCoins: coinsJustAwarded } });
    }
  } catch (error) {
    if (inventoryDelta) await rollbackInventory(changes, -inventoryDelta);
    throw error;
  }

  await emailStatusUpdate(order);

  return order;
};

// Create New Order
export const createOrder = async (req, res) => {
  try {
    const {
      customer,
      items,
      paymentMethod,
      couponCode,
      shippingMethod,
      orderNote,
      giftWrap = false,
      coinsToRedeem = 0,
      useWallet = false,
      gstDetails = null,
    } = req.body;
    if (paymentMethod && !["Cash on Delivery", "CodeAlpha Wallet"].includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: "Online payments must be verified through checkout." });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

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

    if (paymentMethod === "CodeAlpha Wallet" && quote.netPayablePaise > 0) {
      return res.status(400).json({
        success: false,
        message: "Wallet balance does not cover the full order total. Choose COD or online payment for the remainder.",
      });
    }

    const orders = await placeOrders({
      userId: req.user.id,
      customer,
      items,
      paymentMethod: quote.netPayablePaise === 0 ? "CodeAlpha Wallet" : "Cash on Delivery",
      paymentStatus: quote.netPayablePaise === 0 ? "Paid" : "Pending",
      couponCode,
      shippingMethod,
      orderNote,
      giftWrap,
      coinsToRedeem,
      useWallet,
      gstDetails,
    });

    return res.status(201).json({
      success: true,
      message: "Order placed successfully!",
      orders,
      ...(orders.length === 1 ? { order: orders[0] } : {}),
    });
  } catch (error) {
    console.error("Create Order Error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Unable to place order.",
    });
  }
};

export const previewCheckout = async (req, res) => {
  try {
    const {
      items,
      couponCode = "",
      shippingMethod = "Standard",
      giftWrap = false,
      coinsToRedeem = 0,
      useWallet = false,
      gstDetails = null,
    } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "Cart items are required." });
    }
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
    return res.json({
      subtotal: quote.subtotal,
      discount: quote.coupon.discount,
      couponCode: quote.coupon.code,
      shippingFee: quote.shippingFee,
      giftWrapFee: quote.giftWrapFee,
      coinsRedeemed: quote.coinsRedeemed,
      maxRedeemableCoins: Math.min(
        Math.floor(Number(user.rewardCoins || 0)),
        Math.floor(Math.max(0, quote.subtotal - quote.coupon.discount) * 0.2),
        500
      ),
      walletUsed: quote.walletUsed,
      walletBalance: Number(user.walletBalance || 0),
      rewardCoins: Number(user.rewardCoins || 0),
      isPlusMember: quote.isPlusMember,
      invoiceTotal: Number((quote.invoiceTotalPaise / 100).toFixed(2)),
      netPayable: quote.netPayable,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ message: error.message || "Unable to preview checkout." });
  }
};

export const checkPincode = async (req, res) => {
  const estimate = calculatePincodeEstimate(req.params.pincode);
  if (!estimate) {
    return res.status(400).json({ valid: false, message: "Enter a valid 6-digit Indian pincode." });
  }
  return res.json({ valid: true, ...estimate });
};

// Customer Cancel Own Order (Placed or Processing)
export const cancelMyOrder = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId, user: req.user.id });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (!["Placed", "Processing"].includes(order.status)) {
      return res.status(409).json({ message: "Only orders that are Placed or Processing can be cancelled." });
    }

    const reason = String(req.body?.reason || "Cancelled by customer").trim().slice(0, 300);
    order.cancellationReason = reason;
    order.cancelledAt = new Date();

    let refundNote = "";
    const netGatewayPaid = Math.max(0, Number(order.total || 0) - Number(order.walletUsed || 0));
    if (order.paymentMethod !== "Cash on Delivery" && order.paymentMethod !== "CodeAlpha Wallet" && order.paymentStatus === "Paid" && order.paymentId && netGatewayPaid > 0) {
      try {
        await refundPayment(order.paymentId, Math.round(netGatewayPaid * 100));
        order.paymentStatus = "Refunded";
        refundNote = " Your online payment has been refunded.";
      } catch {
        refundNote = " Our team will process your online refund shortly.";
      }
    }

    if (Number(order.walletUsed || 0) > 0 || Number(order.coinsRedeemed || 0) > 0) {
      await refundWalletAndCoinsForOrder(order, "Order cancellation refund");
      if (order.paymentMethod === "CodeAlpha Wallet") order.paymentStatus = "Refunded";
      if (Number(order.walletUsed || 0) > 0) {
        refundNote += ` ₹${Number(order.walletUsed).toLocaleString("en-IN")} returned to CodeAlpha Wallet.`;
      }
    }

    await applyOrderStatus(order, "Cancelled");

    return res.json({
      success: true,
      message: `Order cancelled.${refundNote}`,
      order,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message || "Unable to cancel order." });
  }
};

// Get Available Active Coupons (for Cart / Checkout discovery)
export const getAvailableCoupons = async (_req, res) => {
  try {
    const now = Date.now();
    const coupons = await Coupon.find({ active: true }).sort({ minimumSubtotal: 1 }).lean();
    const valid = coupons.filter((c) => !c.expiresAt || new Date(c.expiresAt).getTime() + 86400000 >= now);
    res.json({ coupons: valid });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to load coupons." });
  }
};

// Get Logged-in User Orders
export const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id })
      .populate("seller", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error("My Orders Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch your orders.",
    });
  }
};

// Get Single User Order
export const getMyOrderById = async (req, res) => {
  try {
    const order = await Order.findOne({
      orderId: req.params.orderId,
      user: req.user.id,
    }).populate("seller", "name");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    return res.status(200).json({
      success: true,
      order,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch order.",
    });
  }
};

// ADMIN: Get All Customer Orders
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .populate("seller", "name email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error("Get All Orders Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch all orders.",
    });
  }
};

// SELLER: Get only orders assigned to this seller.
export const getSellerOrders = async (req, res) => {
  try {
    const orders = await Order.find({ seller: req.user.id })
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: orders.length, orders });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getSellerReturns = async (req, res) => {
  try {
    const orders = await Order.find({
      seller: req.user.id,
      "returnRequest.status": { $ne: "None" },
    })
      .populate("user", "name email")
      .sort({ updatedAt: -1 });
    return res.json({ success: true, orders });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ADMIN: Update Order Status
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status.",
      });
    }

    const order = await Order.findOne({ orderId: req.params.orderId });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    await applyOrderStatus(order, status);
    await recordAdminAction({
      actor: req.user.id,
      action: "order.status-updated",
      targetType: "order",
      targetId: order.orderId,
      summary: `Changed ${order.orderId} status to ${status}.`,
    });

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully.",
      order,
    });
  } catch (error) {
    console.error("Update Order Status Error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Unable to update order status.",
    });
  }
};

export const updateSellerOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid order status." });
    }

    const order = await Order.findOne({
      orderId: req.params.orderId,
      seller: req.user.id,
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found in your orders." });
    }

    await applyOrderStatus(order, status);

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully.",
      order,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Unable to update order status.",
    });
  }
};

const applyShipmentTracking = async (order, { carrier = "", trackingNumber = "" }) => {
  order.tracking = {
    carrier: String(carrier).trim().slice(0, 80),
    trackingNumber: String(trackingNumber).trim().slice(0, 100),
    updatedAt: new Date(),
  };
  if (order.tracking.trackingNumber) {
    addCustomerUpdate(order, {
      type: "order",
      title: "Shipment tracking updated",
      message: `${order.tracking.carrier || "Carrier"} tracking: ${order.tracking.trackingNumber}`,
    });
  }
  await order.save();
  if (order.tracking.trackingNumber) {
    await emailStatusUpdate(order, `has tracking ${order.tracking.trackingNumber} (${order.tracking.carrier || "Standard"})`);
  }
  return order;
};

export const updateAdminOrderTracking = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: "Order not found." });
    await applyShipmentTracking(order, req.body);
    await recordAdminAction({
      actor: req.user.id,
      action: "order.tracking-updated",
      targetType: "order",
      targetId: order.orderId,
      summary: `Updated tracking for ${order.orderId}: ${order.tracking.carrier} ${order.tracking.trackingNumber}`,
    });
    res.json({ success: true, message: "Tracking updated.", order });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to update tracking." });
  }
};

export const updateSellerOrderTracking = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId, seller: req.user.id });
    if (!order) return res.status(404).json({ message: "Order not found in your orders." });
    await applyShipmentTracking(order, req.body);
    res.json({ success: true, message: "Tracking updated.", order });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to update tracking." });
  }
};

export const requestReturn = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId, user: req.user.id });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.status !== "Delivered") return res.status(400).json({ message: "Returns can be requested after delivery." });
    const categories = [...new Set((order.items || []).map((item) => String(item.category || "").trim().toLocaleLowerCase("en-US")).filter(Boolean))];
    const policies = await ReturnPolicy.find();
    const policiesByCategory = new Map(policies.map((policy) => [policy.category.trim().toLocaleLowerCase("en-US"), policy]));
    const policyCategories = categories.length ? categories : ["default"];
    const applicablePolicies = policyCategories.map((category) => policiesByCategory.get(category) || policiesByCategory.get("default")).filter(Boolean);
    if (applicablePolicies.some((policy) => !policy.active || policy.returnWindowDays === 0)) {
      return res.status(400).json({ message: "One or more products in this order are not eligible for return." });
    }
    const returnWindowDays = applicablePolicies.length ? Math.min(...applicablePolicies.map((policy) => policy.returnWindowDays)) : 14;
    const deliveredAt = order.deliveredAt || order.updatedAt;
    if (Date.now() - new Date(deliveredAt).getTime() > returnWindowDays * 24 * 60 * 60 * 1000) {
      return res.status(400).json({ message: `The ${returnWindowDays}-day return window has ended.` });
    }
    if (order.returnRequest?.status && order.returnRequest.status !== "None") {
      return res.status(409).json({ message: "A return request already exists for this order." });
    }
    const reason = String(req.body.reason || "").trim();
    if (reason.length < 5 || reason.length > 500) {
      return res.status(400).json({ message: "Please provide a return reason (5–500 characters)." });
    }
    const resolutionType = req.body.resolutionType === "Replacement" ? "Replacement" : "Refund";
    order.returnRequest = {
      status: "Requested",
      resolutionType,
      reason,
      requestedAt: new Date(),
      pickupStatus: "Not requested",
      timeline: [],
    };
    addCustomerUpdate(order, {
      type: "return",
      title: `${resolutionType} requested`,
      message: `Your ${resolutionType.toLowerCase()} request is waiting for administrator review.`,
      returnTimeline: true,
    });
    await order.save();
    await emailStatusUpdate(order, `has a ${resolutionType.toLowerCase()} request under review`);
    res.status(201).json({ order, message: `${resolutionType} request sent for review.` });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to request a return." });
  }
};

export const resolveReturn = async (req, res) => {
  try {
    const { decision, note = "" } = req.body;
    if (!["approve", "reject", "manual", "refunded"].includes(decision)) {
      return res.status(400).json({ message: "Choose approve, reject, manual refund, or mark refunded." });
    }
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (decision === "refunded") {
      if (order.returnRequest?.status !== "Approved") {
        return res.status(409).json({ message: "Only an approved manual refund can be marked complete." });
      }
      if (order.returnRequest.pickupStatus !== "Inspected") {
        return res.status(409).json({ message: "Complete pickup and inspect the returned item before issuing the refund." });
      }
      const manualRefund = Boolean(req.body.manual);
      const refundToWallet = Boolean(req.body.refundToWallet);
      const netGatewayPaid = Math.max(0, Number(order.total || 0) - Number(order.walletUsed || 0));

      if (refundToWallet && netGatewayPaid > 0) {
        await User.updateOne(
          { _id: order.user },
          {
            $inc: { walletBalance: netGatewayPaid },
            $push: {
              walletTransactions: {
                type: "credit",
                amount: netGatewayPaid,
                description: `Return refund credited to wallet for order ${order.orderId}`,
              },
            },
          }
        );
      } else if (order.paymentMethod !== "Cash on Delivery" && order.paymentMethod !== "CodeAlpha Wallet" && order.paymentStatus === "Paid" && order.paymentId && !manualRefund && netGatewayPaid > 0) {
        await refundPayment(order.paymentId, Math.round(netGatewayPaid * 100));
      } else if (!manualRefund && order.paymentMethod !== "CodeAlpha Wallet" && netGatewayPaid > 0) {
        return res.status(409).json({ message: "Confirm the refund was issued manually before marking it complete." });
      }
      await refundWalletAndCoinsForOrder(order, "Return refund");
      order.paymentStatus = "Refunded";
      order.returnRequest.status = "Refunded";
    } else if (order.returnRequest?.status !== "Requested") {
      return res.status(409).json({ message: "This order has no pending return request." });
    } else {
      order.returnRequest.status = decision === "reject" ? "Rejected" : "Approved";
      if (decision !== "reject") order.returnRequest.pickupStatus = "Awaiting pickup";
    }
    order.returnRequest.adminNote = String(note).trim().slice(0, 500);
    order.returnRequest.resolvedAt = new Date();
    const updateMessage =
      order.returnRequest.status === "Rejected"
        ? "Your return request was declined."
        : order.returnRequest.status === "Refunded"
          ? `Your refund of ₹${Number(order.total).toLocaleString("en-IN")} is complete.`
          : "Your return was approved. Pickup and inspection are next; refund follows after inspection.";
    addCustomerUpdate(order, {
      type: order.returnRequest.status === "Refunded" ? "refund" : "return",
      title: order.returnRequest.status === "Refunded" ? "Refund successful" : `Return ${order.returnRequest.status.toLowerCase()}`,
      message: updateMessage,
      returnTimeline: true,
    });
    await order.save();
    await emailStatusUpdate(order, `return request was ${order.returnRequest.status.toLowerCase()}`);
    await recordAdminAction({
      actor: req.user.id,
      action: `return.${decision}`,
      targetType: "order",
      targetId: order.orderId,
      summary: `${decision} return request for ${order.orderId}; result: ${order.returnRequest.status}.`,
    });
    const message =
      decision === "refunded" || order.returnRequest.status === "Refunded"
        ? "Refund marked as completed."
        : decision === "reject"
          ? "Return rejected."
          : "Return approved; refund is pending completion.";
    res.json({ order, message });
  } catch (error) {
    res.status(error.statusCode || 502).json({ message: error.message || "Unable to resolve return request." });
  }
};

export const updateReturnPickup = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.returnRequest?.status !== "Approved") {
      return res.status(409).json({ message: "Approve the return before scheduling pickup." });
    }
    const nextStatus = String(req.body.pickupStatus || "");
    const nextFor = { "Awaiting pickup": "Scheduled", Scheduled: "Picked up", "Picked up": "Received", Received: "Inspected" };
    if (nextFor[order.returnRequest.pickupStatus] !== nextStatus) {
      return res.status(409).json({
        message: `Pickup must move from ${order.returnRequest.pickupStatus} to ${nextFor[order.returnRequest.pickupStatus] || "a completed state"}.`,
      });
    }
    if (nextStatus === "Scheduled" && req.body.pickupScheduledAt && !Number.isFinite(new Date(req.body.pickupScheduledAt).getTime())) {
      return res.status(400).json({ message: "Enter a valid pickup date." });
    }
    order.returnRequest.pickupStatus = nextStatus;
    if (nextStatus === "Scheduled") {
      order.returnRequest.pickupScheduledAt = req.body.pickupScheduledAt ? new Date(req.body.pickupScheduledAt) : null;
    }
    if (req.body.carrier !== undefined) order.returnRequest.carrier = String(req.body.carrier).trim().slice(0, 80);
    if (req.body.trackingNumber !== undefined) order.returnRequest.trackingNumber = String(req.body.trackingNumber).trim().slice(0, 100);
    const message = `Return pickup status: ${nextStatus}${order.returnRequest.trackingNumber ? ` · Tracking ${order.returnRequest.trackingNumber}` : ""}.`;
    addCustomerUpdate(order, {
      type: "return",
      title: `Return ${nextStatus.toLowerCase()}`,
      message,
      returnTimeline: true,
    });
    await order.save();
    await emailStatusUpdate(order, message);
    await recordAdminAction({
      actor: req.user.id,
      action: "return.pickup-updated",
      targetType: "order",
      targetId: order.orderId,
      summary: `${order.orderId} return pickup moved to ${nextStatus}.`,
    });
    res.json({ order, message: "Pickup tracking updated." });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to update pickup tracking." });
  }
};

export const markOrderNotificationsRead = async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId, user: req.user.id });
  if (!order) return res.status(404).json({ message: "Order not found." });
  const now = new Date();
  order.notifications.forEach((notification) => {
    if (!notification.readAt) notification.readAt = now;
  });
  await order.save();
  res.json({ notifications: order.notifications });
};
