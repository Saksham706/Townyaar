import { Schema, model, Document, Types } from 'mongoose';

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

export type PaymentMethod = 'cod' | 'upi_on_delivery' | 'online';
export type PaymentStatus = 'pending' | 'paid' | 'collected_cod' | 'collected_upi_doorstep' | 'refunded' | 'failed';

export interface IOrderItem {
  storeProductId: Types.ObjectId;
  variantId: Types.ObjectId;
  name: string;
  variantLabel: string;
  imageUrl: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
}

export interface IOrder extends Document {
  orderNumber: string;
  cityId: Types.ObjectId;
  customerId: Types.ObjectId;
  storeId: Types.ObjectId;
  deliveryPartnerId?: Types.ObjectId;
  items: IOrderItem[];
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
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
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
  riderAcceptedAt?: Date;
  statusHistory: Array<{
    status: OrderStatus;
    note: string;
    actorId?: Types.ObjectId;
    at: Date;
  }>;
  cancellationReason?: string;
  review?: {
    rating: number;
    comment: string;
    createdAt: Date;
  };
  ledgerRecorded: boolean;
  customerDeletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    storeProductId: { type: Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    variantId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    variantLabel: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    unitPricePaise: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineTotalPaise: { type: Number, required: true },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    items: { type: [OrderItemSchema], required: true },
    customNote: { type: String, default: '' },
    pricing: {
      itemsTotalPaise: { type: Number, required: true },
      deliveryFeePaise: { type: Number, required: true },
      commissionPercent: { type: Number, required: true },
      commissionPaise: { type: Number, required: true },
      storeNetPaise: { type: Number, required: true },
      riderPayoutPaise: { type: Number, required: true },
      grandTotalPaise: { type: Number, required: true },
    },
    paymentMethod: {
      type: String,
      enum: ['cod', 'upi_on_delivery', 'online'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'collected_cod', 'collected_upi_doorstep', 'refunded', 'failed'],
      default: 'pending',
    },
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    status: {
      type: String,
      enum: [
        'PENDING_PAYMENT',
        'PENDING_SHOP_ACCEPTANCE',
        'ACCEPTED',
        'PREPARING',
        'READY_FOR_PICKUP',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'REJECTED',
        'CANCELLED',
      ],
      default: 'PENDING_SHOP_ACCEPTANCE',
      index: true,
    },
    pickupOtp: { type: String, required: true },
    deliveryOtp: { type: String, required: true },
    deliveryAddress: {
      label: { type: String, required: true },
      fullAddress: { type: String, required: true },
      landmark: { type: String, default: '' },
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      distanceKm: { type: Number, default: 1 },
    },
    storeGridId: { type: String, index: true },
    customerGridId: { type: String, index: true },
    riderToStoreKm: { type: Number },
    totalTripKm: { type: Number },
    riderAcceptedAt: { type: Date },
    statusHistory: [
      {
        status: { type: String, required: true },
        note: { type: String, default: '' },
        actorId: { type: Schema.Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
    cancellationReason: { type: String },
    review: {
      rating: { type: Number, min: 1, max: 5 },
      comment: { type: String, default: '' },
      createdAt: { type: Date },
    },
    ledgerRecorded: { type: Boolean, default: false },
    customerDeletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

export const Order = model<IOrder>('Order', OrderSchema);
