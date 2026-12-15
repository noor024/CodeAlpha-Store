import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import { listSubscribers, subscribeNewsletter } from "../controllers/newsletterController.js";

const router = express.Router();

router.post("/subscribe", subscribeNewsletter);
router.get("/admin/subscribers", authMiddleware, adminMiddleware, listSubscribers);

export default router;
