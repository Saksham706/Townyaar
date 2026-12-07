# TownYaar — Your Town. Your People. Your App.

A multi-city hyperlocal commerce platform ("small-town super app") with dedicated role-based portals, a global Master Catalog, own delivery fleet dispatch, Dual-OTP verification, and a Central Financial Ledger.

## Architecture & Panels
- **Customer Storefront (`/`)**: Multi-city store & product discovery, variants, single-store cart, OpenStreetMap/Leaflet address pinning, COD / Doorstep UPI / Online checkout, live order tracking, Delivery OTP, and reviews.
- **Store Owner Portal (`/store`)**: Multi-store branch management (`1 Owner → N Stores`), real-time Socket.IO order alerts, Pickup OTP, 1-click Master Catalog linking, custom products, bulk CSV import, and payout ledger.
- **Delivery Partner Portal (`/rider`)**: Online/offline toggle, COD Cash-in-Hand limit tracking, city trip queue, Pickup & Delivery OTP verification, Cash / Doorstep UPI QR collection, and earnings ledger.
- **City Manager Portal (`/city-manager`)**: City-scoped live dispatch board, rider assignment, rider COD cash deposit desk, and store approval management.
- **Super Admin Portal (`/admin`)**: Multi-city setup, Categories CRUD, Global Master Catalog (CRUD + Bulk CSV + Cloudinary uploads), store payout settlements, user role management, Central Ledger, and dynamic Platform Settings.

## Documentation
- [Product Requirements Document (PRD)](docs/PRD.md)
- [Execution Roadmap](docs/ROADMAP.md)
- [Technical Architecture](docs/ARCHITECTURE.md)

## Quick Start
1. Copy `backend/.env.example` to `backend/.env` and configure `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and optional `CLOUDINARY_*` / `RAZORPAY_*` credentials.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. (Optional) Seed sample Uttarakhand multi-city starter data:
   ```bash
   npm run seed
   ```
4. Run both backend API (`:5000`) and frontend (`:5173`):
   ```bash
   npm run dev
   ```
