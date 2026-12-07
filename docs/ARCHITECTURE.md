# TownYaar — Technical Architecture

## 1. Repository Structure
```text
townyaar/
├── docs/                   # PRD, Roadmap, Architecture
├── backend/                # Node.js + Express + TypeScript + Mongoose + Socket.IO
│   ├── src/
│   │   ├── config/         # Env, DB connection
│   │   ├── models/         # Mongoose schemas (all multi-city scoped)
│   │   ├── middleware/     # JWT Auth, RBAC, Error handler, Validation
│   │   ├── routes/         # /api/v1/* REST endpoints
│   │   ├── services/       # Pricing, Ledger, OTP, Socket emitter
│   │   ├── scripts/        # Seed script (Ramnagar, Almora, Haldwani, Kashipur)
│   │   └── index.ts        # Express + HTTP + Socket.IO entry point
└── frontend/               # React + Vite + TypeScript + Tailwind CSS + Leaflet
    └── src/
        ├── api/            # Typed Axios/fetch client + token refresh
        ├── context/        # Auth, City, Cart, Socket contexts
        ├── components/     # Shared UI, Map Picker, Badges, Nav
        └── pages/
            ├── customer/   # Customer Storefront, Cart, Checkout, Tracking
            ├── store/      # Store Owner Multi-Store Dashboard & Inventory
            ├── rider/      # Delivery Partner Mobile-First App
            ├── cityManager/# City Dispatch, Store Approvals & Cash Desk
            └── admin/      # Super Admin, Master Catalog, Ledger & Settlements
```

---

## 2. Core MongoDB Collections

1. **`City`**: `name`, `slug`, `state`, `center: { lat, lng }`, `defaultDeliveryFeePaise`, `freeDeliveryAbovePaise`, `defaultCommissionPercent`, `riderCashLimitPaise`, `isActive`
2. **`User`**: `phone` (unique), `name`, `email`, `role` (`customer | store_owner | delivery_partner | city_manager | super_admin`), `cityId`, `isActive`, `riderProfile: { isOnline, vehicleType, vehicleNumber, cashInHandPaise, earningsBalancePaise, totalDeliveries }`
3. **`Category`**: `name`, `slug`, `icon`, `sortOrder`, `isActive`
4. **`MasterProduct`**: `name`, `brand`, `barcode` (unique sparse), `categoryId`, `description`, `imageUrl`, `defaultUnit`, `defaultVariants: [{ label, mrpPaise }]`, `isActive`
5. **`Store`**: `ownerId`, `cityId`, `categoryId`, `name`, `slug`, `description`, `address`, `location` (GeoJSON Point + `2dsphere` index), `deliveryRadiusKm`, `commissionPercent`, `isOpen`, `isApproved`, `fssaiNumber`, `ratingAvg`, `ratingCount`, `payableBalancePaise`
6. **`StoreProduct`**: `storeId`, `cityId`, `masterProductId` (optional), `categoryId`, `name`, `brand`, `barcode`, `imageUrl`, `description`, `variants: [{ _id, label, mrpPaise, pricePaise, stock, isAvailable }]`, `isAvailable`
7. **`Address`**: `userId`, `cityId`, `label`, `fullAddress`, `landmark`, `location: { lat, lng }`, `isDefault`
8. **`Order`**: `orderNumber`, `cityId`, `customerId`, `storeId`, `deliveryPartnerId`, `items`, `customNote`, `pricing: { itemsTotalPaise, deliveryFeePaise, commissionPaise, riderPayoutPaise, grandTotalPaise }`, `paymentMethod` (`cod | upi_on_delivery | online`), `paymentStatus`, `razorpayOrderId`, `razorpayPaymentId`, `status`, `pickupOtp`, `deliveryOtp`, `deliveryAddress`, `statusHistory`, `review`
9. **`LedgerEntry`**: Immutable financial audit log (`cityId`, `orderId`, `entityType: store | rider | platform`, `entityId`, `entryType`, `amountPaise`, `direction: credit | debit`, `note`, `createdBy`)

---

## 3. Real-Time Socket.IO Events
- Rooms: `city:{cityId}`, `store:{storeId}`, `rider:{riderId}`, `user:{userId}`, `order:{orderId}`
- Server → Client events:
  - `order:created` (notifies Store Owner & City Manager)
  - `order:updated` (notifies Customer, Store, Rider, City Manager)
  - `rider:assigned` (notifies Rider, Store, Customer)
  - `rider:status` (notifies City Manager)
