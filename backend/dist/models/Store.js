"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Store = void 0;
const mongoose_1 = require("mongoose");
const StoreSchema = new mongoose_1.Schema({
    ownerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    categoryId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    imageUrl: { type: String, default: '' },
    location: {
        type: {
            type: String,
            enum: ['Point'],
            default: 'Point',
        },
        coordinates: {
            type: [Number],
            required: true, // [lng, lat]
        },
    },
    deliveryRadiusKm: { type: Number, default: 6, min: 1, max: 30 },
    avgPrepMinutes: { type: Number, default: 15, min: 5, max: 120 },
    commissionPercent: { type: Number, default: 10, min: 0, max: 50 },
    fssaiNumber: { type: String, default: '' },
    isOpen: { type: Boolean, default: true },
    isApproved: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false },
    ratingAvg: { type: Number, default: 4.5 },
    ratingCount: { type: Number, default: 0 },
    payableBalancePaise: { type: Number, default: 0 },
    totalSalesPaise: { type: Number, default: 0 },
}, { timestamps: true });
StoreSchema.index({ location: '2dsphere' });
exports.Store = (0, mongoose_1.model)('Store', StoreSchema);
