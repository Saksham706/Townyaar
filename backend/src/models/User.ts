import { Schema, model, Document, Types } from 'mongoose';

export type UserRole =
  | 'customer'
  | 'store_owner'
  | 'delivery_partner'
  | 'city_manager'
  | 'super_admin';

export interface IRiderProfile {
  isOnline: boolean;
  vehicleType: 'bike' | 'scooter' | 'cycle' | 'ev';
  vehicleNumber: string;
  cashInHandPaise: number;
  earningsBalancePaise: number;
  totalDeliveries: number;
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  gridId?: string;
  lastLocationAt?: Date;
}

export interface IUser extends Document {
  phone: string;
  name: string;
  email?: string;
  role: UserRole;
  cityId?: Types.ObjectId;
  assignedGridIds?: string[];
  isActive: boolean;
  tokenVersion: number;
  wishlist?: Types.ObjectId[];
  riderProfile?: IRiderProfile;
  createdAt: Date;
  updatedAt: Date;
}

const RiderProfileSchema = new Schema<IRiderProfile>(
  {
    isOnline: { type: Boolean, default: false },
    vehicleType: {
      type: String,
      enum: ['bike', 'scooter', 'cycle', 'ev'],
      default: 'bike',
    },
    vehicleNumber: { type: String, default: '' },
    cashInHandPaise: { type: Number, default: 0 },
    earningsBalancePaise: { type: Number, default: 0 },
    totalDeliveries: { type: Number, default: 0 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: undefined,
      },
    },
    gridId: { type: String, default: '' },
    lastLocationAt: { type: Date },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    phone: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, default: 'TownYaar User' },
    email: { type: String, trim: true, lowercase: true },
    role: {
      type: String,
      enum: ['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'],
      default: 'customer',
      index: true,
    },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', index: true },
    assignedGridIds: [{ type: String }],
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'StoreProduct' }],
    riderProfile: { type: RiderProfileSchema },
  },
  { timestamps: true }
);

export const User = model<IUser>('User', UserSchema);
