import mongoose from "mongoose";
import Question from "../models/Question.js";
import Product from "../models/Product.js";
import { recordAdminAction } from "../services/auditService.js";

export const getProductQuestions = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    const questions = await Question.find({ product: req.params.productId })
      .populate("user", "name")
      .populate("answeredBy", "name role")
      .sort({ createdAt: -1 });
    res.json({ questions });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to load questions." });
  }
};

export const askProductQuestion = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId) || !(await Product.exists({ _id: productId }))) {
      return res.status(404).json({ message: "Product not found." });
    }
    const text = String(req.body.question || "").trim();
    if (text.length < 5 || text.length > 500) {
      return res.status(400).json({ message: "Question must be between 5 and 500 characters." });
    }
    const created = await Question.create({
      product: productId,
      user: req.user.id,
      question: text,
    });
    const populated = await Question.findById(created._id).populate("user", "name");
    res.status(201).json({ question: populated, message: "Your question was posted." });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to post question." });
  }
};

export const answerProductQuestion = async (req, res) => {
  try {
    const entry = await Question.findById(req.params.questionId).populate("product", "seller name");
    if (!entry) return res.status(404).json({ message: "Question not found." });

    const isAdmin = req.user.role === "admin";
    const isOwnerSeller =
      req.user.role === "seller" && entry.product?.seller && String(entry.product.seller) === String(req.user.id);
    if (!isAdmin && !isOwnerSeller) {
      return res.status(403).json({ message: "Only the product seller or an admin can answer this question." });
    }

    const answer = String(req.body.answer || "").trim();
    if (answer.length < 2 || answer.length > 1000) {
      return res.status(400).json({ message: "Answer must be between 2 and 1000 characters." });
    }

    entry.answer = answer;
    entry.answeredBy = req.user.id;
    entry.answeredAt = new Date();
    await entry.save();

    if (isAdmin) {
      await recordAdminAction({
        actor: req.user.id,
        action: "question.answered",
        targetType: "question",
        targetId: entry.id,
        summary: `Answered question on ${entry.product?.name || entry.product}.`,
      });
    }

    const populated = await Question.findById(entry._id)
      .populate("user", "name")
      .populate("answeredBy", "name role")
      .populate("product", "name");
    res.json({ question: populated, message: "Answer saved." });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to save answer." });
  }
};

export const getSellerQuestions = async (req, res) => {
  try {
    const sellerProducts = await Product.find({ seller: req.user.id }).select("_id");
    const ids = sellerProducts.map((p) => p._id);
    const questions = await Question.find({ product: { $in: ids } })
      .populate("product", "name image")
      .populate("user", "name")
      .populate("answeredBy", "name role")
      .sort({ createdAt: -1 });
    res.json({ questions });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to load questions." });
  }
};

export const getAdminQuestions = async (_req, res) => {
  try {
    const questions = await Question.find()
      .populate("product", "name image")
      .populate("user", "name email")
      .populate("answeredBy", "name role")
      .sort({ createdAt: -1 });
    res.json({ questions });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to load questions." });
  }
};

export const deleteQuestionAdmin = async (req, res) => {
  try {
    const entry = await Question.findByIdAndDelete(req.params.questionId);
    if (!entry) return res.status(404).json({ message: "Question not found." });
    await recordAdminAction({
      actor: req.user.id,
      action: "question.deleted",
      targetType: "question",
      targetId: entry.id,
      summary: `Removed question "${entry.question.slice(0, 80)}".`,
    });
    res.json({ message: "Question removed." });
  } catch {
    res.status(400).json({ message: "Unable to delete question." });
  }
};
