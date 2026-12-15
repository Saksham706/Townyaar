import { Schema, model, Document, Types } from 'mongoose';

export interface IProductReview extends Document {
  storeProductId: Types.ObjectId;
  orderId: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  rating: number;
  comment: string;
  photos: string[];
  verifiedPurchase: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductReviewSchema = new Schema<IProductReview>(
  {
    storeProductId: {
      type: Schema.Types.ObjectId,
      ref: 'StoreProduct',
      required: true,
      index: true,
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
    photos: { type: [String], default: [] },
    verifiedPurchase: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ProductReviewSchema.index(
  { orderId: 1, storeProductId: 1, userId: 1 },
  { unique: true }
);

export const ProductReview = model<IProductReview>('ProductReview', ProductReviewSchema);
