# TownYaar — Updated Execution Roadmap (All Phases)

This roadmap reconciles the original 30-page vision into a build-ready sequence reflecting **own delivery partners**, **mobile OTP auth**, **Master Catalog**, and **parallel legal/payment readiness**.

---

## Phase 0 — Research, Legal Name Check & Spec Lock (Week 1)
- **Product & Tech:** Lock `PRD.md`, `ARCHITECTURE.md`, multi-city `cityId` schema, Master Catalog schema, and Central Ledger rules.
- **Business & Legal (Parallel):**
  - Run IP India Trademark search & MCA company name check for **TownYaar**.
  - Purchase `townyaar.in` and `townyaar.com` domains immediately.
  - Interview 15–20 Ramnagar shops (Grocery, Bakery, Restaurant) and 30–50 residents/tourists/resorts.
  - Initiate TRAI DLT registration for OTP SMS templates.

## Phase 1 — Core Foundation, Auth & Multi-City Setup (Week 2)
- Monorepo setup (`backend` Node/Express/TS/MongoDB + `frontend` React/Vite/Tailwind/TS).
- Mobile Number + OTP authentication (`/auth/send-otp`, `/auth/verify-otp`) with JWT Access + Refresh tokens.
- 5-role RBAC middleware (`customer`, `store_owner`, `delivery_partner`, `city_manager`, `super_admin`).
- Multi-city (`Cities`) & `Categories` management.

## Phase 2 — Master Catalog & Store Owner Multi-Store Panel (Weeks 3–4)
- **Master Catalog:** Global `MasterProduct` library with Barcode lookup, variant support, image upload (Cloudinary), and **Bulk CSV Importer**.
- **Store Owner Panel:** 1 Owner → Multiple Stores (`Ramnagar Grocery`, `Almora Grocery`), 1-click Master Catalog linking, custom pricing/stock, 1-tap `In Stock / Out of Stock` toggle.
- **Ops:** Collect product lists / menu photos from first 5–10 Ramnagar shops and bulk-import via CSV.

## Phase 3 — Customer Storefront & Geolocation (Weeks 5–6)
- Mobile-first PWA storefront scoped by selected `cityId`.
- Store discovery, search across stores & products, variant selector, custom order note fallback, single-store cart.
- OpenStreetMap + Leaflet interactive pin-drop address picker + saved customer addresses (`2dsphere` coordinates & store delivery radius checks).

## Phase 4 — Checkout, Payments & Business Entity Setup (Weeks 7–8)
- Checkout supporting **COD**, **Doorstep UPI QR**, and **Razorpay Online Payment** (with backend signature/webhook verification).
- **Legal/Banking Sync (Must run in Weeks 4–8):** Incorporate entity (Pvt Ltd / Sole Prop for pilot), open Current Bank Account, submit Razorpay Business KYC so live online payments are active before Beta.
- Order history, itemized invoices, and cancellation policies.

## Phase 5 — Store Live Order Management (Week 9)
- Real-time Socket.IO incoming order queue with **audio alert chime** + browser push alerts.
- Accept/Reject workflow, `PREPARING` → `READY_FOR_PICKUP`, **Pickup OTP** generation.
- Train first 5–10 Ramnagar shopkeepers on the Store Panel.

## Phase 6 — Own Delivery Partner Panel & City Dispatch (Week 10)
- **Delivery Partner Panel (`/rider`):** Online/Offline toggle, Cash-in-Hand limit bar, trip acceptance, map link, **Pickup OTP** verification, **Delivery OTP** verification, COD Cash vs. Doorstep UPI collection, daily earnings ledger.
- **City Manager Panel (`/city-manager`):** City-scoped dispatch board (assign/reassign riders), rider cash deposit desk, store approval queue.

## Phase 7 — Super Admin, Central Ledger & Analytics (Week 11)
- **Super Admin Panel (`/admin`):** Multi-city fee/commission rules, global Master Catalog CRUD/CSV, user role management, immutable `LedgerEntry` audit log, Store Payout settlement execution, platform analytics.

## Phase 8 — Geolocation Precision, Testing & Beta Launch (Weeks 12–14)
- Verify Ramnagar delivery zones, store radius polygons/km, and road-distance fee multipliers.
- End-to-end QA across all 5 panels, load/security testing, and MongoDB backup verification.
- Launch Beta with 5–10 Ramnagar stores, 2–3 TownYaar riders, and 15–20 beta customers.

## Phase 9 — Official Ramnagar Launch (Weeks 15–16)
- Fix Beta UX issues, onboard 15–20 stores, launch QR standees at shops/resorts, WhatsApp local campaigns, and official public launch in Ramnagar.

## Phase 10 — Post-Launch Expansion (Months 5–8)
- Dedicated React Native / Flutter Mobile Apps (consuming the existing `/api/v1/*` backend).
- Expand to Almora, Haldwani, and Kashipur via City Managers.
- Add Auto-Dispatch algorithms, Subscription plans (TownYaar Pass / Store Featured Ads), Coupons & Referral system, and future local services (Taxi, Hotel, Safari, Electricians, Plumbers, Gas/Water delivery).
