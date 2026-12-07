import { Schema, model, Document, Types } from 'mongoose';

export type LedgerEntityType = 'store' | 'rider' | 'platform';
export type LedgerDirection = 'credit' | 'debit';
export type LedgerEntryType =
  | 'STORE_ORDER_PAYABLE'
  | 'STORE_PAYOUT_SETTLED'
  | 'RIDER_TRIP_EARNING'
  | 'RIDER_COD_COLLECTED'
  | 'RIDER_CASH_DEPOSITED'
  | 'RIDER_EARNING_PAID'
  | 'PLATFORM_COMMISSION'
  | 'PLATFORM_DELIVERY_MARGIN';

export interface ILedgerEntry extends Document {
  cityId: Types.ObjectId;
  orderId?: Types.ObjectId;
  entityType: LedgerEntityType;
  entityId?: Types.ObjectId;
  entryType: LedgerEntryType;
  direction: LedgerDirection;
  amountPaise: number;
  note: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
}

const LedgerEntrySchema = new Schema<ILedgerEntry>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    entityType: {
      type: String,
      enum: ['store', 'rider', 'platform'],
      required: true,
      index: true,
    },
    entityId: { type: Schema.Types.ObjectId, index: true },
    entryType: {
      type: String,
      enum: [
        'STORE_ORDER_PAYABLE',
        'STORE_PAYOUT_SETTLED',
        'RIDER_TRIP_EARNING',
        'RIDER_COD_COLLECTED',
        'RIDER_CASH_DEPOSITED',
        'RIDER_EARNING_PAID',
        'PLATFORM_COMMISSION',
        'PLATFORM_DELIVERY_MARGIN',
      ],
      required: true,
    },
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    note: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const LedgerEntry = model<ILedgerEntry>('LedgerEntry', LedgerEntrySchema);
