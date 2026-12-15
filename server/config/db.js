
import mongoose from "mongoose";
import { seedDefaultCoupons } from "../utils/coupons.js";
import Order from "../models/Order.js";
import ReturnPolicy from "../models/ReturnPolicy.js";

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error("MONGO_URI is missing. Set it in the repository-level .env file.");
    }

    const connection = await mongoose.connect(mongoUri, {
      // Fail clearly when the configured database cannot be reached instead of
      // leaving API requests buffered indefinitely.
      serverSelectionTimeoutMS: 5000,
    });
    await seedDefaultCoupons();
    await ReturnPolicy.updateOne(
      { category: "Default" },
      { $setOnInsert: { category: "Default", returnWindowDays: 14, active: true, conditions: "Request a return within 14 days after delivery." } },
      { upsert: true }
    );
    await Order.updateMany(
      { status: "Delivered", paymentMethod: "Cash on Delivery", paymentStatus: "Pending" },
      { $set: { paymentStatus: "Paid" } }
    );

    console.log(
      `MongoDB Connected: ${connection.connection.host}`
    );

  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
};

export default connectDB;
