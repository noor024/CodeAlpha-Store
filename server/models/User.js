
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      minlength: 6
    },
    role: {
      type: String,
      enum: ["user", "seller", "admin"],
      default: "user"
    },
    phone: { type: String, trim: true, default: "" },
    bio: { type: String, trim: true, maxlength: 300, default: "" },
    avatar: { type: String, default: "" },
    gender: {
      type: String,
      enum: ["", "Male", "Female", "Non-binary", "Prefer not to say"],
      default: "",
    },
    dateOfBirth: { type: Date, default: null },
    membershipTier: {
      type: String,
      enum: ["Standard", "CodeAlpha Plus"],
      default: "Standard",
    },
    plusSince: { type: Date, default: null },
    preferences: {
      emailAlerts: { type: Boolean, default: true },
      smsAlerts: { type: Boolean, default: true },
      dealAlerts: { type: Boolean, default: true },
      language: { type: String, default: "English" },
    },
    savedPayments: [{
      label: { type: String, trim: true, default: "Personal" },
      type: { type: String, enum: ["UPI", "Card"], required: true },
      upiId: { type: String, trim: true, default: "" },
      cardBrand: { type: String, trim: true, default: "" },
      cardLast4: { type: String, trim: true, default: "" },
      expiry: { type: String, trim: true, default: "" },
      isDefault: { type: Boolean, default: false },
    }],
    isActive: { type: Boolean, default: true },
    walletBalance: { type: Number, default: 0, min: 0 },
    rewardCoins: { type: Number, default: 25, min: 0 },
    walletTransactions: [{
      type: { type: String, enum: ["credit", "debit"], required: true },
      amount: { type: Number, required: true },
      description: { type: String, default: "" },
      createdAt: { type: Date, default: Date.now },
    }],
    addresses: [{
      label: { type: String, trim: true, default: "Home" },
      fullName: { type: String, trim: true, required: true },
      phone: { type: String, trim: true, required: true },
      email: { type: String, trim: true, default: "" },
      address: { type: String, trim: true, required: true },
      city: { type: String, trim: true, required: true },
      state: { type: String, trim: true, required: true },
      pincode: { type: String, trim: true, required: true },
      isDefault: { type: Boolean, default: false },
    }],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    priceAlerts: [{
      product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
      targetPrice: { type: Number, min: 0 },
      notifiedAt: { type: Date, default: null },
      createdAt: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true }
);

// Save करने से पहले password hash होगा
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Login के समय password compare करना
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
