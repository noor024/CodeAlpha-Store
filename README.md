# CodeAlpha Store

A React storefront with a Node.js, Express, and MongoDB API.

## Features

- Responsive product catalog with search, category, brand, price, rating, availability, and sort filters
- Product details, account-specific shopping carts, checkout, and order tracking
- Account wishlist, target-price alerts, and related-product recommendations
- Verified-purchase product reviews with customer ratings
- Server-validated checkout coupons: `WELCOME10` (10% off, up to ₹500, ₹999 minimum) and `FLAT200` (₹200 off, ₹1,999 minimum)
- Customer and admin roles with tab-isolated login sessions
- Seller accounts with their own product catalog and seller-scoped orders
- Admin dashboard for store-wide products, customers, orders, and order status
- Separate fulfillment orders when a cart contains products from multiple sellers
- COD and Razorpay hosted checkout for test payments, with server-side amount and signature verification
- Seller revenue chart, low-stock overview, and CSV order report
- Customer return requests with admin review and Razorpay refunds for eligible paid orders
- Admin review moderation and coupon management
- Product image upload with browser-side compression
- Transactional order, status, return, and price-alert emails when Resend is configured
- Configurable API and frontend origins for local and hosted environments

## Run locally

1. Install dependencies in `client` and `server` with `npm install`.
2. Copy the root `.env.example` to `.env` and set MongoDB, JWT, admin setup, and (optionally) Razorpay test key values.
3. Copy `client/.env.example` to `client/.env` if the API is not at its local default.
4. Start the API with `npm run dev` from `server`.
5. Start the storefront with `npm run dev` from `client`.

The API health endpoint is `http://localhost:5000/api/health`.

## Admin setup

Create a normal account first, then send `POST /api/auth/setup-admin` with its email and `ADMIN_SETUP_KEY`. Admin status is restricted to that one-time setup flow; public registration creates customer accounts.

## Deployment settings

- `MONGO_URI`: MongoDB connection string
- `JWT_SECRET`: private signing key for authentication tokens
- `ADMIN_SETUP_KEY`: one-time key for creating the initial admin
- `PORT`: API port (defaults to `5000`)
- `CLIENT_ORIGIN`: allowed storefront origin for CORS
- `VITE_API_URL`: API base URL, including `/api`
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: Razorpay test credentials; keep the secret only in the server environment
- `RESEND_API_KEY` and `EMAIL_FROM`: optional Resend email delivery configuration

Without Razorpay keys, checkout offers Cash on Delivery only. Add test credentials to `.env` to enable Razorpay hosted checkout; its configured payment options appear in the gateway UI. Use Razorpay test credentials and test payment instruments during development. Price alerts are shown in the signed-in store when the target is reached. Admin-approved Razorpay refunds require valid credentials and a linked payment ID; Cash on Delivery refunds are handled manually by the administrator. Product images are compressed in the browser and stored with product records in MongoDB.
