import AdminAuditLog from "../models/AdminAuditLog.js";

export const getAdminAuditLog = async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
  const entries = await AdminAuditLog.find().populate("actor", "name email").sort({ createdAt: -1 }).limit(limit);
  res.json({ entries });
};
