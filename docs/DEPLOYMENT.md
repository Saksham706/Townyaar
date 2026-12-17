# TownYaar — Production Deployment Guide

This guide covers deploying the TownYaar backend (Node.js/Express + Socket.IO + MongoDB) and frontend (React/Vite) to production.

---

## 1. Prerequisites
- **MongoDB Atlas** cluster (or managed MongoDB 6+/7+) with network access configured for your backend host.
- **Backend Host** supporting Node.js 18+ and WebSockets (e.g., Render, Railway, Fly.io, DigitalOcean App Platform, or a VPS with Nginx).
- **Frontend Host** (e.g., Vercel — preconfigured via [`frontend/vercel.json`](../frontend/vercel.json)).
- **Integrations:**
  - **TextBee** (`textbee.dev`) or a DLT-registered SMS provider for OTPs.
  - **Cloudinary** for persistent product/store/review image storage.
  - **Razorpay** for live online payments (optional if using COD / Doorstep UPI only).

---

## 2. Backend Environment Variables (`backend/.env`)

Configure these in your backend hosting provider's environment settings:

```env
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/townyaar?retryWrites=true&w=majority

# Generate two distinct >= 32-character random secrets:
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=<64-char-random-hex>
JWT_REFRESH_SECRET=<different-64-char-random-hex>

# Comma-separated list of allowed frontend origins (no trailing slashes)
CLIENT_ORIGIN=https://your-app.vercel.app,https://townyaar.com
TRUST_PROXY=1

# Strictly false in production
OTP_DEV_ECHO=false

# SMS OTP (TextBee)
TEXTBEE_API_KEY=<your_textbee_api_key>
TEXTBEE_DEVICE_ID=<your_textbee_device_id>

# Cloudinary (recommended for production image uploads)
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>

# Razorpay (required for online checkout in production)
RAZORPAY_KEY_ID=<rzp_live_key_id>
RAZORPAY_KEY_SECRET=<rzp_live_key_secret>
RAZORPAY_WEBHOOK_SECRET=<webhook_secret>

# Optional AI Shopping Assistant (YaarAI)
GEMINI_API_KEY=
OPENAI_API_KEY=
```

### Build & Start Commands (Backend)
- **Build:** `npm --prefix backend install && npm --prefix backend run build`
- **Start:** `npm --prefix backend run start` (`node dist/index.js`)
- **Health Check Path:** `/api/v1/health` (returns `200` when MongoDB is connected, `503` if degraded).

---

## 3. Frontend Deployment (Vercel)

Set the following environment variables in Vercel (or your static host):

```env
VITE_API_BASE_URL=https://api.yourdomain.com/api/v1
VITE_SOCKET_URL=https://api.yourdomain.com
VITE_APP_NAME=TownYaar
```

- **Root Directory:** `frontend`
- **Build Command:** `npm run build` (`tsc -b && vite build`)
- **Output Directory:** `dist`
- [`frontend/vercel.json`](../frontend/vercel.json) automatically configures SPA rewrites and production security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`).

---

## 4. Initial Super Admin Bootstrap
1. On a fresh database with no `super_admin` user, navigate to `/superadmin/login` on your deployed frontend.
2. Enter your mobile number, verify the OTP, and enter your full name to bootstrap the first `super_admin` account.
3. Once one `super_admin` exists, self-registration for `super_admin` and `city_manager` is automatically locked down.

---

## 5. Pre-Launch Checklist
- [ ] `NODE_ENV=production` and `OTP_DEV_ECHO=false` set on backend.
- [ ] `JWT_SECRET` and `JWT_REFRESH_SECRET` are distinct, 32+ random characters.
- [ ] `CLIENT_ORIGIN` matches the exact `https://` frontend domain(s).
- [ ] Cloudinary credentials configured (avoids storing base64 data URLs in MongoDB).
- [ ] TextBee Android device is online with battery optimization disabled (or DLT SMS gateway configured).
- [ ] `/api/v1/health` returns `{"status":"ok"}` over HTTPS.
- [ ] WebSocket connection succeeds in browser DevTools (`wss://...` without CORS errors).
