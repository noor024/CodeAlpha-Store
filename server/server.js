
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";

import connectDB from "./config/db.js";
import productRoutes from "./routes/productRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import couponRoutes from "./routes/couponRoutes.js";
import returnPolicyRoutes from "./routes/returnPolicyRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import questionRoutes from "./routes/questionRoutes.js";
import newsletterRoutes from "./routes/newsletterRoutes.js";
import supportRoutes from "./routes/supportRoutes.js";
import giftCardRoutes from "./routes/giftCardRoutes.js";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
});

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  })
);

app.use(express.json({ limit: "4mb" }));

app.get("/", (req, res) => {
  res.send("Welcome to CodeAlpha E-commerce API!");
});

app.get("/api/health", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  const statusCode = databaseConnected ? 200 : 503;

  res.status(statusCode).json({
    success: databaseConnected,
    database: databaseConnected ? "connected" : "disconnected",
    message: databaseConnected
      ? "Backend Server and database are ready."
      : "Backend Server is running, but the database is unavailable.",
    project: "CodeAlpha E-commerce Store",
  });
});

app.use("/api/products", productRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/admin/coupons", couponRoutes);
app.use("/api/return-policies", returnPolicyRoutes);
app.use("/api/admin/audit", auditRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/admin/giftcards", giftCardRoutes);

const startServer = async () => {
  try {
    await connectDB();

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server Startup Failed:", error.message);
    process.exit(1);
  }
};

startServer();
