<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/TownYaar_Logo_Dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="frontend/public/TownYaar_Logo.png" />
    <img alt="TownYaar — Everything your town need" src="frontend/public/TownYaar_Logo.png" width="400" />
  </picture>
</p>

<h3 align="center">Everything Your Town Needs — Multi-City Hyperlocal Commerce Platform</h3>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=000" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=fff" />
  <img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=fff" />
  <img alt="Node.js & Express" src="https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=fff" />
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?style=flat-square&logo=mongodb&logoColor=fff" />
  <img alt="Socket.IO" src="https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=flat-square&logo=socketdotio&logoColor=fff" />
</p>

---

**TownYaar** is a full-stack, multi-city hyperlocal commerce platform ("small-town super app") featuring five dedicated role-based portals, a Global Master Catalog, branch-wise opening & weekly schedules, Dual-OTP pickup/delivery verification, real-time Socket.IO order dispatch, and an immutable `paise`-based Central Financial Ledger.

---

## Preview

<p align="center">
  <img alt="TownYaar Customer Storefront" src="docs/assets/storefront-preview.jpg" width="900" />
</p>

---

## Key Highlights

- **5 Role-Based Portals**: Dedicated workflows for Customers, Store Owners, Delivery Partners, City Admins, and Super Admins.
- **Dual Light & Dark Themes**:
  - **Light Theme**: Warm orange canvas (`#FFF5EC` → `#FFE7D1`) paired with signature brand orange (`#FF5A00`) accents and elevated cards.
  - **Dark Theme**: Obsidian black (`#060608` / `#121216`) paired with metallic gold (`#D4AF37` / `#F5C451`) accents and theme-aware transparent logos.
- **Animated Slide-Over Forms**: Creation, editing, CSV import, and payout settlement forms open inside smooth right-side drawers (`RightDrawer`) with complete field placeholders.
- **Branch-Wise Operating Hours**: Stores configure branch opening/closing times and custom day-by-day weekly schedules (`Mon`–`Sun`).
- **Dual-OTP Verification & COD Controls**: 4-digit Pickup OTP (Store → Rider) and Delivery OTP (Customer → Rider), plus city-level Rider COD Cash-in-Hand caps.
- **Immutable Central Financial Ledger**: Automated `paise`-level accounting splits every delivered order across Store Net Pay, Platform Commission, Delivery Margin, Rider Trip Earnings, and Rider COD Cash Debt.

---

## Portals & Routes

| Portal | Dashboard Route | Login Route | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **Customer Storefront** | `/` | `/login` | City selection, store & product search, variant selection, single-store cart, Leaflet address pin, COD / Doorstep UPI / Razorpay checkout, live order tracking, reviews |
| **Store Owner** | `/store-owner` | `/store-owner/login` | Executive **Overview** analytics & charts, live order alerts (sound + Socket.IO), Pickup OTP, inventory & variant editing, 1-click Master Catalog linking, Bulk CSV upload, multi-branch management with opening/weekly schedules, payout ledger |
| **Delivery Partner** | `/delivery-partner` | `/delivery-partner/login` | Online/offline toggle, COD Cash-in-Hand limit indicator, active trip queue, Pickup & Delivery OTP verification, Cash / Doorstep UPI QR collection, earnings ledger |
| **City Admin (Manager)** | `/admin` | `/admin/login` | City-scoped dispatch board, rider assignment, Rider COD cash deposit desk, trip earnings payouts, store approvals, Rider/Store provisioning |
| **Super Admin** | `/superadmin` | `/superadmin/login` | Multi-city analytics & charts, Cities & Pricing CRUD, Categories CRUD, Global Master Catalog (CRUD + Bulk CSV + Cloudinary), Store approvals & commission editing, dedicated **Payments** tab (Store Payouts + Rider Cash Desk & Earnings), User & Role management, Central Ledger, Global Platform Settings |

---

## Payment & Ledger Architecture

Every order calculates and locks pricing server-side in integer **paise** (`POST /api/v1/orders`):

1. **Checkout Modes**:
   - `cod` (Cash on Delivery) → `collected_cod` on delivery
   - `upi_on_delivery` (Doorstep UPI QR) → `collected_upi_doorstep` on delivery (settled directly to TownYaar merchant UPI)
   - `online` (Razorpay Prepaid) → verified via HMAC-SHA256 signature (`POST /api/v1/orders/:id/verify-payment`) → `paid`
