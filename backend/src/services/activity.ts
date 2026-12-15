import { Types } from 'mongoose';
import { ActivityActorRole, ActivityLog } from '../models/ActivityLog';
import { emitActivityEvent } from './socket';

export interface LogActivityInput {
  cityId?: Types.ObjectId | string;
  gridId?: string;
  orderId?: Types.ObjectId | string;
  storeId?: Types.ObjectId | string;
  actorId?: Types.ObjectId | string;
  actorRole: ActivityActorRole;
  actorName: string;
  action: string;
  message: string;
  location?: { lat: number; lng: number };
  meta?: Record<string, unknown>;
}

export async function recordActivity(input: LogActivityInput): Promise<void> {
  try {
    const doc = await ActivityLog.create({
      cityId: input.cityId,
      gridId: input.gridId,
      orderId: input.orderId,
      storeId: input.storeId,
      actorId: input.actorId,
      actorRole: input.actorRole,
      actorName: input.actorName,
      action: input.action,
      message: input.message,
      location: input.location,
      meta: input.meta,
    });

    emitActivityEvent({
      _id: doc._id,
      cityId: doc.cityId,
      gridId: doc.gridId,
      orderId: doc.orderId,
      storeId: doc.storeId,
      actorRole: doc.actorRole,
      actorName: doc.actorName,
      action: doc.action,
      message: doc.message,
      location: doc.location,
      meta: doc.meta,
      createdAt: doc.createdAt,
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record activity:', err);
  }
}
