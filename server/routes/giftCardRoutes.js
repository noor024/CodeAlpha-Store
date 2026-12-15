import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import {
  createGiftCardAdmin,
  deleteGiftCardAdmin,
  listGiftCardsAdmin,
} from "../controllers/giftCardController.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);
router.get("/", listGiftCardsAdmin);
router.post("/", createGiftCardAdmin);
router.delete("/:id", deleteGiftCardAdmin);

export default router;
