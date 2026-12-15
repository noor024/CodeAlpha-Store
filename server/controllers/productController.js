import Product from "../models/Product.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { sendEmail } from "../services/emailService.js";

const notifyPriceDrops = async (product, previousPrice) => {
  if (Number(product.price) >= Number(previousPrice)) return;
  const users = await User.find({
    priceAlerts: { $elemMatch: { product: product._id, targetPrice: { $gte: product.price }, notifiedAt: null } },
  });
  for (const user of users) {
    const alert = user.priceAlerts.find(
      (item) => String(item.product) === String(product._id) && Number(item.targetPrice) >= Number(product.price) && !item.notifiedAt
    );
    if (!alert || !user.email) continue;
    const sent = await sendEmail({
      to: user.email,
      subject: `${product.name} is now at your target price`,
      text: `The price of ${product.name} has dropped to ₹${Number(product.price).toLocaleString("en-IN")}. Your alert target was ₹${Number(alert.targetPrice).toLocaleString("en-IN")}. Visit CodeAlpha Store to take a look.`,
    });
    if (sent) {
      alert.notifiedAt = new Date();
      await user.save();
    }
  }
};

const validateProductImage = (image) => {
  if (typeof image !== "string") return;
  if (image.startsWith("data:") && (!/^data:image\/(?:webp|png|jpeg);base64,/.test(image) || image.length > 2_800_000)) {
    const error = new Error("Uploaded image must be a compressed PNG, JPEG or WebP smaller than 2 MB.");
    error.statusCode = 400;
    throw error;
  }
};

const sanitizeArrayFields = (body) => {
  const result = {};
  if (body.images !== undefined) {
    const imgs = (Array.isArray(body.images) ? body.images : [])
      .map((u) => String(u || "").trim())
      .filter(Boolean)
      .slice(0, 8);
    imgs.forEach(validateProductImage);
    result.images = imgs;
  }
  if (body.highlights !== undefined) {
    result.highlights = (Array.isArray(body.highlights) ? body.highlights : [])
      .map((h) => String(h || "").trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (body.tags !== undefined) {
    result.tags = (Array.isArray(body.tags) ? body.tags : [])
      .map((t) => String(t || "").trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  if (body.variants !== undefined) {
    result.variants = (Array.isArray(body.variants) ? body.variants : [])
      .filter((v) => v && String(v.name || "").trim() && Array.isArray(v.options) && v.options.length > 0)
      .map((v) => ({
        name: String(v.name).trim().slice(0, 40),
        options: v.options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 20),
      }))
      .filter((v) => v.options.length > 0)
      .slice(0, 5);
  }
  if (body.specifications !== undefined) {
    result.specifications = (Array.isArray(body.specifications) ? body.specifications : [])
      .filter((s) => s && String(s.key || "").trim() && String(s.value || "").trim())
      .map((s) => ({
        key: String(s.key).trim().slice(0, 60),
        value: String(s.value).trim().slice(0, 200),
      }))
      .slice(0, 20);
  }
  return result;
};

// Get all products
export const getProducts = async (req, res) => {
  try {
    const products = await Product.find()
      .populate("seller", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: products.length,
      products,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getRecommendations = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id, status: { $ne: "Cancelled" } }).select("items.product");
    const purchasedIds = [...new Set(orders.flatMap((order) => order.items.map((item) => String(item.product))))];
    const purchasedProducts = purchasedIds.length ? await Product.find({ _id: { $in: purchasedIds } }).select("category") : [];
    const categoryCounts = purchasedProducts.reduce((counts, product) => {
      counts.set(product.category, (counts.get(product.category) || 0) + 1);
      return counts;
    }, new Map());
    const preferredCategories = [...categoryCounts].sort((a, b) => b[1] - a[1]).map(([category]) => category);
    const excludedIds = [...purchasedIds, req.query.productId].filter(Boolean);
    const query = { _id: { $nin: excludedIds }, stock: { $gt: 0 } };
    if (preferredCategories.length) query.category = { $in: preferredCategories.slice(0, 3) };
    let products = await Product.find(query).populate("seller", "name").sort({ rating: -1, createdAt: -1 }).limit(8);
    if (!products.length && preferredCategories.length) {
      products = await Product.find({ _id: { $nin: excludedIds }, stock: { $gt: 0 } })
        .populate("seller", "name")
        .sort({ rating: -1 })
        .limit(8);
    }
    res.json({ products, personalized: preferredCategories.length > 0 });
  } catch (error) {
    res.status(500).json({ message: error.message || "Unable to load recommendations." });
  }
};

// Add new product
export const createProduct = async (req, res) => {
  try {
    const { name, description, price, originalPrice = 0, category, brand, sku = "", image, stock, rating, isFeatured = false } = req.body;
    validateProductImage(image);
    const extra = sanitizeArrayFields(req.body);

    if (!name || !description || price === undefined || !category) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, description, price and category.",
      });
    }

    const product = await Product.create({
      name,
      description,
      price,
      originalPrice: Number(originalPrice) || 0,
      category,
      brand,
      sku,
      image,
      stock,
      rating,
      isFeatured: Boolean(isFeatured),
      ...extra,
    });

    return res.status(201).json({
      success: true,
      message: "Product added successfully.",
      product,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get product by ID
export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate("seller", "name");

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    return res.status(200).json({
      success: true,
      product,
    });
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID.",
    });
  }
};

