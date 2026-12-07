"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Address = void 0;
const mongoose_1 = require("mongoose");
const AddressSchema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    label: { type: String, default: 'Home', trim: true },
    fullAddress: { type: String, required: true, trim: true },
    landmark: { type: String, default: '', trim: true },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
    },
    isDefault: { type: Boolean, default: false },
}, { timestamps: true });
exports.Address = (0, mongoose_1.model)('Address', AddressSchema);
