import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { createPaymentOrder, getPaymentConfig, verifyPayment } from "../controllers/paymentController.js";

const router = express.Router();
router.get("/config", getPaymentConfig);
router.post("/create-order", authMiddleware, createPaymentOrder);
router.post("/verify", authMiddleware, verifyPayment);
export default router;
