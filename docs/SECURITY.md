# TownYaar — Security Architecture & Controls

This document details the security controls implemented across the TownYaar backend and frontend for production readiness.

---

## 1. Environment & Secret Management
Configured in [`backend/src/config/env.ts`](../backend/src/config/env.ts):
- **Fail-Fast Production Validation:** When `NODE_ENV=production`, startup aborts if:
  - `JWT_SECRET` or `JWT_REFRESH_SECRET` is missing, uses a dev default, or is shorter than 32 characters.
  - `JWT_SECRET` and `JWT_REFRESH_SECRET` are identical.
  - `MONGODB_URI` is not explicitly set.
- **OTP Echo Protection:** `otpDevEcho` is strictly forced to `false` in production (`!isProduction && process.env.OTP_DEV_ECHO !== 'false'`), and OTPs are never logged to stdout in production.
- **Multi-Origin CORS:** `CLIENT_ORIGIN` supports a comma-separated allowlist (`allowedOrigins`). Requests from unlisted browser origins are rejected.
- **Proxy Awareness:** `TRUST_PROXY` configures Express `trust proxy` (defaults to `1` in production) so `req.ip` and rate limiters work accurately behind reverse proxies (Render, Railway, Nginx, Cloudflare).

---

## 2. Authentication, OTP & Session Security
Implemented in [`backend/src/routes/auth.ts`](../backend/src/routes/auth.ts), [`backend/src/middleware/auth.ts`](../backend/src/middleware/auth.ts), and [`backend/src/utils/geo.ts`](../backend/src/utils/geo.ts):
- **CSPRNG OTP Generation:** 4-digit OTPs are generated via `crypto.randomInt(1000, 10000)` instead of `Math.random()`.
- **Constant-Time OTP Verification:** OTP comparison uses `crypto.timingSafeEqual` to prevent timing side-channel leaks.
- **Brute-Force Lockout:** `OtpSession` tracks `attempts`. After **5** failed verification attempts, the session is deleted and `429 Too Many Requests` is returned. Sessions expire automatically via MongoDB TTL (`5 minutes`).
- **Token Type Separation:** Access tokens carry `tokenType: 'access'` (2h expiry) and refresh tokens carry `tokenType: 'refresh'` (30d expiry), signed with separate secrets. A refresh token cannot be used as an access token and vice versa.
- **Token Revocation (`tokenVersion`):** Every `User` document has a `tokenVersion` counter included in issued JWTs. Calling `POST /api/v1/auth/logout` increments `tokenVersion`, immediately invalidating all existing access and refresh tokens for that user.
- **Concurrent Refresh Deduplication:** [`frontend/src/api/client.ts`](../frontend/src/api/client.ts) shares a single in-flight refresh promise (`inflightRefresh`) so parallel `401` responses do not trigger duplicate `/auth/refresh` requests.

---

## 3. HTTP Security Headers & Input Sanitization
Implemented in [`backend/src/index.ts`](../backend/src/index.ts), [`backend/src/middleware/security.ts`](../backend/src/middleware/security.ts), and [`frontend/vercel.json`](../frontend/vercel.json):
- **Helmet (Backend):** Enables `Content-Security-Policy` (`default-src 'none'; frame-ancestors 'none'`), HSTS (`max-age=31536000; includeSubDomains; preload` in production), and disables `x-powered-by`.
- **Frontend Security Headers (`vercel.json`):** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`, and `Strict-Transport-Security`.
- **NoSQL Injection & Prototype Pollution Sanitization:** `sanitizeInput` recursively strips keys starting with `$`, keys containing `.`, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`) from `req.body`, `req.query`, and `req.params`.
- **Payload Size Limits:** Express JSON and URL-encoded bodies are capped at `2mb`.
- **Error Masking:** [`backend/src/middleware/errorHandler.ts`](../backend/src/middleware/errorHandler.ts) converts Mongoose `CastError` to `400`, duplicate key `11000` to `409`, `MulterError` to `400`, and returns generic `'Internal server error'` for `500` errors in production.

---

## 4. Rate Limiting
Implemented in [`backend/src/middleware/security.ts`](../backend/src/middleware/security.ts):
| Limiter | Scope | Window | Max Requests |
| :--- | :--- | :--- | :--- |
| `globalApiLimiter` | `/api/*` | 15 min | 300 / IP |
| `authOtpLimiter` | `/auth/send-otp`, `/auth/verify-otp`, `/auth/refresh` | 15 min | 15 / IP |
| `aiChatLimiter` | `/ai/chat` | 15 min | 30 / IP |
| `uploadLimiter` | `/uploads/image` | 15 min | 25 / IP |

---

## 5. Authorization, IDOR & ReDoS Prevention
- **Order Access Control (`GET /api/v1/orders/:id`):** Restricted to the order's `customerId`, assigned `deliveryPartnerId`, owning `store_owner`, city-scoped `city_manager`, or `super_admin`.
- **Ledger Access Control (`GET /api/v1/ledger`):** `store_owner` queries with `entityId` are verified against stores owned by the authenticated user. `city_manager` rider payouts are scoped to the manager's city.
- **ReDoS Prevention:** Search queries in `stores.ts`, `products.ts`, and `masterCatalog.ts` escape user input with `escapeRegex()` and cap length at 80 characters before building `RegExp`.

---

## 6. Socket.IO Authentication & Room Authorization
Implemented in [`backend/src/services/socket.ts`](../backend/src/services/socket.ts) and [`frontend/src/context/AppContext.tsx`](../frontend/src/context/AppContext.tsx):
- The frontend passes the JWT in `socket.handshake.auth.token` and reconnects whenever `user?._id` changes.
- `io.use` verifies the JWT via `verifyAccessTokenAndLoadUser`.
- `canJoinRoom` enforces per-room authorization on `join`:
  - `city:<cityId>`: public catalog/store updates (valid `ObjectId` required).
  - `user:<id>`: matching authenticated user only.
  - `rider:<id>`: matching `delivery_partner` or admin.
  - `admin`: `super_admin` or `city_manager` only.
  - `store:<storeId>`: owning `store_owner` or admin.
  - `order:<orderId>`: order's customer, assigned rider, store owner, or admin.
  - `grid:<gridId>`: `super_admin` or assigned `city_manager`.

---

## 7. File Upload & Payment Security
- **Image Uploads ([`uploads.ts`](../backend/src/routes/uploads.ts)):** Enforces 5 MB limit, MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`), and binary magic-byte inspection (`hasValidImageMagicBytes`) before uploading to Cloudinary.
- **Razorpay ([`razorpay.ts`](../backend/src/services/razorpay.ts)):** Verifies payment signatures using `crypto.timingSafeEqual` on HMAC-SHA256 digests, enforces `PENDING_PAYMENT` state checks, and blocks sandbox payment bypasses in production.
- **External API Timeouts:** Razorpay, TextBee SMS, Gemini, and OpenAI HTTP requests use `AbortSignal.timeout` (12s–15s) to prevent hung connections.
