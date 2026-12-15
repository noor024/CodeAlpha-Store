import express from "express";

import {
  createOrder,
  previewCheckout,
  checkPincode,
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
  getAvailableCoupons,
  getAllOrders,
  updateOrderStatus,
  updateAdminOrderTracking,
  getSellerOrders,
  getSellerReturns,
  updateSellerOrderStatus,
  updateSellerOrderTracking,
  requestReturn,
  resolveReturn,
  updateReturnPickup,
  markOrderNotificationsRead,
} from "../controllers/orderController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import sellerMiddleware from "../middleware/sellerMiddleware.js";
import { validateCoupon } from "../utils/coupons.js";

const router = express.Router();

// Public coupon validation, listing & pincode check (safe read-only)
router.post("/coupon/validate", validateCoupon);
router.get("/coupons/available", getAvailableCoupons);
router.get("/pincode/:pincode", checkPincode);

// All remaining order routes require login
router.use(authMiddleware);

// Customer routes
router.post("/checkout-preview", previewCheckout);
router.post("/", createOrder);
router.get("/my-orders", getMyOrders);
router.put("/:orderId/cancel", cancelMyOrder);
router.post("/:orderId/return", requestReturn);
router.put("/:orderId/notifications/read", markOrderNotificationsRead);

// Seller-specific order management routes.
router.get("/seller/mine", sellerMiddleware, getSellerOrders);
router.get("/seller/returns", sellerMiddleware, getSellerReturns);
router.put("/seller/:orderId/status", sellerMiddleware, updateSellerOrderStatus);
router.put("/seller/:orderId/tracking", sellerMiddleware, updateSellerOrderTracking);

// Admin-only routes
router.get("/admin/all", adminMiddleware, getAllOrders);
router.put("/admin/:orderId/status", adminMiddleware, updateOrderStatus);
router.put("/admin/:orderId/tracking", adminMiddleware, updateAdminOrderTracking);
router.put("/admin/:orderId/return", adminMiddleware, resolveReturn);
router.put("/admin/:orderId/return/pickup", adminMiddleware, updateReturnPickup);

router.get("/:orderId", getMyOrderById);

export default router;
