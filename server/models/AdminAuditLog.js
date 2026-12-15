import mongoose from "mongoose";

const adminAuditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, required: true, index: true },
  targetType: { type: String, required: true },
  targetId: { type: String, default: "" },
  summary: { type: String, required: true, maxlength: 500 },
}, { timestamps: true });

adminAuditLogSchema.index({ createdAt: -1 });
export default mongoose.model("AdminAuditLog", adminAuditLogSchema);
