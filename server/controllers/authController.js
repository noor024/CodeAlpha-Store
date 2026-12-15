import User from "../models/User.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import Question from "../models/Question.js";
import SupportTicket from "../models/SupportTicket.js";
import GiftCard from "../models/GiftCard.js";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { recordAdminAction } from "../services/auditService.js";

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

const serializeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone || "",
  bio: user.bio || "",
  avatar: user.avatar || "",
  gender: user.gender || "",
  dateOfBirth: user.dateOfBirth || null,
  membershipTier: user.membershipTier || "Standard",
  plusSince: user.plusSince || null,
  preferences: {
    emailAlerts: user.preferences?.emailAlerts !== false,
    smsAlerts: user.preferences?.smsAlerts !== false,
    dealAlerts: user.preferences?.dealAlerts !== false,
    language: user.preferences?.language || "English",
  },
  savedPayments: user.savedPayments || [],
  isActive: user.isActive !== false,
  walletBalance: Number(user.walletBalance || 0),
  rewardCoins: Number(user.rewardCoins || 0),
  walletTransactions: (user.walletTransactions || []).slice(-25).reverse(),
  addresses: user.addresses || [],
  createdAt: user.createdAt,
});

export const registerUser = async (req, res) => {
  try {
    const { name, email, password, accountType } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, email and password",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const existingUser = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: accountType === "seller" ? "seller" : "user",
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      user: serializeUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide email and password",
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (user && (await user.matchPassword(password))) {
      if (user.isActive === false) {
        return res.status(403).json({
          success: false,
          message: "Your account has been deactivated. Please contact support.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Login successful",
        user: serializeUser(user),
        token: generateToken(user._id),
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    return res.json({ success: true, user: serializeUser(user) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const {
      name,
      phone = "",
      bio = "",
      avatar,
      gender,
      dateOfBirth,
      preferences,
    } = req.body;
    const trimmedName = String(name || "").trim();
    if (trimmedName.length < 2) {
      return res.status(400).json({ success: false, message: "Name must be at least 2 characters." });
    }
    const cleanPhone = String(phone || "").trim();
    if (cleanPhone && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ success: false, message: "Enter a valid 10-digit mobile number or leave it blank." });
    }

    const updates = {
      name: trimmedName,
      phone: cleanPhone,
      bio: String(bio || "").trim().slice(0, 300),
    };

    if (avatar !== undefined) {
      const cleanAvatar = String(avatar || "").trim();
      if (
        cleanAvatar &&
        cleanAvatar.startsWith("data:") &&
        (!/^data:image\/(?:webp|png|jpeg);base64,/.test(cleanAvatar) || cleanAvatar.length > 1_500_000)
      ) {
        return res.status(400).json({
          success: false,
          message: "Avatar image must be a compressed PNG, JPEG or WebP smaller than 1 MB.",
        });
      }
      updates.avatar = cleanAvatar.slice(0, 1_500_000);
    }

    if (gender !== undefined) {
      const allowedGenders = ["", "Male", "Female", "Non-binary", "Prefer not to say"];
      if (!allowedGenders.includes(gender)) {
        return res.status(400).json({ success: false, message: "Invalid gender selection." });
      }
      updates.gender = gender;
    }

    if (dateOfBirth !== undefined) {
      if (!dateOfBirth) {
        updates.dateOfBirth = null;
      } else {
        const parsedDob = new Date(dateOfBirth);
        if (Number.isNaN(parsedDob.getTime()) || parsedDob > new Date()) {
          return res.status(400).json({ success: false, message: "Enter a valid date of birth in the past." });
        }
        updates.dateOfBirth = parsedDob;
      }
    }

    if (preferences && typeof preferences === "object") {
      updates.preferences = {
        emailAlerts: preferences.emailAlerts !== false,
        smsAlerts: preferences.smsAlerts !== false,
        dealAlerts: preferences.dealAlerts !== false,
        language: ["English", "Hindi", "Hinglish"].includes(preferences.language)
          ? preferences.language
          : "English",
      };
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-password");

    return res.json({
      success: true,
      message: "Profile updated successfully.",
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new passwords are required." });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters." });
    }
    const user = await User.findById(req.user.id);
    if (!user || !(await user.matchPassword(currentPassword))) {
      return res.status(401).json({ success: false, message: "Current password is incorrect." });
    }
    user.password = newPassword;
    await user.save();
    return res.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const validateAddressPayload = (body) => {
  const { label = "Home", fullName, phone, email = "", address, city, state, pincode, isDefault = false } = body;
  for (const [key, val] of [["Full name", fullName], ["Phone", phone], ["Address", address], ["City", city], ["State", state], ["Pincode", pincode]]) {
    if (!String(val || "").trim()) {
      const error = new Error(`${key} is required.`);
      error.statusCode = 400;
      throw error;
    }
  }
  if (!/^[6-9]\d{9}$/.test(String(phone).trim())) {
    const error = new Error("Enter a valid 10-digit mobile number.");
    error.statusCode = 400;
    throw error;
  }
  if (!/^\d{6}$/.test(String(pincode).trim())) {
    const error = new Error("Enter a valid 6-digit pincode.");
    error.statusCode = 400;
    throw error;
  }
  return {
    label: String(label || "Home").trim().slice(0, 30),
    fullName: String(fullName).trim(),
    phone: String(phone).trim(),
    email: String(email || "").trim(),
    address: String(address).trim(),
    city: String(city).trim(),
    state: String(state).trim(),
    pincode: String(pincode).trim(),
    isDefault: Boolean(isDefault),
  };
};

export const addAddress = async (req, res) => {
  try {
    const payload = validateAddressPayload(req.body);
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (user.addresses.length >= 10) {
      return res.status(400).json({ success: false, message: "You can save up to 10 delivery addresses." });
    }
    if (payload.isDefault || user.addresses.length === 0) {
      user.addresses.forEach((item) => { item.isDefault = false; });
      payload.isDefault = true;
    }
    user.addresses.push(payload);
    await user.save();
    return res.status(201).json({ success: true, message: "Address saved.", addresses: user.addresses, user: serializeUser(user) });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ success: false, message: error.message });
  }
};

export const updateAddress = async (req, res) => {
  try {
    const payload = validateAddressPayload(req.body);
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const entry = user.addresses.id(req.params.addressId);
    if (!entry) return res.status(404).json({ success: false, message: "Address not found." });
    if (payload.isDefault) {
      user.addresses.forEach((item) => { item.isDefault = false; });
    }
    Object.assign(entry, payload);
    await user.save();
    return res.json({ success: true, message: "Address updated.", addresses: user.addresses, user: serializeUser(user) });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ success: false, message: error.message });
  }
};

export const deleteAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const entry = user.addresses.id(req.params.addressId);
    if (!entry) return res.status(404).json({ success: false, message: "Address not found." });
    const wasDefault = entry.isDefault;
    entry.deleteOne();
    if (wasDefault && user.addresses.length > 0) {
      user.addresses[0].isDefault = true;
    }
    await user.save();
    return res.json({ success: true, message: "Address removed.", addresses: user.addresses, user: serializeUser(user) });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const topupWallet = async (req, res) => {
  try {
    const amount = Math.round(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount < 50 || amount > 50000) {
      return res.status(400).json({ success: false, message: "Enter a top-up amount between ₹50 and ₹50,000." });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    user.walletBalance = Number(user.walletBalance || 0) + amount;
    user.walletTransactions.push({
      type: "credit",
      amount,
      description: `Added ₹${amount.toLocaleString("en-IN")} to CodeAlpha Wallet`,
    });
    await user.save();
    return res.json({
      success: true,
      message: `₹${amount.toLocaleString("en-IN")} added to your wallet!`,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const setDefaultAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const entry = user.addresses.id(req.params.addressId);
    if (!entry) return res.status(404).json({ success: false, message: "Address not found." });
    user.addresses.forEach((item) => {
      item.isDefault = String(item._id) === String(entry._id);
    });
    await user.save();
    return res.json({
      success: true,
      message: "Default delivery address updated.",
      addresses: user.addresses,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const addSavedPayment = async (req, res) => {
  try {
    const { type, label = "Personal", upiId = "", cardBrand = "Visa", cardLast4 = "", expiry = "", isDefault = false } = req.body;
    if (!["UPI", "Card"].includes(type)) {
      return res.status(400).json({ success: false, message: "Payment type must be UPI or Card." });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if ((user.savedPayments || []).length >= 8) {
      return res.status(400).json({ success: false, message: "You can save up to 8 payment methods." });
    }

    const entry = {
      label: String(label || (type === "UPI" ? "UPI" : "Card")).trim().slice(0, 30),
      type,
      isDefault: Boolean(isDefault) || user.savedPayments.length === 0,
    };

    if (type === "UPI") {
      const cleanUpi = String(upiId || "").trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/i.test(cleanUpi)) {
        return res.status(400).json({ success: false, message: "Enter a valid UPI ID (e.g. name@okaxis)." });
      }
      entry.upiId = cleanUpi;
    } else {
      const cleanLast4 = String(cardLast4 || "").replace(/\D/g, "").slice(-4);
      const cleanExpiry = String(expiry || "").trim();
      if (!/^\d{4}$/.test(cleanLast4)) {
        return res.status(400).json({ success: false, message: "Enter the last 4 digits of the card." });
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cleanExpiry)) {
        return res.status(400).json({ success: false, message: "Enter card expiry in MM/YY format." });
      }
      entry.cardBrand = ["Visa", "Mastercard", "RuPay", "Amex"].includes(cardBrand) ? cardBrand : "Card";
      entry.cardLast4 = cleanLast4;
      entry.expiry = cleanExpiry;
    }

    if (entry.isDefault) {
      user.savedPayments.forEach((p) => { p.isDefault = false; });
    }
    user.savedPayments.push(entry);
    await user.save();

    return res.status(201).json({
      success: true,
      message: `${type} method saved.`,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteSavedPayment = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const entry = user.savedPayments.id(req.params.paymentId);
    if (!entry) return res.status(404).json({ success: false, message: "Saved payment method not found." });
    const wasDefault = entry.isDefault;
    entry.deleteOne();
    if (wasDefault && user.savedPayments.length > 0) {
      user.savedPayments[0].isDefault = true;
    }
    await user.save();
    return res.json({ success: true, message: "Saved payment method removed.", user: serializeUser(user) });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const setDefaultSavedPayment = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const entry = user.savedPayments.id(req.params.paymentId);
    if (!entry) return res.status(404).json({ success: false, message: "Saved payment method not found." });
    user.savedPayments.forEach((p) => {
      p.isDefault = String(p._id) === String(entry._id);
    });
    await user.save();
    return res.json({ success: true, message: "Default payment method updated.", user: serializeUser(user) });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const redeemGiftCard = async (req, res) => {
  try {
    const code = String(req.body.code || "").trim().toUpperCase();
    if (!code || code.length < 4) {
      return res.status(400).json({ success: false, message: "Enter a valid gift card code." });
    }
    const card = await GiftCard.findOne({ code, active: true });
    if (!card) {
      return res.status(404).json({ success: false, message: "Gift card code not found or inactive." });
    }
    if (card.expiresAt && card.expiresAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "This gift card has expired." });
    }
    const claimed = await GiftCard.findOneAndUpdate(
      { _id: card._id, isRedeemed: false, active: true },
      { $set: { isRedeemed: true, redeemedBy: req.user.id, redeemedAt: new Date() } },
      { new: true }
    );
    if (!claimed) {
      return res.status(409).json({ success: false, message: "This gift card has already been redeemed." });
    }
    const user = await User.findById(req.user.id);
    if (!user) {
      await GiftCard.updateOne({ _id: claimed._id }, { $set: { isRedeemed: false, redeemedBy: null, redeemedAt: null } });
      return res.status(404).json({ success: false, message: "User not found." });
    }
    user.walletBalance = Number(user.walletBalance || 0) + Number(claimed.amount);
    user.walletTransactions.push({
      type: "credit",
      amount: Number(claimed.amount),
      description: `Gift Card ${claimed.code} redeemed (+₹${Number(claimed.amount).toLocaleString("en-IN")})`,
    });
    await user.save();
    return res.json({
      success: true,
      message: `Gift card ${claimed.code} redeemed! ₹${Number(claimed.amount).toLocaleString("en-IN")} added to your wallet.`,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || "Unable to redeem gift card." });
  }
};

export const activatePlusMembership = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (user.membershipTier === "CodeAlpha Plus") {
      return res.json({ success: true, message: "You are already a CodeAlpha Plus member!", user: serializeUser(user) });
    }

    const deliveredCount = await Order.countDocuments({ user: req.user.id, status: "Delivered" });
    const PLUS_COST_COINS = 50;

    if (deliveredCount >= 3) {
      user.membershipTier = "CodeAlpha Plus";
      user.plusSince = new Date();
      await user.save();
      return res.json({
        success: true,
        message: "Unlocked CodeAlpha Plus FREE with your 3+ delivered orders! Enjoy free Express delivery & 2x SuperCoins.",
        user: serializeUser(user),
      });
    }

    if (Number(user.rewardCoins || 0) < PLUS_COST_COINS) {
      return res.status(400).json({
        success: false,
        message: `Need ${PLUS_COST_COINS} SuperCoins (you have ${Number(user.rewardCoins || 0)}) or 3 delivered orders to unlock CodeAlpha Plus.`,
      });
    }

    user.rewardCoins = Number(user.rewardCoins || 0) - PLUS_COST_COINS;
    user.membershipTier = "CodeAlpha Plus";
    user.plusSince = new Date();
    await user.save();

    return res.json({
      success: true,
      message: "Welcome to CodeAlpha Plus! You unlocked free Express delivery & 2x SuperCoins.",
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getMyActivity = async (req, res) => {
  try {
    const [user, orders, reviews, questions, tickets] = await Promise.all([
      User.findById(req.user.id).populate("priceAlerts.product", "name price image").select("wishlist priceAlerts"),
      Order.find({ user: req.user.id }).sort({ createdAt: -1 }).lean(),
      Review.find({ user: req.user.id }).populate("product", "name image price").sort({ createdAt: -1 }).lean(),
      Question.find({ user: req.user.id }).populate("product", "name image").populate("answeredBy", "name role").sort({ createdAt: -1 }).lean(),
      SupportTicket.find({ user: req.user.id }).sort({ createdAt: -1 }).lean(),
    ]);

    const orderStats = {
      totalOrders: orders.length,
      activeOrders: orders.filter((o) => ["Placed", "Processing", "Shipped"].includes(o.status)).length,
      deliveredOrders: orders.filter((o) => o.status === "Delivered").length,
      totalSpent: orders.filter((o) => o.status !== "Cancelled").reduce((sum, o) => sum + Number(o.total || 0), 0),
    };

    const notifications = [];
    for (const o of orders.slice(0, 12)) {
      for (const n of o.notifications || []) {
        notifications.push({
          id: `${o.orderId}-${n._id || n.createdAt}`,
          category: "order",
          orderId: o.orderId,
          title: `${o.orderId}: ${n.title}`,
          message: n.message,
          unread: !n.readAt,
          createdAt: n.createdAt,
          link: "/my-orders",
        });
      }
    }
    for (const alert of user?.priceAlerts || []) {
      if (alert.product && Number(alert.product.price) <= Number(alert.targetPrice)) {
        notifications.push({
          id: `alert-${alert.product._id}`,
          category: "price-alert",
          title: `Price Drop: ${alert.product.name}`,
          message: `Now ₹${Number(alert.product.price).toLocaleString("en-IN")} (your target was ₹${Number(alert.targetPrice).toLocaleString("en-IN")})`,
          unread: true,
          createdAt: alert.notifiedAt || alert.createdAt,
          link: `/product/${alert.product._id}`,
        });
      }
    }
    for (const ticket of tickets) {
      if (ticket.adminReply) {
        notifications.push({
          id: `ticket-${ticket.ticketId}`,
          category: "support",
          title: `Support Reply (${ticket.ticketId})`,
          message: ticket.adminReply,
          unread: ticket.status !== "Resolved",
          createdAt: ticket.repliedAt || ticket.updatedAt,
          link: "/profile?tab=support",
        });
      }
    }

    notifications.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    return res.json({
      success: true,
      orderStats,
      wishlistCount: (user?.wishlist || []).length,
      reviews,
      questions,
      tickets,
      notifications: notifications.slice(0, 25),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const exportMyData = async (req, res) => {
  try {
    const [user, orders, reviews, questions, tickets] = await Promise.all([
      User.findById(req.user.id).select("-password").lean(),
      Order.find({ user: req.user.id }).lean(),
      Review.find({ user: req.user.id }).lean(),
      Question.find({ user: req.user.id }).lean(),
      SupportTicket.find({ user: req.user.id }).lean(),
    ]);
    return res.json({
      exportedAt: new Date().toISOString(),
      account: user,
      orders,
      reviews,
      questions,
      supportTickets: tickets,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deactivateMyAccount = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: "Enter your password to confirm deactivation." });
    }
    const user = await User.findById(req.user.id);
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ success: false, message: "Incorrect password." });
    }
    if (user.role === "admin") {
      return res.status(403).json({ success: false, message: "Administrator accounts cannot self-deactivate." });
    }
    user.isActive = false;
    await user.save();
    return res.json({ success: true, message: "Your account has been deactivated." });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Get All Customers (Admin Only)
export const getAllCustomers = async (req, res) => {
  try {
    const customers = await User.find({ role: "user" })
      .select("name email phone isActive createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const orderStats = await Order.aggregate([
      {
        $group: {
          _id: "$user",
          totalOrders: { $sum: 1 },
          totalSpent: {
            $sum: {
              $cond: [{ $ne: ["$status", "Cancelled"] }, "$total", 0],
            },
          },
        },
      },
    ]);

    const statsMap = new Map(
      orderStats
        .filter((item) => item._id !== null)
        .map((item) => [
          item._id.toString(),
          { totalOrders: item.totalOrders, totalSpent: item.totalSpent },
        ])
    );

    const customerList = customers.map((customer) => {
      const stats = statsMap.get(customer._id.toString());
      return {
        _id: customer._id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone || "",
        isActive: customer.isActive !== false,
        createdAt: customer.createdAt,
        totalOrders: stats?.totalOrders || 0,
        totalSpent: stats?.totalSpent || 0,
      };
    });

    return res.status(200).json({
      success: true,
      count: customerList.length,
      customers: customerList,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getAllUsersAdmin = async (_req, res) => {
  try {
    const users = await User.find({ role: { $in: ["user", "seller"] } })
      .select("name email role phone isActive createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const [orderStats, productStats] = await Promise.all([
      Order.aggregate([
        {
          $group: {
            _id: "$user",
            totalOrders: { $sum: 1 },
            totalSpent: { $sum: { $cond: [{ $ne: ["$status", "Cancelled"] }, "$total", 0] } },
          },
        },
      ]),
      Product.aggregate([
        { $match: { seller: { $ne: null } } },
        { $group: { _id: "$seller", productCount: { $sum: 1 } } },
      ]),
    ]);

    const orderMap = new Map(orderStats.filter((x) => x._id).map((x) => [String(x._id), x]));
    const prodMap = new Map(productStats.filter((x) => x._id).map((x) => [String(x._id), x.productCount]));

    const enriched = users.map((u) => ({
      ...u,
      isActive: u.isActive !== false,
      totalOrders: orderMap.get(String(u._id))?.totalOrders || 0,
      totalSpent: orderMap.get(String(u._id))?.totalSpent || 0,
      productCount: prodMap.get(String(u._id)) || 0,
    }));

    return res.json({ success: true, users: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleUserStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user || user.role === "admin") {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    user.isActive = !(user.isActive !== false);
    await user.save();
    await recordAdminAction({
      actor: req.user.id,
      action: user.isActive ? "user.activated" : "user.deactivated",
      targetType: "user",
      targetId: user.id,
      summary: `${user.isActive ? "Activated" : "Deactivated"} ${user.role} account ${user.email}.`,
    });
    return res.json({
      success: true,
      message: `${user.name} is now ${user.isActive ? "active" : "suspended"}.`,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

// One-time Admin Setup
export const setupAdmin = async (req, res) => {
  try {
    const { email, setupKey } = req.body;

    if (!process.env.ADMIN_SETUP_KEY) {
      return res.status(503).json({
        success: false,
        message: "Admin setup is disabled.",
      });
    }

    const expectedKey = Buffer.from(process.env.ADMIN_SETUP_KEY);
    const suppliedKey = Buffer.from(String(setupKey || ""));
    const keyMatches =
      suppliedKey.length === expectedKey.length &&
      crypto.timingSafeEqual(suppliedKey, expectedKey);

    if (!email || !keyMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid setup credentials.",
      });
    }

    const existingAdmin = await User.findOne({ role: "admin" });

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "An admin account already exists.",
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found. Register first.",
      });
    }

    user.role = "admin";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Admin account created successfully. Please login again.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
