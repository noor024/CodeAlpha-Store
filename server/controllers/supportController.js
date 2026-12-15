import SupportTicket from "../models/SupportTicket.js";
import { recordAdminAction } from "../services/auditService.js";

const VALID_CATEGORIES = [
  "Order Issue",
  "Payment & Refund",
  "Return & Replacement",
  "Account & Wallet",
  "General",
];

export const createSupportTicket = async (req, res) => {
  try {
    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : "General";
    const subject = String(req.body.subject || "").trim();
    const message = String(req.body.message || "").trim();
    const orderId = String(req.body.orderId || "").trim().slice(0, 60);

    if (subject.length < 4 || subject.length > 140) {
      return res.status(400).json({ message: "Subject must be 4–140 characters." });
    }
    if (message.length < 10 || message.length > 1500) {
      return res.status(400).json({ message: "Please describe your issue in 10–1500 characters." });
    }

    const ticket = await SupportTicket.create({
      ticketId: `TKT-${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      user: req.user.id,
      orderId,
      category,
      subject,
      message,
      status: "Open",
    });

    return res.status(201).json({
      success: true,
      message: `Support ticket ${ticket.ticketId} created. Our team will respond shortly.`,
      ticket,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Could not create support ticket." });
  }
};

export const getMySupportTickets = async (req, res) => {
  try {
    const tickets = await SupportTicket.find({ user: req.user.id }).sort({ createdAt: -1 });
    return res.json({ success: true, tickets });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Could not load support tickets." });
  }
};

export const closeMySupportTicket = async (req, res) => {
  try {
    const ticket = await SupportTicket.findOne({ ticketId: req.params.ticketId, user: req.user.id });
    if (!ticket) return res.status(404).json({ message: "Support ticket not found." });
    ticket.status = ticket.status === "Resolved" ? "Open" : "Resolved";
    await ticket.save();
    return res.json({
      success: true,
      message: ticket.status === "Resolved" ? "Ticket marked as resolved." : "Ticket reopened.",
      ticket,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Could not update ticket." });
  }
};

export const getAllSupportTicketsAdmin = async (_req, res) => {
  try {
    const tickets = await SupportTicket.find()
      .populate("user", "name email phone")
      .sort({ createdAt: -1 });
    return res.json({ success: true, tickets });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Could not load support tickets." });
  }
};

export const replySupportTicketAdmin = async (req, res) => {
  try {
    const { status, adminReply = "" } = req.body;
    const allowedStatuses = ["Open", "In Progress", "Resolved"];
    const ticket = await SupportTicket.findOne({ ticketId: req.params.ticketId });
    if (!ticket) return res.status(404).json({ message: "Support ticket not found." });

    if (status && allowedStatuses.includes(status)) {
      ticket.status = status;
    }
    const cleanReply = String(adminReply || "").trim().slice(0, 1500);
    if (cleanReply) {
      ticket.adminReply = cleanReply;
      ticket.repliedAt = new Date();
      if (!status && ticket.status === "Open") ticket.status = "In Progress";
    }
    await ticket.save();
    await recordAdminAction({
      actor: req.user.id,
      action: "support.updated",
      targetType: "support-ticket",
      targetId: ticket.ticketId,
      summary: `Updated ticket ${ticket.ticketId} (${ticket.status})${cleanReply ? " with reply" : ""}.`,
    });
    const populated = await SupportTicket.findById(ticket._id).populate("user", "name email phone");
    return res.json({ success: true, message: "Support ticket updated.", ticket: populated });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Could not update support ticket." });
  }
};
