"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const User_1 = require("../models/User");
const Order_1 = require("../models/Order");
const City_1 = require("../models/City");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
/**
 * List delivery partners (for City Manager & Super Admin dispatch)
 */
router.get('/', auth_1.requireAuth, (0, auth_1.requireRole)('city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const filter = { role: 'delivery_partner' };
        if (req.user.role === 'city_manager' && req.user.cityId) {
            filter.cityId = req.user.cityId;
        }
        else if (req.query.cityId) {
            filter.cityId = req.query.cityId;
        }
        const riders = await User_1.User.find(filter)
            .populate('cityId', 'name riderCashLimitPaise')
            .sort({ 'riderProfile.isOnline': -1, name: 1 })
            .lean();
        res.json({ riders });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Rider toggles Online/Offline status
 */
router.post('/toggle-online', auth_1.requireAuth, (0, auth_1.requireRole)('delivery_partner'), async (req, res, next) => {
    try {
        const { isOnline } = zod_1.z.object({ isOnline: zod_1.z.boolean() }).parse(req.body);
        const rider = await User_1.User.findById(req.user.id);
        if (!rider)
            throw new errorHandler_1.AppError('Rider not found', 404);
        if (!rider.riderProfile) {
            rider.riderProfile = {
                isOnline,
                vehicleType: 'bike',
                vehicleNumber: '',
                cashInHandPaise: 0,
                earningsBalancePaise: 0,
                totalDeliveries: 0,
            };
        }
        else {
            rider.riderProfile.isOnline = isOnline;
        }
        await rider.save();
        res.json({ user: rider });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Rider views unassigned orders ready in their city + their city cash limit info
 */
router.get('/available-orders', auth_1.requireAuth, (0, auth_1.requireRole)('delivery_partner'), async (req, res, next) => {
    try {
        const rider = await User_1.User.findById(req.user.id).lean();
        if (!rider)
            throw new errorHandler_1.AppError('Rider not found', 404);
        const city = rider.cityId ? await City_1.City.findById(rider.cityId).lean() : null;
        const cashLimitPaise = city?.riderCashLimitPaise ?? 200000;
        const cashInHandPaise = rider.riderProfile?.cashInHandPaise ?? 0;
        const filter = {
            deliveryPartnerId: { $exists: false },
            status: { $in: ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'] },
        };
        if (rider.cityId)
            filter.cityId = rider.cityId;
        const orders = await Order_1.Order.find(filter)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .sort({ createdAt: 1 })
            .lean();
        res.json({
            orders,
            cashInHandPaise,
            cashLimitPaise,
            codBlocked: cashInHandPaise >= cashLimitPaise,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
