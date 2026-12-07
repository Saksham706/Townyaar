"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const sync_1 = require("csv-parse/sync");
const StoreProduct_1 = require("../models/StoreProduct");
const Store_1 = require("../models/Store");
const MasterProduct_1 = require("../models/MasterProduct");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
async function assertStoreAccess(storeId, req) {
    const store = await Store_1.Store.findById(storeId);
    if (!store)
        throw new errorHandler_1.AppError('Store not found', 404);
    if (req.user.role === 'store_owner' && String(store.ownerId) !== req.user.id) {
        throw new errorHandler_1.AppError('You do not own this store', 403);
    }
    if (req.user.role === 'city_manager' &&
        req.user.cityId &&
        req.user.cityId !== String(store.cityId)) {
        throw new errorHandler_1.AppError('Store outside your assigned city', 403);
    }
    return store;
}
router.get('/', async (req, res, next) => {
    try {
        const { storeId, cityId, search, availableOnly } = req.query;
        const filter = {};
        if (storeId)
            filter.storeId = storeId;
        if (cityId)
            filter.cityId = cityId;
        if (availableOnly === 'true')
            filter.isAvailable = true;
        if (search) {
            const rx = new RegExp(String(search).trim(), 'i');
            filter.$or = [{ name: rx }, { brand: rx }, { barcode: rx }];
        }
        const products = await StoreProduct_1.StoreProduct.find(filter)
            .populate('categoryId', 'name slug icon')
            .populate('storeId', 'name isOpen cityId')
            .sort({ isAvailable: -1, name: 1 })
            .lean();
        res.json({ products });
    }
    catch (err) {
        next(err);
    }
});
/**
 * 1-click link from Master Catalog to a Store
 */
