import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { deleteCoupon, listCoupons, saveCoupon } from "../controllers/couponController.js";

const router = express.Router();
router.get("/", authMiddleware, adminMiddleware, listCoupons);
router.post("/", authMiddleware, adminMiddleware, saveCoupon);
router.delete("/:id", authMiddleware, adminMiddleware, deleteCoupon);
export default router;
