export const credentials = () => {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: secret } = process.env;
  const validKeyId = /^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId || "");
  const validSecret = Boolean(secret?.trim()) && !/(?:\.\.\.|your_|placeholder)/i.test(secret);
  if (!validKeyId || !validSecret) {
    const error = new Error("Add a real matching Razorpay Key ID and Key Secret to the project root .env, then restart the API.");
    error.statusCode = 503;
    throw error;
  }
  return { keyId, secret };
};

export const razorpayRequest = async (path, method, payload) => {
  const { keyId, secret } = credentials();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`, "Content-Type": "application/json" },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(response.status === 401
      ? "Razorpay rejected the configured credentials. Check the matching Key ID and Key Secret."
      : data.error?.description || "Razorpay request failed.");
    error.statusCode = response.status === 401 ? 503 : 502;
    throw error;
  }
  return data;
};

export const refundPayment = (paymentId, amountPaise) => razorpayRequest(
  `/payments/${encodeURIComponent(paymentId)}/refund`, "POST", { amount: amountPaise }
);
