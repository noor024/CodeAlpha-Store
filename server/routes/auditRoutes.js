import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { getAdminAuditLog } from "../controllers/auditController.js";

const router = express.Router();
router.get("/", authMiddleware, adminMiddleware, getAdminAuditLog);
export default router;
