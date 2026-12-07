"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Store_1 = require("../models/Store");
const auth_1 = require("../middleware/auth");
const geo_1 = require("../utils/geo");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const createStoreSchema = zod_1.z.object({
    cityId: zod_1.z.string(),
    categoryId: zod_1.z.string(),
    name: zod_1.z.string().min(2).max(100),
    description: zod_1.z.string().default(''),
    phone: zod_1.z.string().min(10).max(15),
    address: zod_1.z.string().min(4),
    imageUrl: zod_1.z.string().default(''),
    lat: zod_1.z.number(),
    lng: zod_1.z.number(),
    deliveryRadiusKm: zod_1.z.number().min(1).max(30).default(6),
    avgPrepMinutes: zod_1.z.number().min(5).max(120).default(15),
    commissionPercent: zod_1.z.number().min(0).max(50).optional(),
    fssaiNumber: zod_1.z.string().default(''),
    ownerId: zod_1.z.string().optional(),
});
router.get('/', async (req, res, next) => {
    try {
        const { cityId, categoryId, search, lat, lng, includeUnapproved } = req.query;
        const filter = {};
        if (cityId)
            filter.cityId = cityId;
        if (categoryId)
            filter.categoryId = categoryId;
        if (includeUnapproved !== 'true')
            filter.isApproved = true;
        if (search) {
            const rx = new RegExp(String(search).trim(), 'i');
            filter.$or = [{ name: rx }, { description: rx }, { address: rx }];
        }
        const stores = await Store_1.Store.find(filter)
            .populate('categoryId', 'name slug icon')
            .populate('cityId', 'name slug defaultDeliveryFeePaise freeDeliveryAbovePaise')
            .populate('ownerId', 'name phone')
            .sort({ isFeatured: -1, ratingAvg: -1 })
            .lean();
        const userLat = lat ? Number(lat) : null;
        const userLng = lng ? Number(lng) : null;
        const enriched = stores.map((s) => {
            const [sLng, sLat] = s.location?.coordinates || [0, 0];
            const distanceKm = userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng)
                ? (0, geo_1.haversineDistanceKm)(userLat, userLng, sLat, sLng)
                : null;
            return {
                ...s,
                distanceKm,
                isWithinRadius: distanceKm === null ? true : distanceKm <= s.deliveryRadiusKm,
            };
        });
        res.json({ stores: enriched });
    }
    catch (err) {
        next(err);
    }
});
router.get('/my-stores', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'super_admin'), async (req, res, next) => {
    try {
        const filter = req.user.role === 'super_admin' ? {} : { ownerId: req.user.id };
        const stores = await Store_1.Store.find(filter)
            .populate('cityId', 'name slug')
            .populate('categoryId', 'name slug icon')
            .sort({ createdAt: -1 })
            .lean();
        res.json({ stores });
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id', async (req, res, next) => {
    try {
        const store = await Store_1.Store.findById(req.params.id)
            .populate('categoryId', 'name slug icon')
            .populate('cityId', 'name slug defaultDeliveryFeePaise freeDeliveryAbovePaise')
            .populate('ownerId', 'name phone')
            .lean();
        if (!store)
            throw new errorHandler_1.AppError('Store not found', 404);
        res.json({ store });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const data = createStoreSchema.parse(req.body);
        const ownerId = req.user.role === 'store_owner' ? req.user.id : data.ownerId || req.user.id;
        if (req.user.role === 'city_manager' && req.user.cityId && req.user.cityId !== data.cityId) {
            throw new errorHandler_1.AppError('City Manager can only create stores in their assigned city', 403);
        }
        const baseSlug = (0, geo_1.slugify)(data.name);
        const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
        const store = await Store_1.Store.create({
            ownerId,
            cityId: data.cityId,
            categoryId: data.categoryId,
            name: data.name,
            slug: uniqueSlug,
            description: data.description,
            phone: data.phone,
            address: data.address,
            imageUrl: data.imageUrl,
            location: { type: 'Point', coordinates: [data.lng, data.lat] },
            deliveryRadiusKm: data.deliveryRadiusKm,
            avgPrepMinutes: data.avgPrepMinutes,
            commissionPercent: data.commissionPercent ?? 10,
            fssaiNumber: data.fssaiNumber,
            isApproved: req.user.role === 'super_admin' || req.user.role === 'city_manager',
            isOpen: true,
        });
        const populated = await Store_1.Store.findById(store._id)
            .populate('cityId', 'name slug')
            .populate('categoryId', 'name slug icon');
        res.status(201).json({ store: populated });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const store = await Store_1.Store.findById(req.params.id);
        if (!store)
            throw new errorHandler_1.AppError('Store not found', 404);
        if (req.user.role === 'store_owner' && String(store.ownerId) !== req.user.id) {
            throw new errorHandler_1.AppError('You do not own this store', 403);
        }
        if (req.user.role === 'city_manager' &&
            req.user.cityId &&
            req.user.cityId !== String(store.cityId)) {
            throw new errorHandler_1.AppError('City Manager can only manage stores in their city', 403);
        }
        const allowed = zod_1.z
            .object({
            name: zod_1.z.string().min(2).optional(),
            description: zod_1.z.string().optional(),
            address: zod_1.z.string().optional(),
            phone: zod_1.z.string().optional(),
            imageUrl: zod_1.z.string().optional(),
            deliveryRadiusKm: zod_1.z.number().min(1).max(30).optional(),
            avgPrepMinutes: zod_1.z.number().min(5).max(120).optional(),
            isOpen: zod_1.z.boolean().optional(),
            isApproved: zod_1.z.boolean().optional(),
            isFeatured: zod_1.z.boolean().optional(),
            commissionPercent: zod_1.z.number().min(0).max(50).optional(),
            fssaiNumber: zod_1.z.string().optional(),
            lat: zod_1.z.number().optional(),
            lng: zod_1.z.number().optional(),
        })
            .parse(req.body);
        if (req.user.role === 'store_owner') {
            delete allowed.isApproved;
            delete allowed.commissionPercent;
            delete allowed.isFeatured;
        }
        const update = { ...allowed };
        if (allowed.lat !== undefined && allowed.lng !== undefined) {
            update.location = { type: 'Point', coordinates: [allowed.lng, allowed.lat] };
            delete update.lat;
            delete update.lng;
        }
        const updated = await Store_1.Store.findByIdAndUpdate(store._id, update, { new: true })
            .populate('cityId', 'name slug')
            .populate('categoryId', 'name slug icon')
            .populate('ownerId', 'name phone');
        res.json({ store: updated });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
