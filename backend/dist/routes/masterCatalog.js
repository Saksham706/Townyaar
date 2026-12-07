"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const sync_1 = require("csv-parse/sync");
const MasterProduct_1 = require("../models/MasterProduct");
const Category_1 = require("../models/Category");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const masterProductSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(120),
    brand: zod_1.z.string().default('Generic'),
    barcode: zod_1.z.string().trim().optional().or(zod_1.z.literal('')),
    categoryId: zod_1.z.string(),
    description: zod_1.z.string().default(''),
    imageUrl: zod_1.z.string().default(''),
    defaultUnit: zod_1.z.string().default('1 pc'),
    defaultVariants: zod_1.z
        .array(zod_1.z.object({
        label: zod_1.z.string().min(1),
        mrpPaise: zod_1.z.number().int().min(0),
    }))
        .default([]),
    tags: zod_1.z.array(zod_1.z.string()).default([]),
    isActive: zod_1.z.boolean().default(true),
});
router.get('/', async (req, res, next) => {
    try {
        const { search, categoryId, barcode } = req.query;
        const filter = {};
        if (categoryId)
            filter.categoryId = categoryId;
        if (barcode)
            filter.barcode = String(barcode).trim();
        if (search) {
            const rx = new RegExp(String(search).trim(), 'i');
            filter.$or = [{ name: rx }, { brand: rx }, { barcode: rx }, { tags: rx }];
        }
        const items = await MasterProduct_1.MasterProduct.find(filter)
            .populate('categoryId', 'name slug icon')
            .sort({ name: 1 })
            .limit(200)
            .lean();
        res.json({ items });
    }
    catch (err) {
        next(err);
    }
});
router.get('/barcode/:code', async (req, res, next) => {
    try {
        const item = await MasterProduct_1.MasterProduct.findOne({ barcode: req.params.code.trim() })
            .populate('categoryId', 'name slug icon')
            .lean();
        if (!item)
            throw new errorHandler_1.AppError('Barcode not found in Master Catalog', 404);
        res.json({ item });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin', 'city_manager'), async (req, res, next) => {
    try {
        const data = masterProductSchema.parse(req.body);
        const payload = { ...data };
        if (!payload.barcode)
            delete payload.barcode;
        if (!data.defaultVariants.length) {
            payload.defaultVariants = [{ label: data.defaultUnit || '1 pc', mrpPaise: 5000 }];
        }
        const item = await MasterProduct_1.MasterProduct.create(payload);
        const populated = await MasterProduct_1.MasterProduct.findById(item._id).populate('categoryId', 'name slug icon');
        res.status(201).json({ item: populated });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin', 'city_manager'), async (req, res, next) => {
    try {
        const data = masterProductSchema.partial().parse(req.body);
        const payload = { ...data };
        if (payload.barcode === '')
            payload.barcode = undefined;
        const item = await MasterProduct_1.MasterProduct.findByIdAndUpdate(req.params.id, payload, { new: true }).populate('categoryId', 'name slug icon');
        if (!item)
            throw new errorHandler_1.AppError('Master product not found', 404);
        res.json({ item });
    }
    catch (err) {
        next(err);
    }
});
router.delete('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const item = await MasterProduct_1.MasterProduct.findByIdAndDelete(req.params.id);
        if (!item)
            throw new errorHandler_1.AppError('Master product not found', 404);
        res.json({ deleted: true });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Bulk CSV Import into Master Catalog.
 * CSV headers: barcode,name,brand,category,variant,mrp_rupees,image_url,description
 */
router.post('/bulk-csv', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin', 'city_manager'), async (req, res, next) => {
    try {
        const { csvText } = zod_1.z.object({ csvText: zod_1.z.string().min(5) }).parse(req.body);
        const rows = (0, sync_1.parse)(csvText, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
        });
        if (!rows.length)
            throw new errorHandler_1.AppError('No CSV rows found', 400);
        const categories = await Category_1.Category.find().lean();
        const catMap = new Map();
        categories.forEach((c) => {
            catMap.set(c.name.toLowerCase(), String(c._id));
            catMap.set(c.slug.toLowerCase(), String(c._id));
        });
        const fallbackCategoryId = categories[0]?._id ? String(categories[0]._id) : '';
        if (!fallbackCategoryId)
            throw new errorHandler_1.AppError('Create at least one category before CSV import', 400);
        let createdCount = 0;
        let updatedCount = 0;
        for (const row of rows) {
            const name = row.name || row.product_name;
            if (!name)
                continue;
            const brand = row.brand || 'Generic';
            const barcode = row.barcode ? row.barcode.trim() : undefined;
            const categoryKey = (row.category || '').toLowerCase();
            const categoryId = catMap.get(categoryKey) || fallbackCategoryId;
            const variantLabel = row.variant || row.unit || '1 pc';
            const mrpRupees = Number(row.mrp_rupees || row.mrp || 50);
            const mrpPaise = Math.max(0, Math.round((Number.isFinite(mrpRupees) ? mrpRupees : 50) * 100));
            const docData = {
                name,
                brand,
                categoryId,
                description: row.description || '',
                imageUrl: row.image_url || '',
                defaultUnit: variantLabel,
                defaultVariants: [{ label: variantLabel, mrpPaise }],
                isActive: true,
            };
            if (barcode)
                docData.barcode = barcode;
            if (barcode) {
                const existing = await MasterProduct_1.MasterProduct.findOne({ barcode });
                if (existing) {
                    await MasterProduct_1.MasterProduct.findByIdAndUpdate(existing._id, docData);
                    updatedCount++;
                    continue;
                }
            }
            await MasterProduct_1.MasterProduct.create(docData);
            createdCount++;
        }
        res.json({ createdCount, updatedCount, totalProcessed: createdCount + updatedCount });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
