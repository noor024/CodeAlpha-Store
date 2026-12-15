
import express from "express";

import {
  getProducts,
  getRecommendations,
  createProduct,
  getProductById,
  updateProduct,
  deleteProduct,
  getSellerProducts,
  createSellerProduct,
  updateSellerProduct,
  deleteSellerProduct,
  getSellerStoreProfile,
} from "../controllers/productController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import sellerMiddleware from "../middleware/sellerMiddleware.js";

const router = express.Router();

// Seller-owned inventory routes (keep these above /:id).
router.get("/seller/mine", authMiddleware, sellerMiddleware, getSellerProducts);
router.get("/seller-profile/:sellerId", getSellerStoreProfile);
router.post("/seller", authMiddleware, sellerMiddleware, createSellerProduct);
router.put("/seller/:id", authMiddleware, sellerMiddleware, updateSellerProduct);
router.delete("/seller/:id", authMiddleware, sellerMiddleware, deleteSellerProduct);

// Public routes
router.get("/", getProducts);
router.get("/recommendations", authMiddleware, getRecommendations);
router.get("/:id", getProductById);

// Admin-only routes
router.post("/", authMiddleware, adminMiddleware, createProduct);
router.put("/:id", authMiddleware, adminMiddleware, updateProduct);
router.delete("/:id", authMiddleware, adminMiddleware, deleteProduct);

export default router;
