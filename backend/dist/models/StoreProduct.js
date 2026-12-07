"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreProduct = void 0;
const mongoose_1 = require("mongoose");
const ProductVariantSchema = new mongoose_1.Schema({
    label: { type: String, required: true, trim: true },
    mrpPaise: { type: Number, required: true, min: 0 },
    pricePaise: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 25, min: 0 },
    isAvailable: { type: Boolean, default: true },
});
const StoreProductSchema = new mongoose_1.Schema({
    storeId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    cityId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    masterProductId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'MasterProduct', index: true },
    categoryId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, default: 'Generic', trim: true },
    barcode: { type: String, trim: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    variants: { type: [ProductVariantSchema], required: true },
    isAvailable: { type: Boolean, default: true },
}, { timestamps: true });
StoreProductSchema.index({ storeId: 1, masterProductId: 1 }, { unique: true, sparse: true });
StoreProductSchema.index({ name: 'text', brand: 'text' });
exports.StoreProduct = (0, mongoose_1.model)('StoreProduct', StoreProductSchema);
