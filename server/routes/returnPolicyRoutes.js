import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { deleteReturnPolicy, getAdminReturnPolicies, getReturnPolicies, saveReturnPolicy } from "../controllers/returnPolicyController.js";

const router = express.Router();
router.get("/", getReturnPolicies);
router.get("/admin/all", authMiddleware, adminMiddleware, getAdminReturnPolicies);
router.post("/", authMiddleware, adminMiddleware, saveReturnPolicy);
router.delete("/:id", authMiddleware, adminMiddleware, deleteReturnPolicy);
export default router;
