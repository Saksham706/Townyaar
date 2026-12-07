"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const crypto_1 = __importDefault(require("crypto"));
const Order_1 = require("../models/Order");
const Store_1 = require("../models/Store");
const StoreProduct_1 = require("../models/StoreProduct");
const City_1 = require("../models/City");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const geo_1 = require("../utils/geo");
const socket_1 = require("../services/socket");
const ledger_1 = require("../services/ledger");
const env_1 = require("../config/env");
const router = (0, express_1.Router)();
const createOrderSchema = zod_1.z.object({
    storeId: zod_1.z.string(),
    items: zod_1.z
        .array(zod_1.z.object({
        storeProductId: zod_1.z.string(),
        variantId: zod_1.z.string(),
        quantity: zod_1.z.number().int().min(1).max(50),
    }))
        .min(1),
    customNote: zod_1.z.string().max(300).default(''),
    paymentMethod: zod_1.z.enum(['cod', 'upi_on_delivery', 'online']),
    deliveryAddress: zod_1.z.object({
        label: zod_1.z.string().default('Home'),
        fullAddress: zod_1.z.string().min(4),
        landmark: zod_1.z.string().default(''),
        lat: zod_1.z.number(),
        lng: zod_1.z.number(),
    }),
});
router.get('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const { status, storeId, cityId } = req.query;
        const filter = {};
        if (status)
            filter.status = status;
        switch (req.user.role) {
            case 'customer':
                filter.customerId = req.user.id;
                break;
            case 'store_owner': {
                const ownedStores = await Store_1.Store.find({ ownerId: req.user.id }).select('_id').lean();
                const ownedIds = ownedStores.map((s) => String(s._id));
                if (storeId) {
                    if (!ownedIds.includes(String(storeId)))
                        throw new errorHandler_1.AppError('Store not owned by you', 403);
                    filter.storeId = storeId;
                }
                else {
                    filter.storeId = { $in: ownedIds };
                }
                break;
            }
            case 'delivery_partner':
                filter.deliveryPartnerId = req.user.id;
                break;
            case 'city_manager':
                if (req.user.cityId)
                    filter.cityId = req.user.cityId;
                if (storeId)
                    filter.storeId = storeId;
                break;
            case 'super_admin':
                if (cityId)
                    filter.cityId = cityId;
                if (storeId)
                    filter.storeId = storeId;
                break;
        }
        const orders = await Order_1.Order.find(filter)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        res.json({ orders });
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        res.json({ order });
    }
    catch (err) {
        next(err);
    }
});
router.post('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const data = createOrderSchema.parse(req.body);
        const store = await Store_1.Store.findById(data.storeId);
        if (!store)
            throw new errorHandler_1.AppError('Store not found', 404);
        if (!store.isApproved)
            throw new errorHandler_1.AppError('Store is pending approval', 400);
        if (!store.isOpen)
            throw new errorHandler_1.AppError('Store is currently closed', 400);
        const city = await City_1.City.findById(store.cityId);
        if (!city)
            throw new errorHandler_1.AppError('City configuration not found', 404);
        const [storeLng, storeLat] = store.location.coordinates;
        const distanceKm = (0, geo_1.haversineDistanceKm)(data.deliveryAddress.lat, data.deliveryAddress.lng, storeLat, storeLng);
        if (distanceKm > store.deliveryRadiusKm) {
            throw new errorHandler_1.AppError(`Delivery address is ${distanceKm} km away (store delivers within ${store.deliveryRadiusKm} km)`, 400);
        }
        const productIds = data.items.map((i) => i.storeProductId);
        const products = await StoreProduct_1.StoreProduct.find({
            _id: { $in: productIds },
            storeId: store._id,
        });
        const productMap = new Map(products.map((p) => [String(p._id), p]));
        let itemsTotalPaise = 0;
        const orderItems = data.items.map((reqItem) => {
            const product = productMap.get(reqItem.storeProductId);
            if (!product || !product.isAvailable) {
                throw new errorHandler_1.AppError('One or more items in your cart are unavailable', 400);
            }
            const variant = product.variants.find((v) => String(v._id) === reqItem.variantId);
            if (!variant || !variant.isAvailable) {
                throw new errorHandler_1.AppError(`Variant unavailable for ${product.name}`, 400);
            }
            const lineTotalPaise = variant.pricePaise * reqItem.quantity;
            itemsTotalPaise += lineTotalPaise;
            return {
                storeProductId: product._id,
                variantId: variant._id,
                name: product.name,
                variantLabel: variant.label,
                imageUrl: product.imageUrl,
                unitPricePaise: variant.pricePaise,
                quantity: reqItem.quantity,
                lineTotalPaise,
            };
        });
        const deliveryFeePaise = itemsTotalPaise >= city.freeDeliveryAbovePaise ? 0 : city.defaultDeliveryFeePaise;
        const commissionPercent = store.commissionPercent ?? city.defaultCommissionPercent;
        const commissionPaise = Math.round((itemsTotalPaise * commissionPercent) / 100);
        const storeNetPaise = itemsTotalPaise - commissionPaise;
        const riderPayoutPaise = city.defaultRiderPayoutPaise;
        const grandTotalPaise = itemsTotalPaise + deliveryFeePaise;
        const initialStatus = data.paymentMethod === 'online' ? 'PENDING_PAYMENT' : 'PENDING_SHOP_ACCEPTANCE';
        const orderNumber = `TY-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        const order = await Order_1.Order.create({
            orderNumber,
            cityId: city._id,
            customerId: req.user.id,
            storeId: store._id,
            items: orderItems,
            customNote: data.customNote,
            pricing: {
                itemsTotalPaise,
                deliveryFeePaise,
                commissionPercent,
                commissionPaise,
                storeNetPaise,
                riderPayoutPaise,
                grandTotalPaise,
            },
            paymentMethod: data.paymentMethod,
            paymentStatus: 'pending',
            razorpayOrderId: data.paymentMethod === 'online' ? `order_rzp_${Date.now()}` : undefined,
            status: initialStatus,
            pickupOtp: (0, geo_1.generate4DigitOtp)(),
            deliveryOtp: (0, geo_1.generate4DigitOtp)(),
            deliveryAddress: {
                ...data.deliveryAddress,
                distanceKm,
            },
            statusHistory: [
                {
                    status: initialStatus,
                    note: initialStatus === 'PENDING_PAYMENT'
                        ? 'Awaiting online payment confirmation'
                        : 'Order placed, awaiting store acceptance',
                    actorId: req.user.id,
                    at: new Date(),
                },
            ],
        });
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('cityId', 'name slug')
            .lean();
        if (initialStatus === 'PENDING_SHOP_ACCEPTANCE' && populated) {
            (0, socket_1.emitOrderEvent)('order:created', populated);
        }
        res.status(201).json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Verifies Razorpay online payment signature (or dev sandbox confirmation).
 */
router.post('/:id/verify-payment', auth_1.requireAuth, async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        if (String(order.customerId) !== req.user.id && req.user.role !== 'super_admin') {
            throw new errorHandler_1.AppError('Unauthorized', 403);
        }
        if (order.paymentMethod !== 'online') {
            throw new errorHandler_1.AppError('Order is not an online payment order', 400);
        }
        const { razorpayPaymentId, razorpaySignature } = zod_1.z
            .object({
            razorpayPaymentId: zod_1.z.string().min(3),
            razorpaySignature: zod_1.z.string().optional(),
        })
            .parse(req.body);
        if (env_1.env.razorpayKeySecret && razorpaySignature && order.razorpayOrderId) {
            const expected = crypto_1.default
                .createHmac('sha256', env_1.env.razorpayKeySecret)
                .update(`${order.razorpayOrderId}|${razorpayPaymentId}`)
                .digest('hex');
            if (expected !== razorpaySignature) {
                throw new errorHandler_1.AppError('Invalid Razorpay signature', 400);
            }
        }
        order.paymentStatus = 'paid';
        order.razorpayPaymentId = razorpayPaymentId;
        order.status = 'PENDING_SHOP_ACCEPTANCE';
        order.statusHistory.push({
            status: 'PENDING_SHOP_ACCEPTANCE',
            note: 'Online payment verified',
            actorId: req.user.id,
            at: new Date(),
        });
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('order:created', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Store Owner transitions: ACCEPTED, PREPARING, READY_FOR_PICKUP, REJECTED
 */
router.patch('/:id/shop-status', auth_1.requireAuth, (0, auth_1.requireRole)('store_owner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { status, note } = zod_1.z
            .object({
            status: zod_1.z.enum(['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'REJECTED']),
            note: zod_1.z.string().default(''),
        })
            .parse(req.body);
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        const store = await Store_1.Store.findById(order.storeId);
        if (!store)
            throw new errorHandler_1.AppError('Store not found', 404);
        if (req.user.role === 'store_owner' && String(store.ownerId) !== req.user.id) {
            throw new errorHandler_1.AppError('Not your store', 403);
        }
        const allowedTransitions = {
            PENDING_SHOP_ACCEPTANCE: ['ACCEPTED', 'REJECTED'],
            ACCEPTED: ['PREPARING', 'READY_FOR_PICKUP'],
            PREPARING: ['READY_FOR_PICKUP'],
        };
        if (!allowedTransitions[order.status]?.includes(status)) {
            throw new errorHandler_1.AppError(`Cannot transition order from ${order.status} to ${status}`, 400);
        }
        order.status = status;
        if (status === 'REJECTED' && order.paymentStatus === 'paid') {
            order.paymentStatus = 'refunded';
        }
        order.statusHistory.push({
            status,
            note: note || `Store updated status to ${status}`,
            actorId: req.user.id,
            at: new Date(),
        });
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('order:updated', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Assign a TownYaar delivery partner (City Manager, Super Admin, or Rider self-claim).
 */
router.post('/:id/assign-rider', auth_1.requireAuth, (0, auth_1.requireRole)('delivery_partner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        const { riderId } = zod_1.z.object({ riderId: zod_1.z.string().optional() }).parse(req.body);
        const targetRiderId = req.user.role === 'delivery_partner' ? req.user.id : riderId || req.user.id;
        const rider = await User_1.User.findOne({ _id: targetRiderId, role: 'delivery_partner', isActive: true });
        if (!rider)
            throw new errorHandler_1.AppError('Delivery partner not found', 404);
        if (req.user.role === 'city_manager' && req.user.cityId && req.user.cityId !== String(order.cityId)) {
            throw new errorHandler_1.AppError('Order belongs to another city', 403);
        }
        const city = await City_1.City.findById(order.cityId);
        const cashLimit = city?.riderCashLimitPaise ?? 200000;
        const riderCash = rider.riderProfile?.cashInHandPaise ?? 0;
        if (order.paymentMethod === 'cod' && riderCash >= cashLimit) {
            throw new errorHandler_1.AppError(`Rider cash-in-hand (₹${(riderCash / 100).toFixed(0)}) reached city limit (₹${(cashLimit / 100).toFixed(0)}). Deposit COD cash first.`, 400);
        }
        if (!['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
            throw new errorHandler_1.AppError(`Cannot assign rider when order is ${order.status}`, 400);
        }
        order.deliveryPartnerId = rider._id;
        order.statusHistory.push({
            status: order.status,
            note: `Assigned to delivery partner ${rider.name}`,
            actorId: req.user.id,
            at: new Date(),
        });
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('rider:assigned', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Rider verifies Pickup OTP at the store -> OUT_FOR_DELIVERY
 */
router.post('/:id/pickup', auth_1.requireAuth, (0, auth_1.requireRole)('delivery_partner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { pickupOtp } = zod_1.z.object({ pickupOtp: zod_1.z.string().length(4) }).parse(req.body);
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        if (req.user.role === 'delivery_partner' && String(order.deliveryPartnerId) !== req.user.id) {
            throw new errorHandler_1.AppError('Order is not assigned to you', 403);
        }
        if (order.pickupOtp !== pickupOtp) {
            throw new errorHandler_1.AppError('Incorrect Pickup OTP', 400);
        }
        if (!['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
            throw new errorHandler_1.AppError(`Order cannot be picked up from status ${order.status}`, 400);
        }
        order.status = 'OUT_FOR_DELIVERY';
        order.statusHistory.push({
            status: 'OUT_FOR_DELIVERY',
            note: 'Pickup OTP verified; rider is on the way',
            actorId: req.user.id,
            at: new Date(),
        });
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('order:updated', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
/**
 * Rider verifies Delivery OTP at customer doorstep & confirms Cash/UPI collection -> DELIVERED + Ledger
 */
router.post('/:id/deliver', auth_1.requireAuth, (0, auth_1.requireRole)('delivery_partner', 'city_manager', 'super_admin'), async (req, res, next) => {
    try {
        const { deliveryOtp, collectionMode } = zod_1.z
            .object({
            deliveryOtp: zod_1.z.string().length(4),
            collectionMode: zod_1.z.enum(['cash', 'upi_doorstep']).optional(),
        })
            .parse(req.body);
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        if (req.user.role === 'delivery_partner' && String(order.deliveryPartnerId) !== req.user.id) {
            throw new errorHandler_1.AppError('Order is not assigned to you', 403);
        }
        if (order.status !== 'OUT_FOR_DELIVERY') {
            throw new errorHandler_1.AppError(`Order must be OUT_FOR_DELIVERY (currently ${order.status})`, 400);
        }
        if (order.deliveryOtp !== deliveryOtp) {
            throw new errorHandler_1.AppError('Incorrect Delivery OTP from customer', 400);
        }
        if (order.paymentStatus !== 'paid') {
            order.paymentStatus =
                collectionMode === 'upi_doorstep' || order.paymentMethod === 'upi_on_delivery'
                    ? 'collected_upi_doorstep'
                    : 'collected_cod';
        }
        order.status = 'DELIVERED';
        order.statusHistory.push({
            status: 'DELIVERED',
            note: `Delivered & verified (${order.paymentStatus})`,
            actorId: req.user.id,
            at: new Date(),
        });
        await (0, ledger_1.recordOrderDeliveryLedger)(order);
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('order:updated', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/cancel', auth_1.requireAuth, async (req, res, next) => {
    try {
        const { reason } = zod_1.z.object({ reason: zod_1.z.string().default('Cancelled by user') }).parse(req.body);
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        const isAdmin = ['city_manager', 'super_admin'].includes(req.user.role);
        if (!isAdmin && String(order.customerId) !== req.user.id) {
            throw new errorHandler_1.AppError('Unauthorized', 403);
        }
        if (!isAdmin && ['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
            throw new errorHandler_1.AppError('Cannot cancel order once out for delivery', 400);
        }
        order.status = 'CANCELLED';
        order.cancellationReason = reason;
        if (order.paymentStatus === 'paid') {
            order.paymentStatus = 'refunded';
        }
        order.statusHistory.push({
            status: 'CANCELLED',
            note: reason,
            actorId: req.user.id,
            at: new Date(),
        });
        await order.save();
        const populated = await Order_1.Order.findById(order._id)
            .populate('storeId', 'name address phone location')
            .populate('customerId', 'name phone')
            .populate('deliveryPartnerId', 'name phone riderProfile')
            .populate('cityId', 'name slug')
            .lean();
        if (populated) {
            (0, socket_1.emitOrderEvent)('order:updated', populated);
        }
        res.json({ order: populated });
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/review', auth_1.requireAuth, async (req, res, next) => {
    try {
        const { rating, comment } = zod_1.z
            .object({
            rating: zod_1.z.number().int().min(1).max(5),
            comment: zod_1.z.string().max(300).default(''),
        })
            .parse(req.body);
        const order = await Order_1.Order.findById(req.params.id);
        if (!order)
            throw new errorHandler_1.AppError('Order not found', 404);
        if (String(order.customerId) !== req.user.id)
            throw new errorHandler_1.AppError('Unauthorized', 403);
        if (order.status !== 'DELIVERED')
            throw new errorHandler_1.AppError('Only delivered orders can be reviewed', 400);
        if (order.review?.rating)
            throw new errorHandler_1.AppError('Order already reviewed', 400);
        order.review = { rating, comment, createdAt: new Date() };
        await order.save();
        const store = await Store_1.Store.findById(order.storeId);
        if (store) {
            const nextCount = store.ratingCount + 1;
            const nextAvg = ((store.ratingAvg * store.ratingCount) + rating) / nextCount;
            store.ratingCount = nextCount;
            store.ratingAvg = Number(nextAvg.toFixed(2));
            await store.save();
        }
        res.json({ order });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
