"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const LedgerEntry_1 = require("../models/LedgerEntry");
const Store_1 = require("../models/Store");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
router.get('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const { entityType, entityId, cityId } = req.query;
        const filter = {};
        if (req.user.role === 'store_owner') {
            const owned = await Store_1.Store.find({ ownerId: req.user.id }).select('_id').lean();
            filter.entityType = 'store';
            filter.entityId = entityId || { $in: owned.map((s) => s._id) };
        }
        else if (req.user.role === 'delivery_partner') {
            filter.entityType = 'rider';
            filter.entityId = req.user.id;
        }
        else if (req.user.role === 'city_manager') {
            if (req.user.cityId)
                filter.cityId = req.user.cityId;
            if (entityType)
                filter.entityType = entityType;
            if (entityId)
                filter.entityId = entityId;
        }
        else if (req.user.role === 'super_admin') {
            if (cityId)
                filter.cityId = cityId;
            if (entityType)
                filter.entityType = entityType;
            if (entityId)
                filter.entityId = entityId;
        }
        else {
            throw new errorHandler_1.AppError('Customers cannot access ledger', 403);
        }
        const entries = await LedgerEntry_1.LedgerEntry.find(filter)
            .populate('orderId', 'orderNumber paymentMethod paymentStatus')
            .populate('cityId', 'name')
            .sort({ createdAt: -1 })
            .limit(150)
            .lean();
        res.json({ entries });
    }
    catch (err) {
        next(err);
    }
});
/**
 * City Manager / Super Admin records COD cash deposit from a Delivery Partner
 */
router.post('/rider-deposit', auth_1.requireAuth, (0, auth_1.requireRole)('city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { riderId, amountPaise, note } = zod_1.z
            .object({
            riderId: zod_1.z.string(),
            amountPaise: zod_1.z.number().int().positive(),
            note: zod_1.z.string().default('Cash deposited at TownYaar office / UPI transfer'),
        })
            .parse(req.body);
        const rider = await User_1.User.findOne({ _id: riderId, role: 'delivery_partner' });
        if (!rider || !rider.riderProfile)
            throw new errorHandler_1.AppError('Delivery partner not found', 404);
        if (req.user.role === 'city_manager' &&
            req.user.cityId &&
            rider.cityId &&
            req.user.cityId !== String(rider.cityId)) {
            throw new errorHandler_1.AppError('Rider belongs to another city', 403);
        }
        const settleAmount = Math.min(amountPaise, rider.riderProfile.cashInHandPaise);
        if (settleAmount <= 0)
            throw new errorHandler_1.AppError('Rider has zero cash-in-hand to settle', 400);
        rider.riderProfile.cashInHandPaise -= settleAmount;
        await rider.save();
        const entry = await LedgerEntry_1.LedgerEntry.create({
            cityId: rider.cityId || req.user.cityId,
            entityType: 'rider',
            entityId: rider._id,
            entryType: 'RIDER_CASH_DEPOSITED',
            direction: 'credit',
            amountPaise: settleAmount,
            note,
            createdBy: req.user.id,
        });
        res.json({ rider, entry });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Super Admin / City Manager settles Rider trip earnings payout
 */
router.post('/rider-payout', auth_1.requireAuth, (0, auth_1.requireRole)('city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { riderId, amountPaise, note } = zod_1.z
            .object({
            riderId: zod_1.z.string(),
            amountPaise: zod_1.z.number().int().positive(),
            note: zod_1.z.string().default('Rider earnings payout settled'),
        })
            .parse(req.body);
        const rider = await User_1.User.findOne({ _id: riderId, role: 'delivery_partner' });
        if (!rider || !rider.riderProfile)
            throw new errorHandler_1.AppError('Delivery partner not found', 404);
        const settleAmount = Math.min(amountPaise, rider.riderProfile.earningsBalancePaise);
        if (settleAmount <= 0)
            throw new errorHandler_1.AppError('Rider has zero earnings balance', 400);
        rider.riderProfile.earningsBalancePaise -= settleAmount;
        await rider.save();
        const entry = await LedgerEntry_1.LedgerEntry.create({
            cityId: rider.cityId || req.user.cityId,
            entityType: 'rider',
            entityId: rider._id,
            entryType: 'RIDER_EARNING_PAID',
            direction: 'debit',
            amountPaise: settleAmount,
            note,
            createdBy: req.user.id,
        });
        res.json({ rider, entry });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Super Admin settles Store Payable Balance via Bank Transfer / UPI
 */
router.post('/store-payout', auth_1.requireAuth, (0, auth_1.requireRole)('super_admin'), async (req, res, next) => {
    try {
        const { storeId, amountPaise, note } = zod_1.z
            .object({
            storeId: zod_1.z.string(),
            amountPaise: zod_1.z.number().int().positive(),
            note: zod_1.z.string().default('Weekly store bank settlement'),
        })
            .parse(req.body);
        const store = await Store_1.Store.findById(storeId);
        if (!store)
            throw new errorHandler_1.AppError('Store not found', 404);
        const settleAmount = Math.min(amountPaise, store.payableBalancePaise);
        if (settleAmount <= 0)
            throw new errorHandler_1.AppError('Store has zero payable balance', 400);
        store.payableBalancePaise -= settleAmount;
        await store.save();
        const entry = await LedgerEntry_1.LedgerEntry.create({
            cityId: store.cityId,
            entityType: 'store',
            entityId: store._id,
            entryType: 'STORE_PAYOUT_SETTLED',
            direction: 'debit',
            amountPaise: settleAmount,
            note,
            createdBy: req.user.id,
        });
        res.json({ store, entry });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
