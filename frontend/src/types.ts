export type UserRole =
  | 'customer'
  | 'store_owner'
  | 'delivery_partner'
  | 'city_manager'
  | 'super_admin';

export interface PlatformConfig {
  brandName: string;
  tagline: string;
  upiId: string;
  upiMerchantName: string;
  supportPhone: string;
  supportEmail: string;
  defaultCurrencySymbol: string;
}

export interface IntegrationsConfig {
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  cloudinaryConfigured: boolean;
}

export interface City {
  _id: string;
  name: string;
  slug: string;
  state: string;
  pincode?: string;
  address?: string;
  center: { lat: number; lng: number };
  defaultDeliveryFeePaise: number;
  freeDeliveryAbovePaise: number;
  defaultCommissionPercent: number;
  defaultRiderPayoutPaise: number;
  riderCashLimitPaise: number;
  isActive: boolean;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface RiderProfile {
  isOnline: boolean;
  vehicleType: 'bike' | 'scooter' | 'cycle' | 'ev';
  vehicleNumber: string;
  cashInHandPaise: number;
  earningsBalancePaise: number;
  totalDeliveries: number;
  location?: { type: 'Point'; coordinates: [number, number] };
  gridId?: string;
  lastLocationAt?: string;
}

export interface User {
  _id: string;
  phone: string;
  name: string;
  email?: string;
  role: UserRole;
  cityId?: string | City;
  assignedGridIds?: string[];
  isActive: boolean;
  riderProfile?: RiderProfile;
}

export interface MasterProduct {
  _id: string;
  name: string;
  brand: string;
  barcode?: string;
  categoryId: Category | string;
  description: string;
  imageUrl: string;
  images?: string[];
  defaultUnit: string;
  defaultVariants: Array<{ label: string; mrpPaise: number }>;
  tags: string[];
  isActive: boolean;
}

export type WeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface StoreDaySchedule {
  day: WeekDay;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export interface Store {
  _id: string;
  ownerId: User | string;
  cityId: City | string;
  categoryId: Category | string;
  name: string;
  slug: string;
  description: string;
  phone: string;
  address: string;
  imageUrl: string;
  location: { type: 'Point'; coordinates: [number, number] };
  deliveryRadiusKm: number;
  avgPrepMinutes: number;
  openingTime?: string;
  closingTime?: string;
  weeklySchedule?: StoreDaySchedule[];
  commissionPercent: number;
  fssaiNumber?: string;
  isOpen: boolean;
  isApproved: boolean;
  isFeatured: boolean;
  ratingAvg: number;
  ratingCount: number;
  payableBalancePaise: number;
  totalSalesPaise: number;
  distanceKm?: number | null;
  gridId?: string;
  sameGrid?: boolean;
  isWithinRadius?: boolean;
}

export interface ProductVariant {
  _id: string;
  label: string;
  mrpPaise: number;
  pricePaise: number;
  stock: number;
  isAvailable: boolean;
}

export interface StoreProduct {
  _id: string;
  storeId: string | Store;
  cityId: string;
  masterProductId?: string;
  categoryId: Category | string;
  name: string;
  brand: string;
  barcode?: string;
  description: string;
  imageUrl: string;
  images?: string[];
  variants: ProductVariant[];
  isAvailable: boolean;
  ratingAvg?: number;
  ratingCount?: number;
}

export interface ProductReview {
  _id: string;
  storeProductId: string;
  orderId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  photos: string[];
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface Address {
  _id: string;
  userId: string;
  cityId: string;
  label: string;
  recipientName?: string;
  recipientPhone?: string;
  fullAddress: string;
  landmark: string;
  cityName?: string;
  state?: string;
  pincode?: string;
  location: { lat: number; lng: number };
  isDefault: boolean;
}

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PENDING_SHOP_ACCEPTANCE'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED';

export interface Order {
  _id: string;
  orderNumber: string;
  cityId: City | string;
  customerId: User | string;
  storeId: Store | string;
  deliveryPartnerId?: User | string;
  items: Array<{
    storeProductId: string;
    variantId: string;
    name: string;
    variantLabel: string;
    imageUrl: string;
    unitPricePaise: number;
    quantity: number;
    lineTotalPaise: number;
  }>;
  customNote: string;
  pricing: {
    itemsTotalPaise: number;
    deliveryFeePaise: number;
    commissionPercent: number;
    commissionPaise: number;
    storeNetPaise: number;
    riderPayoutPaise: number;
    grandTotalPaise: number;
  };
  paymentMethod: 'cod' | 'upi_on_delivery' | 'online';
  paymentStatus: 'pending' | 'paid' | 'collected_cod' | 'collected_upi_doorstep' | 'refunded' | 'failed';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: OrderStatus;
  pickupOtp: string;
  deliveryOtp: string;
  deliveryAddress: {
    label: string;
    fullAddress: string;
    landmark: string;
    lat: number;
    lng: number;
    distanceKm: number;
  };
  storeGridId?: string;
  customerGridId?: string;
  riderToStoreKm?: number;
  totalTripKm?: number;
  riderAcceptedAt?: string;
  statusHistory: Array<{
    status: OrderStatus;
    note: string;
    at: string;
  }>;
  review?: {
    rating: number;
    comment: string;
  };
  createdAt: string;
}

export interface LedgerEntry {
  _id: string;
  cityId: City | string;
  orderId?: { _id: string; orderNumber: string; paymentMethod: string; paymentStatus: string };
  entityType: 'store' | 'rider' | 'platform';
  entityId?: string;
  entryType: string;
  direction: 'credit' | 'debit';
  amountPaise: number;
  note: string;
  createdAt: string;
}

export interface GridCell {
  gridId: string;
  row: number;
  col: number;
  sizeKm: number;
  center: { lat: number; lng: number };
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
}

export interface ActivityLogItem {
  _id: string;
  cityId?: string;
  gridId?: string;
  orderId?: string;
  storeId?: string;
  actorRole: UserRole | 'system';
  actorName: string;
  action: string;
  message: string;
  location?: { lat: number; lng: number };
  createdAt: string;
}
