import mongoose from "mongoose";

const returnPolicySchema = new mongoose.Schema({
  category: { type: String, required: true, unique: true, trim: true },
  returnWindowDays: { type: Number, min: 0, max: 90, default: 14 },
  active: { type: Boolean, default: true },
  conditions: { type: String, trim: true, maxlength: 500, default: "" },
}, { timestamps: true });

export default mongoose.model("ReturnPolicy", returnPolicySchema);
