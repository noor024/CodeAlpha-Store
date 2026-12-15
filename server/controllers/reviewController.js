import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import { recordAdminAction } from "../services/auditService.js";

const refreshProductRating = async (productId) => {
  const average = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(productId) } },
    { $group: { _id: null, average: { $avg: "$rating" } } },
  ]);
  await Product.findByIdAndUpdate(productId, { rating: Number((average[0]?.average || 0).toFixed(1)) });
};

export const getProductReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ product: req.params.productId })
      .populate("user", "name")
      .sort({ createdAt: -1 });
    res.json({ reviews, count: reviews.length });
  } catch {
    res.status(400).json({ message: "Invalid product ID." });
  }
};

export const createProductReview = async (req, res) => {
  try {
    const { rating, title = "", comment = "" } = req.body;
    if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
      return res.status(400).json({ message: "Invalid product." });
    }
    if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5 || comment.trim().length < 5) {
      return res.status(400).json({ message: "Choose 1–5 stars and write at least 5 characters." });
    }
    const purchased = await Order.exists({
      user: req.user.id,
      status: "Delivered",
      "items.product": req.params.productId,
    });
    if (!purchased) {
      return res.status(403).json({ message: "Reviews are available after this order has been delivered." });
    }
    const review = await Review.findOneAndUpdate(
      { product: req.params.productId, user: req.user.id },
      { $set: { rating: Number(rating), title: String(title).trim(), comment: String(comment).trim() } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).populate("user", "name");
    await refreshProductRating(req.params.productId);
    res.status(201).json({ review, message: "Your verified review has been saved." });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to save review." });
  }
};

export const toggleHelpfulReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) return res.status(404).json({ message: "Review not found." });
    const userId = String(req.user.id);
    const exists = (review.helpfulVotes || []).some((id) => String(id) === userId);
    if (exists) {
      review.helpfulVotes.pull(req.user.id);
    } else {
      review.helpfulVotes.addToSet(req.user.id);
    }
    await review.save();
    res.json({
      helpfulCount: review.helpfulVotes.length,
      voted: !exists,
      helpfulVotes: review.helpfulVotes,
    });
  } catch {
    res.status(400).json({ message: "Unable to update helpful vote." });
  }
};

export const deleteMyReview = async (req, res) => {
  try {
    const review = await Review.findOneAndDelete({ _id: req.params.reviewId, user: req.user.id });
    if (!review) return res.status(404).json({ message: "Review not found." });
    await refreshProductRating(review.product);
    res.json({ message: "Your review was removed." });
  } catch {
    res.status(400).json({ message: "Unable to delete review." });
  }
};

export const getReviewEligibility = async (req, res) => {
  const purchased = await Order.exists({ user: req.user.id, status: "Delivered", "items.product": req.params.productId });
  const review = await Review.findOne({ user: req.user.id, product: req.params.productId });
  res.json({ eligible: Boolean(purchased), review });
};

export const getAllReviews = async (_req, res) => {
  const reviews = await Review.find()
    .populate("user", "name email")
    .populate("product", "name image seller")
    .sort({ createdAt: -1 });
  res.json({ reviews });
};

export const deleteReview = async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.reviewId);
  if (!review) return res.status(404).json({ message: "Review not found." });
  await refreshProductRating(review.product);
  await recordAdminAction({
    actor: req.user.id,
    action: "review.deleted",
    targetType: "review",
    targetId: review.id,
    summary: `Removed a ${review.rating}-star review from product ${review.product}.`,
  });
  res.json({ message: "Review removed and product rating refreshed." });
};
