import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";

export const getWishlist = async (req, res) => {
  const user = await User.findById(req.user.id).populate("wishlist").populate("priceAlerts.product");
  res.json({ products: (user?.wishlist || []).filter(Boolean), priceAlerts: (user?.priceAlerts || []).filter((alert) => alert.product) });
};

export const toggleWishlist = async (req, res) => {
  const { productId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(productId) || !await Product.exists({ _id: productId })) {
    return res.status(404).json({ message: "Product not found." });
  }
  const user = await User.findById(req.user.id);
  const exists = user.wishlist.some((id) => String(id) === productId);
  if (exists) user.wishlist.pull(productId);
  else user.wishlist.addToSet(productId);
  await user.save();
  const populated = await User.findById(req.user.id).populate("wishlist");
  res.json({ saved: !exists, products: populated.wishlist.filter(Boolean) });
};

export const setPriceAlert = async (req, res) => {
  const { productId } = req.params;
  const targetPrice = Number(req.body.targetPrice);
  if (!mongoose.Types.ObjectId.isValid(productId) || !Number.isFinite(targetPrice) || targetPrice <= 0) {
    return res.status(400).json({ message: "Enter a valid target price." });
  }
  if (!await Product.exists({ _id: productId })) return res.status(404).json({ message: "Product not found." });
  await User.updateOne({ _id: req.user.id }, { $pull: { priceAlerts: { product: productId } } });
  await User.updateOne({ _id: req.user.id }, { $push: { priceAlerts: { product: productId, targetPrice, notifiedAt: null } } });
  const user = await User.findById(req.user.id).populate("priceAlerts.product");
  res.json({ priceAlerts: user.priceAlerts });
};

export const removePriceAlert = async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $pull: { priceAlerts: { product: req.params.productId } } });
  const user = await User.findById(req.user.id).populate("priceAlerts.product");
  res.json({ priceAlerts: user.priceAlerts });
};
