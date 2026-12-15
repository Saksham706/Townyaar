import { Schema, model, Document, Types } from 'mongoose';

export type ActivityActorRole =
  | 'customer'
  | 'store_owner'
  | 'delivery_partner'
  | 'city_manager'
  | 'super_admin'
  | 'system';

export interface IActivityLog extends Document {
  cityId?: Types.ObjectId;
  gridId?: string;
  orderId?: Types.ObjectId;
  storeId?: Types.ObjectId;
  actorId?: Types.ObjectId;
  actorRole: ActivityActorRole;
  actorName: string;
  action: string;
  message: string;
  location?: {
    lat: number;
    lng: number;
  };
  meta?: Record<string, unknown>;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', index: true },
    gridId: { type: String, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store' },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: {
      type: String,
      enum: ['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin', 'system'],
      required: true,
    },
    actorName: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    location: {
      lat: { type: Number },
      lng: { type: Number },
    },
    meta: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ActivityLogSchema.index({ createdAt: -1 });
ActivityLogSchema.index({ gridId: 1, createdAt: -1 });

export const ActivityLog = model<IActivityLog>('ActivityLog', ActivityLogSchema);
