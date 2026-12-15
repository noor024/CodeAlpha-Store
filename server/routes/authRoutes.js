import express from "express";

import {
  registerUser,
  loginUser,
  getAllCustomers,
  setupAdmin,
  getMyProfile,
  updateProfile,
  changePassword,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  topupWallet,
  redeemGiftCard,
  addSavedPayment,
  deleteSavedPayment,
  setDefaultSavedPayment,
  activatePlusMembership,
  getMyActivity,
  exportMyData,
  deactivateMyAccount,
  getAllUsersAdmin,
  toggleUserStatus,
} from "../controllers/authController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

// User Registration & Login
router.post("/register", registerUser);
router.post("/login", loginUser);

// One-time setup protected by ADMIN_SETUP_KEY; disabled after first admin.
router.post("/setup-admin", setupAdmin);

// Current User Profile, Addresses, Wallet, Saved Payments, Membership & Activity
router.get("/me", authMiddleware, getMyProfile);
router.get("/my-activity", authMiddleware, getMyActivity);
router.get("/export-data", authMiddleware, exportMyData);
router.put("/profile", authMiddleware, updateProfile);
router.put("/password", authMiddleware, changePassword);
router.post("/deactivate", authMiddleware, deactivateMyAccount);
router.post("/addresses", authMiddleware, addAddress);
router.put("/addresses/:addressId", authMiddleware, updateAddress);
router.put("/addresses/:addressId/default", authMiddleware, setDefaultAddress);
router.delete("/addresses/:addressId", authMiddleware, deleteAddress);
router.post("/wallet/topup", authMiddleware, topupWallet);
router.post("/wallet/redeem-giftcard", authMiddleware, redeemGiftCard);
router.post("/payments", authMiddleware, addSavedPayment);
router.put("/payments/:paymentId/default", authMiddleware, setDefaultSavedPayment);
router.delete("/payments/:paymentId", authMiddleware, deleteSavedPayment);
router.post("/membership/activate", authMiddleware, activatePlusMembership);

// Admin User Management
router.get("/customers", authMiddleware, adminMiddleware, getAllCustomers);
router.get("/users", authMiddleware, adminMiddleware, getAllUsersAdmin);
router.put("/users/:userId/status", authMiddleware, adminMiddleware, toggleUserStatus);

export default router;
