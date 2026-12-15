import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import {
  closeMySupportTicket,
  createSupportTicket,
  getAllSupportTicketsAdmin,
  getMySupportTickets,
  replySupportTicketAdmin,
} from "../controllers/supportController.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/", createSupportTicket);
router.get("/mine", getMySupportTickets);
router.put("/:ticketId/toggle", closeMySupportTicket);

router.get("/admin/all", adminMiddleware, getAllSupportTicketsAdmin);
router.put("/admin/:ticketId", adminMiddleware, replySupportTicketAdmin);

export default router;