router.post('/link-master', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const data = zod_1.z
            .object({
            storeId: zod_1.z.string(),
            masterProductId: zod_1.z.string(),
            variants: zod_1.z
                .array(zod_1.z.object({
                label: zod_1.z.string().min(1),
                mrpPaise: zod_1.z.number().int().min(0),
                pricePaise: zod_1.z.number().int().min(0),
                stock: zod_1.z.number().int().min(0).default(25),
                isAvailable: zod_1.z.boolean().default(true),
            }))
                .optional(),
            pricePaise: zod_1.z.number().int().min(0).optional(),
            stock: zod_1.z.number().int().min(0).default(25),
        })
            .parse(req.body);
        const store = await assertStoreAccess(data.storeId, req);
        const master = await MasterProduct_1.MasterProduct.findById(data.masterProductId);
        if (!master)
            throw new errorHandler_1.AppError('Master product not found', 404);
        const existing = await StoreProduct_1.StoreProduct.findOne({
            storeId: store._id,
            masterProductId: master._id,
        });
        if (existing)
            throw new errorHandler_1.AppError('This Master Catalog item is already linked to this store', 409);
        const variants = data.variants && data.variants.length > 0
            ? data.variants
            : (master.defaultVariants.length
                ? master.defaultVariants
                : [{ label: master.defaultUnit || '1 pc', mrpPaise: data.pricePaise || 5000 }]).map((v) => ({
                label: v.label,
                mrpPaise: v.mrpPaise,
                pricePaise: data.pricePaise ?? v.mrpPaise,
                stock: data.stock,
                isAvailable: true,
            }));
        const product = await StoreProduct_1.StoreProduct.create({
            storeId: store._id,
            cityId: store.cityId,
            masterProductId: master._id,
            categoryId: master.categoryId,
            name: master.name,
            brand: master.brand,
            barcode: master.barcode,
            description: master.description,
            imageUrl: master.imageUrl,
            variants,
            isAvailable: true,
        });
        res.status(201).json({ product });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const data = zod_1.z
            .object({
            storeId: zod_1.z.string(),
            categoryId: zod_1.z.string().optional(),
            name: zod_1.z.string().min(2).max(120),
            brand: zod_1.z.string().default('Local'),
            barcode: zod_1.z.string().optional(),
            description: zod_1.z.string().default(''),
            imageUrl: zod_1.z.string().default(''),
            variants: zod_1.z
                .array(zod_1.z.object({
                label: zod_1.z.string().min(1),
                mrpPaise: zod_1.z.number().int().min(0),
                pricePaise: zod_1.z.number().int().min(0),
                stock: zod_1.z.number().int().min(0).default(25),
                isAvailable: zod_1.z.boolean().default(true),
            }))
                .min(1),
        })
            .parse(req.body);
        const store = await assertStoreAccess(data.storeId, req);
        const product = await StoreProduct_1.StoreProduct.create({
            storeId: store._id,
            cityId: store.cityId,
            categoryId: data.categoryId || store.categoryId,
            name: data.name,
            brand: data.brand,
            barcode: data.barcode || undefined,
            description: data.description,
            imageUrl: data.imageUrl,
            variants: data.variants,
            isAvailable: true,
        });
        res.status(201).json({ product });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Bulk CSV upload directly into a Store's inventory (auto-links Master Catalog barcodes if found!)
 * Headers: barcode,name,variant,mrp_rupees,selling_rupees,stock
 */
router.post('/bulk-csv', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { storeId, csvText } = zod_1.z
            .object({ storeId: zod_1.z.string(), csvText: zod_1.z.string().min(5) })
            .parse(req.body);
        const store = await assertStoreAccess(storeId, req);
        const rows = (0, sync_1.parse)(csvText, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
        });
        let imported = 0;
        for (const row of rows) {
            const barcode = row.barcode ? row.barcode.trim() : undefined;
            const master = barcode ? await MasterProduct_1.MasterProduct.findOne({ barcode }) : null;
            const name = row.name || master?.name;
            if (!name)
                continue;
            const label = row.variant || master?.defaultUnit || '1 pc';
            const mrpPaise = Math.round(Number(row.mrp_rupees || row.mrp || 50) * 100);
            const pricePaise = Math.round(Number(row.selling_rupees || row.price || row.mrp || 50) * 100);
            const stock = Number(row.stock || 25);
            if (master) {
                const already = await StoreProduct_1.StoreProduct.findOne({ storeId: store._id, masterProductId: master._id });
                if (already)
                    continue;
            }
            await StoreProduct_1.StoreProduct.create({
                storeId: store._id,
                cityId: store.cityId,
                masterProductId: master?._id,
                categoryId: master?.categoryId || store.categoryId,
                name,
                brand: master?.brand || row.brand || 'Local',
                barcode,
                description: master?.description || row.description || '',
                imageUrl: master?.imageUrl || row.image_url || '',
                variants: [{ label, mrpPaise, pricePaise, stock, isAvailable: true }],
                isAvailable: true,
            });
            imported++;
        }
        res.json({ imported });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id/toggle', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const product = await StoreProduct_1.StoreProduct.findById(req.params.id);
        if (!product)
            throw new errorHandler_1.AppError('Product not found', 404);
        await assertStoreAccess(String(product.storeId), req);
        product.isAvailable = !product.isAvailable;
        await product.save();
        res.json({ product });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const product = await StoreProduct_1.StoreProduct.findById(req.params.id);
        if (!product)
            throw new errorHandler_1.AppError('Product not found', 404);
        await assertStoreAccess(String(product.storeId), req);
        const data = zod_1.z
            .object({
            name: zod_1.z.string().min(2).optional(),
            description: zod_1.z.string().optional(),
            imageUrl: zod_1.z.string().optional(),
            isAvailable: zod_1.z.boolean().optional(),
            variants: zod_1.z
                .array(zod_1.z.object({
                _id: zod_1.z.string().optional(),
                label: zod_1.z.string().min(1),
                mrpPaise: zod_1.z.number().int().min(0),
                pricePaise: zod_1.z.number().int().min(0),
                stock: zod_1.z.number().int().min(0),
                isAvailable: zod_1.z.boolean().default(true),
            }))
                .optional(),
        })
            .parse(req.body);
        Object.assign(product, data);
        await product.save();
        res.json({ product });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
