"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.User = void 0;
const mongoose_1 = require("mongoose");
const RiderProfileSchema = new mongoose_1.Schema({
    isOnline: { type: Boolean, default: false },
    vehicleType: {
        type: String,
        enum: ['bike', 'scooter', 'cycle', 'ev'],
        default: 'bike',
    },
    vehicleNumber: { type: String, default: '' },
    cashInHandPaise: { type: Number, default: 0 },
    earningsBalancePaise: { type: Number, default: 0 },
    totalDeliveries: { type: Number, default: 0 },
}, { _id: false });
const UserSchema = new mongoose_1.Schema({
    phone: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, default: 'TownYaar User' },
    email: { type: String, trim: true, lowercase: true },
    role: {
        type: String,
        enum: ['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'],
        default: 'customer',
        index: true,
    },
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', index: true },
    isActive: { type: Boolean, default: true },
    riderProfile: { type: RiderProfileSchema },
}, { timestamps: true });
exports.User = (0, mongoose_1.model)('User', UserSchema);
