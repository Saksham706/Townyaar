"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Category_1 = require("../models/Category");
const auth_1 = require("../middleware/auth");
const geo_1 = require("../utils/geo");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const categorySchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(60),
    icon: zod_1.z.string().default('🛍️'),
    description: zod_1.z.string().default(''),
    sortOrder: zod_1.z.number().int().default(0),
    isActive: zod_1.z.boolean().default(true),
});
router.get('/', async (_req, res, next) => {
    try {
        const categories = await Category_1.Category.find().sort({ sortOrder: 1, name: 1 }).lean();
        res.json({ categories });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = categorySchema.parse(req.body);
        const slug = (0, geo_1.slugify)(data.name);
        const exists = await Category_1.Category.findOne({ slug });
        if (exists)
            throw new errorHandler_1.AppError('Category already exists', 409);
        const category = await Category_1.Category.create({ ...data, slug });
        res.status(201).json({ category });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = categorySchema.partial().parse(req.body);
        const category = await Category_1.Category.findByIdAndUpdate(req.params.id, data, { new: true });
        if (!category)
            throw new errorHandler_1.AppError('Category not found', 404);
        res.json({ category });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