2. **Delivery Settlement (`recordOrderDeliveryLedger`)**:
   - Once Delivery OTP is verified (`POST /api/v1/orders/:id/deliver`), immutable `LedgerEntry` records are inserted:
     - `STORE_ORDER_PAYABLE` (`credit` to Store) = `itemsTotalPaise - commissionPaise`
     - `PLATFORM_COMMISSION` (`credit` to Platform) = `Math.round(itemsTotalPaise * commissionPercent / 100)`
     - `PLATFORM_DELIVERY_MARGIN` (`credit` to Platform, when `deliveryFeePaise > riderPayoutPaise`)
     - `RIDER_TRIP_EARNING` (`credit` to Rider) = `city.defaultRiderPayoutPaise`
     - `RIDER_COD_COLLECTED` (`debit` to Rider, COD only) = `grandTotalPaise` (increments `riderProfile.cashInHandPaise`)
3. **Cash Desk & Payouts (`/api/v1/ledger`)**:
   - `POST /api/v1/ledger/store-payout` — Settle Store payable balance
   - `POST /api/v1/ledger/rider-deposit` — Record Rider COD cash deposit
   - `POST /api/v1/ledger/rider-payout` — Pay Rider trip earnings

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, Lucide React, Leaflet, Socket.IO Client
- **Backend**: Node.js, Express 4, TypeScript, Mongoose 8 (MongoDB), Zod, Socket.IO, JWT Auth, Multer, Cloudinary, `csv-parse`, Helmet, `express-rate-limit`

---

## Project Structure

```text
townyaar/
├── backend/
│   ├── src/
│   │   ├── config/          # DB connection & environment validation
│   │   ├── middleware/      # JWT auth, role guards, rate limiters, sanitization, error handler
│   │   ├── models/          # Mongoose schemas (City, Store, Order, LedgerEntry, OtpSession, etc.)
│   │   ├── routes/          # Express REST API routes (/api/v1/*)
│   │   ├── scripts/         # Seed scripts (seed.ts, seedCatalog.ts)
│   │   ├── services/        # Socket.IO auth/emitter, Ledger, Dispatch, Razorpay, TextBee SMS
│   │   └── utils/           # Geo distance, 6km grid, CSPRNG OTP & regex helpers
│   └── package.json
├── frontend/
│   ├── public/              # Brand logos (light & dark) & web manifest
│   ├── src/
│   │   ├── api/             # Fetch wrapper with JWT refresh & currency helpers
│   │   ├── components/      # BrandLogo, DashboardLayout, RightDrawer, OverviewCharts, etc.
│   │   ├── context/         # AppContext (auth, theme, city, cart, socket, toast)
│   │   └── pages/           # Role panels (customer, store, rider, cityManager, admin, auth)
│   └── package.json
├── docs/
│   ├── PRD.md
│   ├── ROADMAP.md
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── DEPLOYMENT.md
└── package.json             # Root monorepo dev & build scripts
```

---

## Quick Start

### 1. Prerequisites
- **Node.js** 18+ and **npm**
- **MongoDB** (local instance or MongoDB Atlas connection string)

### 2. Configure Environment
Create `backend/.env` (or copy from `backend/.env.example` if present):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/townyaar
JWT_SECRET=your_jwt_secret
JWT_REFRESH_SECRET=your_jwt_refresh_secret
CLIENT_ORIGIN=http://localhost:5173
OTP_DEV_ECHO=true

# Optional Integrations (SMS OTP, Payments, Storage, AI)
TEXTBEE_API_KEY=
TEXTBEE_DEVICE_ID=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
GEMINI_API_KEY=
OPENAI_API_KEY=
```

### 3. Install Dependencies

```bash
npm run install:all
```

### 4. Seed Sample Data (Optional)

```bash
npm run seed
```

### 5. Run Development Servers

Starts the Express API (`http://localhost:5000`) and Vite frontend (`http://localhost:5173`) concurrently:

```bash
npm run dev
```

### 6. Production Build

```bash
npm run build
```

---

## Documentation

- [Product Requirements Document (PRD)](docs/PRD.md)
- [Execution Roadmap](docs/ROADMAP.md)
- [Technical Architecture](docs/ARCHITECTURE.md)
- [Security Architecture & Controls](docs/SECURITY.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
