import { Schema, model, Document, Types } from 'mongoose';

export interface IAddress extends Document {
  userId: Types.ObjectId;
  cityId: Types.ObjectId;
  label: string;
  recipientName?: string;
  recipientPhone?: string;
  fullAddress: string;
  landmark: string;
  cityName?: string;
  state?: string;
  pincode?: string;
  location: {
    lat: number;
    lng: number;
  };
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IAddress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    label: { type: String, default: 'Home', trim: true },
    recipientName: { type: String, default: '', trim: true },
    recipientPhone: { type: String, default: '', trim: true },
    fullAddress: { type: String, required: true, trim: true },
    landmark: { type: String, default: '', trim: true },
    cityName: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    pincode: { type: String, default: '', trim: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Address = model<IAddress>('Address', AddressSchema);
