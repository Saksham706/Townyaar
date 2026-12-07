# TownYaar — Product Requirements Document (PRD)

**Tagline:** Your Town. Your People. Your App.  
**Target Launch Town:** Ramnagar, Uttarakhand (expanding to Almora, Haldwani, Kashipur)

---

## 1. Vision & Strategic Decisions
TownYaar is a multi-city hyperlocal commerce platform ("small-town super app") connecting local customers, tourists, and resorts with neighborhood shops and TownYaar's dedicated delivery fleet.

### Confirmed Architecture & Product Decisions
1. **Own Delivery Fleet from Day 1:** TownYaar operates its own delivery partners rather than relying on shop staff, ensuring predictable SLAs, Dual-OTP chain of custody, and centralized COD/UPI settlement.
2. **Web-First PWA → Native Mobile App:** Launch first as a mobile-first React PWA backed by a stateless, versioned REST + Socket.IO API (`/api/v1/*`) so future React Native / Flutter apps reuse 100% of the backend logic.
3. **Mobile Phone + OTP Authentication:** Passwordless 10-digit mobile + OTP authentication for all roles (with JWT Access + Refresh tokens).
4. **Master Catalog + Bulk Onboarding:** A global `MasterProduct` SKU library (shared names, brands, barcodes, images, units) so stores only map price and stock—supported by CSV bulk import and barcode lookup.
5. **Single-Store Cart (MVP):** Each checkout belongs to a single store to prevent split-delivery friction and conflicting acceptance states.
6. **Central Financial Ledger & Dual OTP:** Every rupee (item total, delivery fee, platform commission, rider payout, COD cash-in-hand) is recorded as an immutable ledger entry upon verified `DELIVERED` state.

---

## 2. The 5 Role Panels

| Panel | Route | Primary Responsibilities |
| :--- | :--- | :--- |
| **1. Customer App** | `/` | City selection, store & product search, variant selection, custom note fallback, Leaflet map address pin, single-store cart, COD / Doorstep UPI / Online checkout, real-time Socket.IO tracking, Delivery OTP, ratings & reviews. |
| **2. Store Owner Panel** | `/store` | Multi-store switcher (1 owner → N stores), live incoming order alerts, Accept/Reject, `PREPARING` → `READY_FOR_PICKUP`, Pickup OTP verification, Master Catalog 1-click linking, quick out-of-stock toggle, payout ledger. |
| **3. Delivery Partner Panel** | `/rider` | Online/Offline toggle, COD Cash-in-Hand limit meter, accept/view assigned trips, map navigation links, Pickup OTP entry, Delivery OTP + COD Cash / Doorstep UPI collection, daily earnings & deposit history. |
| **4. City Manager Panel** | `/city-manager` | Scoped strictly to assigned `cityId`. Live dispatch board (assign/reassign online riders), store approval & KYC verification, Rider COD cash deposit desk, city GMV/order analytics. |
| **5. Super Admin Panel** | `/admin` | Multi-city CRUD & fee/commission config, **Master Catalog Manager** (CRUD + Bulk CSV import + Barcode search), global store/owner & category management, user role promotion, central ledger & store payout settlements. |

---

## 3. Order Lifecycle State Machine

```text
PENDING_PAYMENT (Online only)
       │ (Payment Verified)
       ▼
PENDING_SHOP_ACCEPTANCE ──(Reject / Timeout)──▶ REJECTED (Auto-Refund if Prepaid)
       │ (Shop Accepts)
       ▼
ACCEPTED ──▶ PREPARING ──▶ READY_FOR_PICKUP
                                 │ (Rider Assigned + Pickup OTP Verified)
                                 ▼
                            OUT_FOR_DELIVERY
                                 │ (Delivery OTP Verified + COD/UPI Confirmed)
                                 ▼
                             DELIVERED ──▶ Ledger Entries Created
```

Cancellation is allowed by Customer before `OUT_FOR_DELIVERY` (or by Admin/City Manager with audit reason).

---

## 4. Central Payment & COD Ledger Model

All currency values are stored in **integer paise** (`₹500.00 = 50000`) to avoid floating-point rounding errors.

- **Example Order:** Items ₹500 + Delivery Fee ₹30 = ₹530 | Commission 10% (₹50) | Rider Payout ₹25.
- **Prepaid (Razorpay):** TownYaar collects ₹530 → on `DELIVERED`, credits Store Payable `+₹450`, Rider Earnings `+₹25`, Platform Fee `+₹55` (gross before PG fee).
- **Cash on Delivery (COD):** Rider picks up via `Pickup OTP` without paying the shop → collects ₹530 from customer via Cash or TownYaar Dynamic UPI QR → on `DELIVERED`:
  - Store Payable: `+₹450`
  - Rider Earnings: `+₹25`
  - Rider `cashInHand` (Cash Collected): `+₹530` (if Cash) or `+₹0` (if Doorstep UPI QR)
- **COD Cash Limit Guardrail:** If a rider's `cashInHand >= city.riderCashLimitPaise` (e.g., ₹2,000), the system blocks new COD trips until the rider deposits cash with the City Manager / Admin.

---

## 5. Unit Economics & Compliance Checklist (Pre-Launch)
- **Minimum Order / Delivery Fee Slab:** Configure per city (e.g., ₹25 delivery fee, free above ₹299) so low-AOV orders remain profitable.
- **Merchant Onboarding KYC:** Owner Aadhaar/PAN, Shop Photo, Bank Account/UPI, **FSSAI License** (for Grocery/Restaurants/Bakeries/Sweets), signed commission terms.
- **Legal & TRAI DLT:** Complete IP India Trademark + MCA check, purchase `.in` / `.com` domain, register DLT sender ID for India SMS OTPs, and complete CA consultation on GST Section 9(5) / e-commerce TCS.
