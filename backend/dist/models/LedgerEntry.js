"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LedgerEntry = void 0;
const mongoose_1 = require("mongoose");
const LedgerEntrySchema = new mongoose_1.Schema({
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    orderId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Order', index: true },
    entityType: {
        type: String,
        enum: ['store', 'rider', 'platform'],
        required: true,
        index: true,
    },
    entityId: { type: mongoose_1.Schema.Types.ObjectId, index: true },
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
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: { createdAt: true, updatedAt: false } });
exports.LedgerEntry = (0, mongoose_1.model)('LedgerEntry', LedgerEntrySchema);
