import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import sellerMiddleware from "../middleware/sellerMiddleware.js";
import {
  answerProductQuestion,
  askProductQuestion,
  deleteQuestionAdmin,
  getAdminQuestions,
  getProductQuestions,
  getSellerQuestions,
} from "../controllers/questionController.js";

const router = express.Router();

router.get("/admin/all", authMiddleware, adminMiddleware, getAdminQuestions);
router.delete("/admin/:questionId", authMiddleware, adminMiddleware, deleteQuestionAdmin);
router.get("/seller/mine", authMiddleware, sellerMiddleware, getSellerQuestions);
router.put("/:questionId/answer", authMiddleware, answerProductQuestion);
router.get("/:productId", getProductQuestions);
router.post("/:productId", authMiddleware, askProductQuestion);

export default router;
