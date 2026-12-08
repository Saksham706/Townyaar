import { Schema, model, Document, Types } from 'mongoose';

export type WeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface IDaySchedule {
  day: WeekDay;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export const WEEK_DAYS: WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function buildDefaultWeeklySchedule(openTime = '09:00', closeTime = '21:00'): IDaySchedule[] {
  return WEEK_DAYS.map((day) => ({
    day,
    isOpen: true,
    openTime,
    closeTime,
  }));
}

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
  openingTime: string;
  closingTime: string;
  weeklySchedule: IDaySchedule[];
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

const DayScheduleSchema = new Schema<IDaySchedule>(
  {
    day: { type: String, enum: WEEK_DAYS, required: true },
    isOpen: { type: Boolean, default: true },
    openTime: { type: String, default: '09:00' },
    closeTime: { type: String, default: '21:00' },
  },
  { _id: false }
);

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
    openingTime: { type: String, default: '09:00' },
    closingTime: { type: String, default: '21:00' },
    weeklySchedule: {
      type: [DayScheduleSchema],
      default: () => buildDefaultWeeklySchedule('09:00', '21:00'),
    },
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
