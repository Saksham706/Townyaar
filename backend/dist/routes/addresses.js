"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Address_1 = require("../models/Address");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const addressSchema = zod_1.z.object({
    cityId: zod_1.z.string(),
    label: zod_1.z.string().min(1).max(30).default('Home'),
    fullAddress: zod_1.z.string().min(4).max(250),
    landmark: zod_1.z.string().max(120).default(''),
    lat: zod_1.z.number(),
    lng: zod_1.z.number(),
    isDefault: zod_1.z.boolean().default(false),
});
router.get('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const filter = { userId: req.user.id };
        if (req.query.cityId)
            filter.cityId = req.query.cityId;
        const addresses = await Address_1.Address.find(filter).sort({ isDefault: -1, createdAt: -1 }).lean();
        res.json({ addresses });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const data = addressSchema.parse(req.body);
        if (data.isDefault) {
            await Address_1.Address.updateMany({ userId: req.user.id, cityId: data.cityId }, { isDefault: false });
        }
        const address = await Address_1.Address.create({
            userId: req.user.id,
            cityId: data.cityId,
            label: data.label,
            fullAddress: data.fullAddress,
            landmark: data.landmark,
            location: { lat: data.lat, lng: data.lng },
            isDefault: data.isDefault,
        });
        res.status(201).json({ address });
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const deleted = await Address_1.Address.findOneAndDelete({
            _id: req.params.id,
            userId: req.user.id,
        });
        if (!deleted)
            throw new errorHandler_1.AppError('Address not found', 404);
        res.json({ deleted: true });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
