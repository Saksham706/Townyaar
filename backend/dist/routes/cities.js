"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const City_1 = require("../models/City");
const auth_1 = require("../middleware/auth");
const geo_1 = require("../utils/geo");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const citySchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(80),
    state: zod_1.z.string().min(2).max(80).default('Uttarakhand'),
    center: zod_1.z.object({
        lat: zod_1.z.number(),
        lng: zod_1.z.number(),
    }),
    defaultDeliveryFeePaise: zod_1.z.number().int().min(0).default(2500),
    freeDeliveryAbovePaise: zod_1.z.number().int().min(0).default(29900),
    defaultCommissionPercent: zod_1.z.number().min(0).max(50).default(10),
    defaultRiderPayoutPaise: zod_1.z.number().int().min(0).default(2500),
    riderCashLimitPaise: zod_1.z.number().int().min(0).default(200000),
    isActive: zod_1.z.boolean().default(true),
});
router.get('/', async (_req, res, next) => {
    try {
        const cities = await City_1.City.find().sort({ name: 1 }).lean();
        res.json({ cities });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = citySchema.parse(req.body);
        const slug = (0, geo_1.slugify)(data.name);
        const exists = await City_1.City.findOne({ slug });
        if (exists)
            throw new errorHandler_1.AppError('City already exists', 409);
        const city = await City_1.City.create({ ...data, slug });
        res.status(201).json({ city });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = citySchema.partial().parse(req.body);
        const city = await City_1.City.findByIdAndUpdate(req.params.id, data, { new: true });
        if (!city)
            throw new errorHandler_1.AppError('City not found', 404);
        res.json({ city });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
