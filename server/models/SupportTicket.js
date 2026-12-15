import mongoose from "mongoose";

const supportTicketSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    orderId: { type: String, default: "" },
    category: {
      type: String,
      enum: ["Order Issue", "Payment & Refund", "Return & Replacement", "Account & Wallet", "General"],
      default: "General",
    },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 1500 },
    status: { type: String, enum: ["Open", "In Progress", "Resolved"], default: "Open" },
    adminReply: { type: String, trim: true, maxlength: 1500, default: "" },
    repliedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("SupportTicket", supportTicketSchema);
