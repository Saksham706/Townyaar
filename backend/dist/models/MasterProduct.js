"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MasterProduct = void 0;
const mongoose_1 = require("mongoose");
const MasterVariantSchema = new mongoose_1.Schema({
    label: { type: String, required: true, trim: true },
    mrpPaise: { type: Number, required: true, min: 0 },
}, { _id: false });
const MasterProductSchema = new mongoose_1.Schema({
    name: { type: String, required: true, trim: true, index: true },
    brand: { type: String, default: 'Generic', trim: true },
    barcode: { type: String, trim: true, unique: true, sparse: true },
    categoryId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    defaultUnit: { type: String, default: '1 pc', trim: true },
    defaultVariants: { type: [MasterVariantSchema], default: [] },
    tags: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
MasterProductSchema.index({ name: 'text', brand: 'text', tags: 'text' });
exports.MasterProduct = (0, mongoose_1.model)('MasterProduct', MasterProductSchema);
