"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const User_1 = require("../models/User");
const Order_1 = require("../models/Order");
const Store_1 = require("../models/Store");
const City_1 = require("../models/City");
const MasterProduct_1 = require("../models/MasterProduct");
const LedgerEntry_1 = require("../models/LedgerEntry");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
router.get('/analytics', auth_1.requireAuth, (0, auth_1.requireRole)('city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const cityFilter = {};
        if (req.user.role === 'city_manager' && req.user.cityId) {
            cityFilter.cityId = req.user.cityId;
        }
        else if (req.query.cityId) {
            cityFilter.cityId = req.query.cityId;
        }
        const [orders, storesCount, ridersCount, masterProductsCount, citiesCount, platformLedger] = await Promise.all([
            Order_1.Order.find(cityFilter).lean(),
            Store_1.Store.countDocuments(cityFilter),
            User_1.User.countDocuments({ ...cityFilter, role: 'delivery_partner' }),
            MasterProduct_1.MasterProduct.countDocuments(),
            City_1.City.countDocuments(),
            LedgerEntry_1.LedgerEntry.find({ ...cityFilter, entityType: 'platform' }).lean(),
        ]);
        const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');
        const gmvPaise = deliveredOrders.reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);
        const platformRevenuePaise = platformLedger.reduce((acc, l) => acc + (l.direction === 'credit' ? l.amountPaise : -l.amountPaise), 0);
        const codOrders = deliveredOrders.filter((o) => o.paymentMethod !== 'online').length;
        const onlineOrders = deliveredOrders.filter((o) => o.paymentMethod === 'online').length;
        res.json({
            totalOrders: orders.length,
            deliveredOrders: deliveredOrders.length,
            activeOrders: orders.filter((o) => !['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)).length,
            gmvPaise,
            platformRevenuePaise,
            codOrders,
            onlineOrders,
            storesCount,
            ridersCount,
            masterProductsCount,
            citiesCount,
        });
    }
    catch (err) {
        next(err);
    }
});
router.get('/users', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin', 'city_manager'), async (req, res, next) => {
    try {
        const filter = {};
        if (req.user.role === 'city_manager' && req.user.cityId) {
            filter.cityId = req.user.cityId;
        }
        else if (req.query.cityId) {
            filter.cityId = req.query.cityId;
        }
        if (req.query.role)
            filter.role = req.query.role;
        const users = await User_1.User.find(filter)
            .populate('cityId', 'name slug')
            .sort({ createdAt: -1 })
            .limit(200)
            .lean();
        res.json({ users });
    }
    catch (err) {
        next(err);
    }
});
router.post('/users', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = zod_1.z
            .object({
            phone: zod_1.z.string().regex(/^[6-9]\d{9}$/),
            name: zod_1.z.string().min(2),
            role: zod_1.z.enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin']),
            cityId: zod_1.z.string().optional(),
            vehicleType: zod_1.z.enum(['bike', 'scooter', 'cycle', 'ev']).optional(),
            vehicleNumber: zod_1.z.string().optional(),
        })
            .parse(req.body);
        const exists = await User_1.User.findOne({ phone: data.phone });
        if (exists)
            throw new errorHandler_1.AppError('User with this phone already exists', 409);
        const user = await User_1.User.create({
            phone: data.phone,
            name: data.name,
            role: data.role,
            cityId: data.cityId || undefined,
            riderProfile: data.role === 'delivery_partner'
                ? {
                    isOnline: true,
                    vehicleType: data.vehicleType || 'bike',
                    vehicleNumber: data.vehicleNumber || 'UK-04-TY-0001',
                    cashInHandPaise: 0,
                    earningsBalancePaise: 0,
                    totalDeliveries: 0,
                }
                : undefined,
        });
        res.status(201).json({ user });
    }
    catch (err) {
        next(err);
    }
});
router.patch('/users/:id', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const data = zod_1.z
            .object({
            name: zod_1.z.string().min(2).optional(),
            role: zod_1.z
                .enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'])
                .optional(),
            cityId: zod_1.z.string().nullable().optional(),
            isActive: zod_1.z.boolean().optional(),
        })
            .parse(req.body);
        const update = { ...data };
        if (data.role === 'delivery_partner') {
            const existing = await User_1.User.findById(req.params.id);
            if (existing && !existing.riderProfile) {
                update.riderProfile = {
                    isOnline: false,
                    vehicleType: 'bike',
                    vehicleNumber: '',
                    cashInHandPaise: 0,
                    earningsBalancePaise: 0,
                    totalDeliveries: 0,
                };
            }
        }
        const user = await User_1.User.findByIdAndUpdate(req.params.id, update, { new: true }).populate('cityId', 'name slug');
        if (!user)
            throw new errorHandler_1.AppError('User not found', 404);
        res.json({ user });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
