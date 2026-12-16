import { Schema, model, Document } from 'mongoose';

export interface IPlatformConfig extends Document {
  key: string;
  brandName: string;
  tagline: string;
  upiId: string;
  upiMerchantName: string;
  supportPhone: string;
  supportEmail: string;
  defaultCurrencySymbol: string;
  updatedAt: Date;
}

const PlatformConfigSchema = new Schema<IPlatformConfig>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    brandName: { type: String, default: 'TownYaar' },
    tagline: { type: String, default: 'Your Town. Your People. Your App.' },
    upiId: { type: String, default: 'townyaar@upi' },
    upiMerchantName: { type: String, default: 'TownYaar' },
    supportPhone: { type: String, default: '' },
    supportEmail: { type: String, default: '' },
    defaultCurrencySymbol: { type: String, default: '₹' },
  },
  { timestamps: true }
);

export const PlatformConfig = model<IPlatformConfig>('PlatformConfig', PlatformConfigSchema);
