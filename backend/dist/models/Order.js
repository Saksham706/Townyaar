"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Order = void 0;
const mongoose_1 = require("mongoose");
const OrderItemSchema = new mongoose_1.Schema({
    storeProductId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    variantId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    variantLabel: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    unitPricePaise: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineTotalPaise: { type: Number, required: true },
}, { _id: false });
const OrderSchema = new mongoose_1.Schema({
    orderNumber: { type: String, required: true, unique: true, index: true },
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    customerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storeId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    deliveryPartnerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', index: true },
    items: { type: [OrderItemSchema], required: true },
    customNote: { type: String, default: '' },
    pricing: {
        itemsTotalPaise: { type: Number, required: true },
        deliveryFeePaise: { type: Number, required: true },
        commissionPercent: { type: Number, required: true },
        commissionPaise: { type: Number, required: true },
        storeNetPaise: { type: Number, required: true },
        riderPayoutPaise: { type: Number, required: true },
        grandTotalPaise: { type: Number, required: true },
    },
    paymentMethod: {
        type: String,
        enum: ['cod', 'upi_on_delivery', 'online'],
        required: true,
    },
    paymentStatus: {
        type: String,
        enum: ['pending', 'paid', 'collected_cod', 'collected_upi_doorstep', 'refunded', 'failed'],
        default: 'pending',
    },
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    status: {
        type: String,
        enum: [
            'PENDING_PAYMENT',
            'PENDING_SHOP_ACCEPTANCE',
            'ACCEPTED',
            'PREPARING',
            'READY_FOR_PICKUP',
            'OUT_FOR_DELIVERY',
            'DELIVERED',
            'REJECTED',
            'CANCELLED',
        ],
        default: 'PENDING_SHOP_ACCEPTANCE',
        index: true,
    },
    pickupOtp: { type: String, required: true },
    deliveryOtp: { type: String, required: true },
    deliveryAddress: {
        label: { type: String, required: true },
        fullAddress: { type: String, required: true },
        landmark: { type: String, default: '' },
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
        distanceKm: { type: Number, default: 1 },
    },
    statusHistory: [
        {
            status: { type: String, required: true },
            note: { type: String, default: '' },
            actorId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
            at: { type: Date, default: Date.now },
        },
    ],
    cancellationReason: { type: String },
    review: {
        rating: { type: Number, min: 1, max: 5 },
        comment: { type: String, default: '' },
        createdAt: { type: Date },
    },
    ledgerRecorded: { type: Boolean, default: false },
}, { timestamps: true });
exports.Order = (0, mongoose_1.model)('Order', OrderSchema);
