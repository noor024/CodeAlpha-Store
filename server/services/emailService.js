const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

export const sendEmail = async ({ to, subject, text }) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from || !to) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text: String(text || ""), html: `<div style="font-family:Arial,sans-serif;white-space:pre-line">${escapeHtml(text)}</div>` }),
    });
    if (!response.ok) console.error("Email delivery failed:", response.status, await response.text());
    return response.ok;
  } catch (error) {
    console.error("Email delivery failed:", error.message);
    return false;
  }
};

export const emailStatusUpdate = (order, extra = "") => sendEmail({
  to: order.customer?.email,
  subject: `CodeAlpha Store: ${extra || `order ${order.orderId} is ${order.status}`}`,
  text: `Hi ${order.customer?.fullName || "there"},\n\nYour order ${order.orderId} ${extra || `is now ${order.status}`} .\nPayment status: ${order.paymentStatus === "Paid" ? "Successful" : order.paymentStatus || "Pending"}\nOrder total: ₹${Number(order.total || 0).toLocaleString("en-IN")}\n\nThank you for shopping with CodeAlpha Store.`,
});
