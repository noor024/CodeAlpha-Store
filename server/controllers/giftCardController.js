import crypto from "node:crypto";
import GiftCard from "../models/GiftCard.js";
import { recordAdminAction } from "../services/auditService.js";

export const listGiftCardsAdmin = async (_req, res) => {
  try {
    const giftCards = await GiftCard.find()
      .populate("redeemedBy", "name email")
      .sort({ createdAt: -1 });
    return res.json({ success: true, giftCards });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Unable to load gift cards." });
  }
};

export const createGiftCardAdmin = async (req, res) => {
  try {
    const amount = Math.round(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount < 50 || amount > 50000) {
      return res.status(400).json({ message: "Gift card amount must be between ₹50 and ₹50,000." });
    }
    const rawCode = String(req.body.code || "").trim().toUpperCase();
    const code = rawCode || `CA-${crypto.randomBytes(3).toString("hex").toUpperCase()}-${amount}`;
    if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
      return res.status(400).json({ message: "Code must be 4–24 letters, numbers, hyphens or underscores." });
    }
    const giftCard = await GiftCard.create({
      code,
      amount,
      note: String(req.body.note || "").trim().slice(0, 140),
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      active: req.body.active !== false,
    });
    await recordAdminAction({
      actor: req.user.id,
      action: "giftcard.created",
      targetType: "gift-card",
      targetId: giftCard.code,
      summary: `Created gift card ${giftCard.code} worth ₹${giftCard.amount.toLocaleString("en-IN")}.`,
    });
    return res.status(201).json({ success: true, message: `Gift card ${giftCard.code} created.`, giftCard });
  } catch (error) {
    return res.status(400).json({ message: error.code === 11000 ? "Gift card code already exists." : error.message });
  }
};

export const deleteGiftCardAdmin = async (req, res) => {
  try {
    const card = await GiftCard.findByIdAndDelete(req.params.id);
    if (!card) return res.status(404).json({ message: "Gift card not found." });
    await recordAdminAction({
      actor: req.user.id,
      action: "giftcard.deleted",
      targetType: "gift-card",
      targetId: card.code,
      summary: `Deleted gift card ${card.code}.`,
    });
    return res.json({ success: true, message: "Gift card deleted." });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Unable to delete gift card." });
  }
};
