"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.City = void 0;
const mongoose_1 = require("mongoose");
const CitySchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    state: { type: String, required: true, trim: true, default: 'Uttarakhand' },
    center: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
    },
    defaultDeliveryFeePaise: { type: Number, required: true, default: 2500 },
    freeDeliveryAbovePaise: { type: Number, required: true, default: 29900 },
    defaultCommissionPercent: { type: Number, required: true, default: 10 },
    defaultRiderPayoutPaise: { type: Number, required: true, default: 2500 },
    riderCashLimitPaise: { type: Number, required: true, default: 200000 },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
exports.City = (0, mongoose_1.model)('City', CitySchema);
