import { Schema, model, Document, Types } from 'mongoose';

export interface IMasterVariant {
  label: string;
  mrpPaise: number;
}

export interface IMasterProduct extends Document {
  name: string;
  brand: string;
  barcode?: string;
  categoryId: Types.ObjectId;
  description: string;
  imageUrl: string;
  images: string[];
  defaultUnit: string;
  defaultVariants: IMasterVariant[];
  tags: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MasterVariantSchema = new Schema<IMasterVariant>(
  {
    label: { type: String, required: true, trim: true },
    mrpPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const MasterProductSchema = new Schema<IMasterProduct>(
  {
    name: { type: String, required: true, trim: true, index: true },
    brand: { type: String, default: 'Generic', trim: true },
    barcode: { type: String, trim: true, unique: true, sparse: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    images: { type: [String], default: [] },
    defaultUnit: { type: String, default: '1 pc', trim: true },
    defaultVariants: { type: [MasterVariantSchema], default: [] },
    tags: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

MasterProductSchema.index({ name: 'text', brand: 'text', tags: 'text' });

export const MasterProduct = model<IMasterProduct>('MasterProduct', MasterProductSchema);
