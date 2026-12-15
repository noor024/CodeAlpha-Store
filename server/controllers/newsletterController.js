import Subscriber from "../models/Subscriber.js";

export const subscribeNewsletter = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    const existing = await Subscriber.findOne({ email });
    if (existing) {
      return res.json({ subscribed: true, message: "You’re already subscribed to deal alerts." });
    }
    await Subscriber.create({ email, source: String(req.body.source || "footer").slice(0, 40) });
    res.status(201).json({ subscribed: true, message: "Subscribed! You’ll get new deals and restock alerts." });
  } catch (error) {
    res.status(400).json({ message: error.message || "Could not subscribe right now." });
  }
};

export const listSubscribers = async (_req, res) => {
  const subscribers = await Subscriber.find().sort({ createdAt: -1 }).limit(200);
  res.json({ subscribers });
};
