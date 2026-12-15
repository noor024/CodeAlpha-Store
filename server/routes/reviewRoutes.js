import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import {
  createProductReview,
  deleteMyReview,
  deleteReview,
  getAllReviews,
  getProductReviews,
  getReviewEligibility,
  toggleHelpfulReview,
} from "../controllers/reviewController.js";

const router = express.Router();
router.get("/admin/all", authMiddleware, adminMiddleware, getAllReviews);
router.delete("/admin/:reviewId", authMiddleware, adminMiddleware, deleteReview);
router.post("/:reviewId/helpful", authMiddleware, toggleHelpfulReview);
router.delete("/:reviewId", authMiddleware, deleteMyReview);
router.get("/:productId", getProductReviews);
router.get("/:productId/eligibility", authMiddleware, getReviewEligibility);
router.post("/:productId", authMiddleware, createProductReview);
export default router;
