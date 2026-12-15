import { Schema, model, Document, Types } from 'mongoose';

export interface IProductVariant {
  _id: Types.ObjectId;
  label: string;
  mrpPaise: number;
  pricePaise: number;
  stock: number;
  isAvailable: boolean;
}

export interface IStoreProduct extends Document {
  storeId: Types.ObjectId;
  cityId: Types.ObjectId;
  masterProductId?: Types.ObjectId;
  categoryId: Types.ObjectId;
  name: string;
  brand: string;
  barcode?: string;
  description: string;
  imageUrl: string;
  images: string[];
  variants: IProductVariant[];
  isAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductVariantSchema = new Schema<IProductVariant>({
  label: { type: String, required: true, trim: true },
  mrpPaise: { type: Number, required: true, min: 0 },
  pricePaise: { type: Number, required: true, min: 0 },
  stock: { type: Number, default: 25, min: 0 },
  isAvailable: { type: Boolean, default: true },
});

const StoreProductSchema = new Schema<IStoreProduct>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    masterProductId: { type: Schema.Types.ObjectId, ref: 'MasterProduct', index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, default: 'Generic', trim: true },
    barcode: { type: String, trim: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    images: { type: [String], default: [] },
    variants: { type: [ProductVariantSchema], required: true },
    isAvailable: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

StoreProductSchema.index({ storeId: 1, masterProductId: 1 }, { unique: true, sparse: true });
StoreProductSchema.index({ name: 'text', brand: 'text' });

export const StoreProduct = model<IStoreProduct>('StoreProduct', StoreProductSchema);
