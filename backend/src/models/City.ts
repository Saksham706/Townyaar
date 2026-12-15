import { Schema, model, Document } from 'mongoose';

export interface ICity extends Document {
  name: string;
  slug: string;
  state: string;
  pincode?: string;
  address?: string;
  center: {
    lat: number;
    lng: number;
  };
  defaultDeliveryFeePaise: number;
  freeDeliveryAbovePaise: number;
  defaultCommissionPercent: number;
  defaultRiderPayoutPaise: number;
  riderCashLimitPaise: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CitySchema = new Schema<ICity>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    state: { type: String, required: true, trim: true, default: 'Uttarakhand' },
    pincode: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    center: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    defaultDeliveryFeePaise: { type: Number, required: true, default: 2500 },
    freeDeliveryAbovePaise: { type: Number, required: true, default: 29900 },
    defaultCommissionPercent: { type: Number, required: true, default: 10 },
    defaultRiderPayoutPaise: { type: Number, required: true, default: 2500 },
    riderCashLimitPaise: { type: Number, required: true, default: 200000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const City = model<ICity>('City', CitySchema);