// Update product
export const updateProduct = async (req, res) => {
  try {
    const allowedFields = [
      "name",
      "description",
      "price",
      "originalPrice",
      "category",
      "brand",
      "sku",
      "image",
      "stock",
      "rating",
      "isFeatured",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }
    Object.assign(updates, sanitizeArrayFields(req.body));

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update.",
      });
    }
    validateProductImage(updates.image);

    const previousProduct = await Product.findById(req.params.id).select("price");
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    await notifyPriceDrops(product, previousProduct?.price);

    return res.status(200).json({
      success: true,
      message: "Product updated successfully.",
      product,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete product
export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully.",
    });
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID.",
    });
  }
};

export const getSellerProducts = async (req, res) => {
  try {
    const products = await Product.find({ seller: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, count: products.length, products });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createSellerProduct = async (req, res) => {
  try {
    const { name, description, price, originalPrice = 0, category, brand, sku = "", image, stock, rating } = req.body;
    validateProductImage(image);
    const extra = sanitizeArrayFields(req.body);
    if (!name || !description || price === undefined || !category) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, description, price and category.",
      });
    }

    const product = await Product.create({
      name,
      description,
      price,
      originalPrice: Number(originalPrice) || 0,
      category,
      brand,
      sku,
      image,
      stock,
      rating,
      ...extra,
      seller: req.user.id,
    });

    return res.status(201).json({ success: true, message: "Product added successfully.", product });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const updateSellerProduct = async (req, res) => {
  try {
    const allowedFields = ["name", "description", "price", "originalPrice", "category", "brand", "sku", "image", "stock", "rating"];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => req.body[field] !== undefined)
        .map((field) => [field, req.body[field]])
    );
    Object.assign(updates, sanitizeArrayFields(req.body));

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: "Please provide at least one field to update." });
    }
    validateProductImage(updates.image);

    const previousProduct = await Product.findOne({ _id: req.params.id, seller: req.user.id }).select("price");
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, seller: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found in your catalog." });
    }

    await notifyPriceDrops(product, previousProduct?.price);

    return res.status(200).json({ success: true, message: "Product updated successfully.", product });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getSellerStoreProfile = async (req, res) => {
  try {
    const seller = await User.findOne({ _id: req.params.sellerId, role: "seller", isActive: { $ne: false } })
      .select("name bio avatar createdAt")
      .lean();
    if (!seller) {
      return res.status(404).json({ success: false, message: "Seller storefront not found." });
    }
    const products = await Product.find({ seller: seller._id })
      .populate("seller", "name")
      .sort({ createdAt: -1 })
      .lean();
    const rated = products.filter((p) => Number(p.rating) > 0);
    const avgRating = rated.length
      ? Number((rated.reduce((s, p) => s + Number(p.rating), 0) / rated.length).toFixed(1))
      : 0;
    return res.json({
      success: true,
      seller: { ...seller, productCount: products.length, avgRating },
      products,
    });
  } catch {
    return res.status(400).json({ success: false, message: "Invalid seller ID." });
  }
};

export const deleteSellerProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({
      _id: req.params.id,
      seller: req.user.id,
    });

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found in your catalog." });
    }

    return res.status(200).json({ success: true, message: "Product deleted successfully." });
  } catch {
    return res.status(400).json({ success: false, message: "Invalid product ID." });
  }
};
