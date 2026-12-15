import ReturnPolicy from "../models/ReturnPolicy.js";
import { recordAdminAction } from "../services/auditService.js";

export const getReturnPolicies = async (_req, res) => {
  const policies = await ReturnPolicy.find().sort({ category: 1 });
  res.json({ policies });
};

export const getAdminReturnPolicies = async (_req, res) => {
  const policies = await ReturnPolicy.find().sort({ category: 1 });
  res.json({ policies });
};

export const saveReturnPolicy = async (req, res) => {
  try {
    const category = String(req.body.category || "").trim();
    const returnWindowDays = Number(req.body.returnWindowDays);
    if (!category || category.length > 80 || !Number.isInteger(returnWindowDays) || returnWindowDays < 0 || returnWindowDays > 90) {
      return res.status(400).json({ message: "Enter a category and a return window from 0 to 90 days." });
    }
    const policy = await ReturnPolicy.findOneAndUpdate(
      { category },
      { $set: { returnWindowDays, active: Boolean(req.body.active), conditions: String(req.body.conditions || "").trim().slice(0, 500) } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    await recordAdminAction({ actor: req.user.id, action: "return-policy.saved", targetType: "return-policy", targetId: policy.id, summary: `Saved ${category}: ${returnWindowDays}-day return window${policy.active ? " (active)" : " (disabled)"}.` });
    res.json({ policy, message: "Return policy saved." });
  } catch (error) { res.status(400).json({ message: error.code === 11000 ? "A policy already exists for that category." : error.message }); }
};

export const deleteReturnPolicy = async (req, res) => {
  const policy = await ReturnPolicy.findByIdAndDelete(req.params.id);
  if (!policy) return res.status(404).json({ message: "Return policy not found." });
  await recordAdminAction({ actor: req.user.id, action: "return-policy.deleted", targetType: "return-policy", targetId: policy.id, summary: `Deleted the ${policy.category} return policy.` });
  res.json({ message: "Return policy deleted." });
};
