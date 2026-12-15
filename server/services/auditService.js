import AdminAuditLog from "../models/AdminAuditLog.js";

export const recordAdminAction = async ({ actor, action, targetType, targetId = "", summary }) => {
  try {
    await AdminAuditLog.create({ actor, action, targetType, targetId: String(targetId), summary: String(summary).slice(0, 500) });
  } catch (error) {
    console.error("Admin audit entry failed:", error.message);
  }
};
