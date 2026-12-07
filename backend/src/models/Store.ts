import { Schema, model, Document, Types } from 'mongoose';

export interface IStore extends Document {
  ownerId: Types.ObjectId;
  cityId: Types.ObjectId;
  categoryId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  phone: string;
  address: string;
  imageUrl: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  deliveryRadiusKm: number;
  avgPrepMinutes: number;
  commissionPercent: number;
  fssaiNumber?: string;
  isOpen: boolean;
  isApproved: boolean;
  isFeatured: boolean;
  ratingAvg: number;
  ratingCount: number;
  payableBalancePaise: number;
  totalSalesPaise: number;
  createdAt: Date;
  updatedAt: Date;
}

const StoreSchema = new Schema<IStore>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    imageUrl: { type: String, default: '' },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true, // [lng, lat]
      },
    },
    deliveryRadiusKm: { type: Number, default: 6, min: 1, max: 30 },
    avgPrepMinutes: { type: Number, default: 15, min: 5, max: 120 },
    commissionPercent: { type: Number, default: 10, min: 0, max: 50 },
    fssaiNumber: { type: String, default: '' },
    isOpen: { type: Boolean, default: true },
    isApproved: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false },
    ratingAvg: { type: Number, default: 4.5 },
    ratingCount: { type: Number, default: 0 },
    payableBalancePaise: { type: Number, default: 0 },
    totalSalesPaise: { type: Number, default: 0 },
  },
  { timestamps: true }
);

StoreSchema.index({ location: '2dsphere' });

export const Store = model<IStore>('Store', StoreSchema);
