import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getWishlist, removePriceAlert, setPriceAlert, toggleWishlist } from "../controllers/wishlistController.js";

const router = express.Router();
router.use(authMiddleware);
router.get("/", getWishlist);
router.put("/:productId", toggleWishlist);
router.put("/alerts/:productId", setPriceAlert);
router.delete("/alerts/:productId", removePriceAlert);
export default router;
