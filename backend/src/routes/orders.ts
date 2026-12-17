import { Router } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';
import { StoreProduct } from '../models/StoreProduct';
import { City } from '../models/City';
import { User } from '../models/User';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { generate4DigitOtp, getGridCell, haversineDistanceKm } from '../utils/geo';
import { emitOrderEvent, emitUserEvent } from '../services/socket';
import { recordOrderDeliveryLedger } from '../services/ledger';
import { findNearestAvailableRider } from '../services/dispatch';
import { recordActivity } from '../services/activity';
import { createRazorpayOrder, verifyRazorpaySignature } from '../services/razorpay';
import { env } from '../config/env';

const router = Router();

const createOrderSchema = z.object({
  storeId: z.string(),
  items: z
    .array(
      z.object({
        storeProductId: z.string(),
        variantId: z.string(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1),
  customNote: z.string().max(300).default(''),
  paymentMethod: z.enum(['cod', 'upi_on_delivery', 'online']),
  deliveryAddress: z.object({
    label: z.string().default('Home'),
    fullAddress: z.string().min(4),
    landmark: z.string().default(''),
    lat: z.number(),
    lng: z.number(),
  }),
});

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { status, storeId, cityId, scope } = req.query;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (scope === 'customer') {
      filter.customerId = req.user!.id;
      filter.customerDeletedAt = null;
      filter.$or = [
        { status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] } },
        { createdAt: { $gte: thirtyDaysAgo } },
      ];
    } else {
      switch (req.user!.role) {
      case 'customer':
        filter.customerId = req.user!.id;
        filter.customerDeletedAt = null;
        filter.$or = [
          { status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] } },
          { createdAt: { $gte: thirtyDaysAgo } },
        ];
        break;
      case 'store_owner': {
        const ownedStores = await Store.find({ ownerId: req.user!.id }).select('_id').lean();
        const ownedIds = ownedStores.map((s) => String(s._id));
        if (storeId) {
          if (!ownedIds.includes(String(storeId))) throw new AppError('Store not owned by you', 403);
          filter.storeId = storeId;
        } else {
          filter.storeId = { $in: ownedIds };
        }
        break;
      }
      case 'delivery_partner':
        filter.deliveryPartnerId = req.user!.id;
        break;
      case 'city_manager':
        if (req.user!.cityId) filter.cityId = req.user!.cityId;
        if (storeId) filter.storeId = storeId;
        break;
      case 'super_admin':
        if (cityId) filter.cityId = cityId;
        if (storeId) filter.storeId = storeId;
        break;
      }
    }

    const orders = await Order.find(filter)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (!order) throw new AppError('Order not found', 404);

    const role = req.user!.role;
    const uid = req.user!.id;
    let authorized = role === 'super_admin';
    if (!authorized && role === 'city_manager') {
      const orderCityId =
        order.cityId && typeof order.cityId === 'object' && '_id' in order.cityId
          ? String((order.cityId as { _id: unknown })._id)
          : String(order.cityId);
      authorized = !req.user!.cityId || req.user!.cityId === orderCityId;
    }
    if (!authorized && order.customerId) {
      const custId =
        typeof order.customerId === 'object' && '_id' in order.customerId
          ? String((order.customerId as { _id: unknown })._id)
          : String(order.customerId);
      if (custId === uid) authorized = true;
    }
    if (!authorized && order.deliveryPartnerId) {
      const riderId =
        typeof order.deliveryPartnerId === 'object' && '_id' in order.deliveryPartnerId
          ? String((order.deliveryPartnerId as { _id: unknown })._id)
          : String(order.deliveryPartnerId);
      if (riderId === uid) authorized = true;
    }
    if (!authorized && role === 'store_owner') {
      const storeId =
        order.storeId && typeof order.storeId === 'object' && '_id' in order.storeId
          ? String((order.storeId as { _id: unknown })._id)
          : String(order.storeId);
      const store = await Store.findById(storeId).select('ownerId').lean();
      if (store && String(store.ownerId) === uid) authorized = true;
    }

    if (!authorized) {
      throw new AppError('Unauthorized to view this order', 403);
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = createOrderSchema.parse(req.body);
    const store = await Store.findById(data.storeId);
    if (!store) throw new AppError('Store not found', 404);
    if (!store.isApproved) throw new AppError('Store is pending approval', 400);
    if (!store.isOpen) throw new AppError('Store is currently closed', 400);

    const city = await City.findById(store.cityId);
    if (!city) throw new AppError('City configuration not found', 404);

    const [storeLng, storeLat] = store.location.coordinates;
    const distanceKm = haversineDistanceKm(
      data.deliveryAddress.lat,
      data.deliveryAddress.lng,
      storeLat,
      storeLng
    );

    if (distanceKm > store.deliveryRadiusKm) {
      throw new AppError(
        `Delivery address is ${distanceKm} km away (store delivers within ${store.deliveryRadiusKm} km)`,
        400
      );
    }

    const productIds = data.items.map((i) => i.storeProductId);
    const products = await StoreProduct.find({
      _id: { $in: productIds },
      storeId: store._id,
    });
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    let itemsTotalPaise = 0;
    const orderItems = data.items.map((reqItem) => {
      const product = productMap.get(reqItem.storeProductId);
      if (!product || !product.isAvailable) {
        throw new AppError('One or more items in your cart are unavailable', 400);
      }
      const variant = product.variants.find((v) => String(v._id) === reqItem.variantId);
      if (!variant || !variant.isAvailable) {
        throw new AppError(`Variant unavailable for ${product.name}`, 400);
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

    const deliveryFeePaise =
      itemsTotalPaise >= city.freeDeliveryAbovePaise ? 0 : city.defaultDeliveryFeePaise;
    const commissionPercent = store.commissionPercent ?? city.defaultCommissionPercent;
    const commissionPaise = Math.round((itemsTotalPaise * commissionPercent) / 100);
    const storeNetPaise = itemsTotalPaise - commissionPaise;
    const riderPayoutPaise = city.defaultRiderPayoutPaise;
    const grandTotalPaise = itemsTotalPaise + deliveryFeePaise;

    const initialStatus: OrderStatus =
      data.paymentMethod === 'online' ? 'PENDING_PAYMENT' : 'PENDING_SHOP_ACCEPTANCE';

    const originLat = city.center?.lat ?? 29.0;
    const originLng = city.center?.lng ?? 79.0;
    const storeGrid = getGridCell(storeLat, storeLng, originLat, originLng);
    const customerGrid = getGridCell(
      data.deliveryAddress.lat,
      data.deliveryAddress.lng,
      originLat,
      originLng
    );

    const orderNumber = `TY-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const razorpayOrder =
      data.paymentMethod === 'online'
        ? await createRazorpayOrder(grandTotalPaise, orderNumber, {
            storeId: String(store._id),
            customerId: String(req.user!.id),
          })
        : null;

    const order = await Order.create({
      orderNumber,
      cityId: city._id,
      customerId: req.user!.id,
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
      razorpayOrderId: razorpayOrder?.id,
      status: initialStatus,
      pickupOtp: generate4DigitOtp(),
      deliveryOtp: generate4DigitOtp(),
      deliveryAddress: {
        ...data.deliveryAddress,
        distanceKm,
      },
      storeGridId: storeGrid.gridId,
      customerGridId: customerGrid.gridId,
      statusHistory: [
        {
          status: initialStatus,
          note:
            initialStatus === 'PENDING_PAYMENT'
              ? 'Awaiting online payment confirmation'
              : 'Order placed, awaiting store acceptance',
          actorId: req.user!.id as never,
          at: new Date(),
        },
      ],
    });

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('cityId', 'name slug')
      .lean();

    if (initialStatus === 'PENDING_SHOP_ACCEPTANCE' && populated) {
      emitOrderEvent('order:created', populated as never);
      const custName = (populated.customerId as unknown as { name?: string })?.name || 'Customer';
      await recordActivity({
        cityId: city._id,
        gridId: storeGrid.gridId,
        orderId: order._id,
        storeId: store._id,
        actorId: req.user!.id,
        actorRole: 'customer',
        actorName: custName,
        action: 'ORDER_PLACED',
        message: `${custName} placed order ${order.orderNumber} at ${store.name} (${distanceKm} km, zone ${storeGrid.gridId})`,
        location: { lat: data.deliveryAddress.lat, lng: data.deliveryAddress.lng },
      });
    }

    res.status(201).json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Verifies Razorpay online payment signature (or dev sandbox confirmation).
 */
router.post('/:id/verify-payment', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);
    if (String(order.customerId) !== req.user!.id && req.user!.role !== 'super_admin') {
      throw new AppError('Unauthorized', 403);
    }
    if (order.paymentMethod !== 'online') {
      throw new AppError('Order is not an online payment order', 400);
    }
    if (order.status !== 'PENDING_PAYMENT') {
      throw new AppError('Order payment has already been processed', 400);
    }

    const { razorpayPaymentId, razorpaySignature } = z
      .object({
        razorpayPaymentId: z.string().min(3),
        razorpaySignature: z.string().optional(),
      })
      .parse(req.body);

    const isLiveRazorpay = Boolean(env.razorpayKeyId && env.razorpayKeySecret);
    if (isLiveRazorpay) {
      if (
        !order.razorpayOrderId ||
        order.razorpayOrderId.startsWith('order_sandbox_') ||
        !razorpaySignature ||
        !verifyRazorpaySignature(order.razorpayOrderId, razorpayPaymentId, razorpaySignature)
      ) {
        throw new AppError('Invalid Razorpay signature', 400);
      }
    } else if (env.isProduction) {
      throw new AppError('Online payment gateway is not configured for production', 503);
    }

    order.paymentStatus = 'paid';
    order.razorpayPaymentId = razorpayPaymentId;
    order.status = 'PENDING_SHOP_ACCEPTANCE';
    order.statusHistory.push({
      status: 'PENDING_SHOP_ACCEPTANCE',
      note: 'Online payment verified',
      actorId: req.user!.id as never,
      at: new Date(),
    });
    await order.save();

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:created', populated as never);
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Store Owner transitions: ACCEPTED, PREPARING, READY_FOR_PICKUP, REJECTED
 */
router.patch('/:id/shop-status', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { status, note } = z
      .object({
        status: z.enum(['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'REJECTED']),
        note: z.string().default(''),
      })
      .parse(req.body);

    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);

    const store = await Store.findById(order.storeId);
    if (!store) throw new AppError('Store not found', 404);
    if (req.user!.role === 'store_owner' && String(store.ownerId) !== req.user!.id) {
      throw new AppError('Not your store', 403);
    }

    const allowedTransitions: Record<string, OrderStatus[]> = {
      PENDING_SHOP_ACCEPTANCE: ['ACCEPTED', 'REJECTED'],
      ACCEPTED: ['PREPARING', 'READY_FOR_PICKUP'],
      PREPARING: ['READY_FOR_PICKUP'],
    };

    if (!allowedTransitions[order.status]?.includes(status)) {
      throw new AppError(`Cannot transition order from ${order.status} to ${status}`, 400);
    }

    order.status = status;
    if (status === 'REJECTED' && order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
    }
    order.statusHistory.push({
      status,
      note: note || `Store updated status to ${status}`,
      actorId: req.user!.id as never,
      at: new Date(),
    });

    // Auto-assign nearest online rider when store confirms/prepares the order
    let autoAssignedRider: { name: string; riderToStoreKm: number; totalTripKm: number } | null = null;
    if (['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(status) && !order.deliveryPartnerId) {
      const [sLng, sLat] = store.location.coordinates;
      const match = await findNearestAvailableRider({
        cityId: order.cityId,
        storeLat: sLat,
        storeLng: sLng,
        customerLat: order.deliveryAddress.lat,
        customerLng: order.deliveryAddress.lng,
        paymentMethod: order.paymentMethod,
      });
      if (match) {
        order.deliveryPartnerId = match.rider._id;
        order.riderToStoreKm = match.riderToStoreKm;
        order.totalTripKm = match.totalTripKm;
        order.statusHistory.push({
          status,
          note: `Auto-assigned nearest rider ${match.rider.name} (${match.riderToStoreKm} km to store, ${match.totalTripKm} km total)`,
          actorId: req.user!.id as never,
          at: new Date(),
        });
        autoAssignedRider = {
          name: match.rider.name,
          riderToStoreKm: match.riderToStoreKm,
          totalTripKm: match.totalTripKm,
        };
      }
    }

    await order.save();

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:updated', populated as never);
      if (autoAssignedRider) {
        emitOrderEvent('rider:assigned', populated as never);
      }
      const [sLng, sLat] = store.location.coordinates;
      await recordActivity({
        cityId: order.cityId,
        gridId: order.storeGridId,
        orderId: order._id,
        storeId: store._id,
        actorId: req.user!.id,
        actorRole: 'store_owner',
        actorName: store.name,
        action: `STORE_${status}`,
        message: autoAssignedRider
          ? `${store.name} confirmed ${order.orderNumber} (${status}) & auto-assigned nearest rider ${autoAssignedRider.name} (${autoAssignedRider.riderToStoreKm} km away)`
          : `${store.name} updated ${order.orderNumber} to ${status}`,
        location: { lat: sLat, lng: sLng },
      });
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Assign a TownYaar delivery partner (City Manager, Super Admin, or Rider self-claim).
 */
router.post('/:id/assign-rider', requireAuth, requireRole('delivery_partner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);

    const { riderId } = z.object({ riderId: z.string().optional() }).parse(req.body);
    const targetRiderId =
      req.user!.role === 'delivery_partner' ? req.user!.id : riderId || req.user!.id;

    const rider = await User.findOne({ _id: targetRiderId, role: 'delivery_partner', isActive: true });
    if (!rider) throw new AppError('Delivery partner not found', 404);
    if (!rider.riderProfile?.isOnline) {
      throw new AppError(
        req.user!.role === 'delivery_partner'
          ? 'You are OFFLINE. Go ONLINE to accept delivery orders.'
          : `${rider.name} is currently OFFLINE and cannot accept orders.`,
        400
      );
    }

    if (req.user!.role === 'city_manager' && req.user!.cityId && req.user!.cityId !== String(order.cityId)) {
      throw new AppError('Order belongs to another city', 403);
    }

    const city = await City.findById(order.cityId);
    const cashLimit = city?.riderCashLimitPaise ?? 200000;
    const riderCash = rider.riderProfile?.cashInHandPaise ?? 0;

    if (riderCash >= cashLimit) {
      throw new AppError(
        `Cash-in-hand (₹${(riderCash / 100).toFixed(0)}) reached the ₹${(cashLimit / 100).toFixed(0)} limit. Pay remaining to TownYaar first.`,
        400
      );
    }

    if (
      !['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)
    ) {
      throw new AppError(`Cannot assign rider when order is ${order.status}`, 400);
    }

    // Atomic claim when a rider self-accepts from the queue so no other rider can accept it
    if (req.user!.role === 'delivery_partner') {
      const claimed = await Order.findOneAndUpdate(
        {
          _id: order._id,
          deliveryPartnerId: { $exists: false },
          status: { $in: ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        {
          $set: {
            deliveryPartnerId: rider._id,
            riderAcceptedAt: new Date(),
          },
          $push: {
            statusHistory: {
              status: order.status,
              note: `Accepted by delivery partner ${rider.name}`,
              actorId: req.user!.id as never,
              at: new Date(),
            },
          },
        },
        { new: true }
      );
      if (!claimed) {
        throw new AppError('Order was already accepted by another rider', 409);
      }
    } else {
      order.deliveryPartnerId = rider._id;
      order.statusHistory.push({
        status: order.status,
        note: `Assigned to delivery partner ${rider.name}`,
        actorId: req.user!.id as never,
        at: new Date(),
      });
      await order.save();
    }

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('rider:assigned', populated as never);
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Auto-assigned rider explicitly accepts the order before proceeding to pickup
 */
router.post('/:id/rider-accept', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);
    if (String(order.deliveryPartnerId) !== req.user!.id) {
      throw new AppError('Order is not assigned to you', 403);
    }

    const rider = await User.findById(req.user!.id);
    if (!rider || !rider.riderProfile?.isOnline) {
      throw new AppError('You are OFFLINE. Go ONLINE to accept orders.', 400);
    }

    const city = await City.findById(order.cityId);
    const cashLimit = city?.riderCashLimitPaise ?? 200000;
    const riderCash = rider.riderProfile?.cashInHandPaise ?? 0;
    if (riderCash >= cashLimit) {
      throw new AppError(
        `Cash-in-hand (₹${(riderCash / 100).toFixed(0)}) reached ₹${(cashLimit / 100).toFixed(0)} limit. Pay remaining to TownYaar first.`,
        400
      );
    }

    if (!order.riderAcceptedAt) {
      order.riderAcceptedAt = new Date();
      order.statusHistory.push({
        status: order.status,
        note: `Rider ${rider.name} accepted order and is heading to store`,
        actorId: req.user!.id as never,
        at: new Date(),
      });
      await order.save();
    }

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:updated', populated as never);
    }
    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Rider verifies Pickup OTP at the store -> OUT_FOR_DELIVERY
 */
router.post('/:id/pickup', requireAuth, requireRole('delivery_partner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { pickupOtp } = z.object({ pickupOtp: z.string().length(4) }).parse(req.body);
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);

    if (req.user!.role === 'delivery_partner' && String(order.deliveryPartnerId) !== req.user!.id) {
      throw new AppError('Order is not assigned to you', 403);
    }
    if (req.user!.role === 'delivery_partner' && !order.riderAcceptedAt) {
      throw new AppError('Accept the order first before verifying Pickup OTP', 400);
    }
    if (order.pickupOtp !== pickupOtp) {
      throw new AppError('Incorrect Pickup OTP', 400);
    }
    if (!['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
      throw new AppError(`Order cannot be picked up from status ${order.status}`, 400);
    }

    order.status = 'OUT_FOR_DELIVERY';
    order.statusHistory.push({
      status: 'OUT_FOR_DELIVERY',
      note: 'Pickup OTP verified; rider is on the way',
      actorId: req.user!.id as never,
      at: new Date(),
    });
    await order.save();

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:updated', populated as never);
      const riderName = (populated.deliveryPartnerId as unknown as { name?: string })?.name || 'Rider';
      await recordActivity({
        cityId: order.cityId,
        gridId: order.storeGridId,
        orderId: order._id,
        storeId: order.storeId,
        actorId: req.user!.id,
        actorRole: 'delivery_partner',
        actorName: riderName,
        action: 'ORDER_PICKED_UP',
        message: `Rider ${riderName} picked up ${order.orderNumber} & is OUT FOR DELIVERY`,
      });
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * Rider verifies Delivery OTP at customer doorstep & confirms Cash/UPI collection -> DELIVERED + Ledger
 */
router.post('/:id/deliver', requireAuth, requireRole('delivery_partner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { deliveryOtp, collectionMode } = z
      .object({
        deliveryOtp: z.string().length(4),
        collectionMode: z.enum(['cash', 'upi_doorstep']).optional(),
      })
      .parse(req.body);

    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);

    if (req.user!.role === 'delivery_partner' && String(order.deliveryPartnerId) !== req.user!.id) {
      throw new AppError('Order is not assigned to you', 403);
    }
    if (order.status !== 'OUT_FOR_DELIVERY') {
      throw new AppError(`Order must be OUT_FOR_DELIVERY (currently ${order.status})`, 400);
    }
    if (order.deliveryOtp !== deliveryOtp) {
      throw new AppError('Incorrect Delivery OTP from customer', 400);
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
      actorId: req.user!.id as never,
      at: new Date(),
    });

    await recordOrderDeliveryLedger(order);
    await order.save();

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:updated', populated as never);
      const riderName = (populated.deliveryPartnerId as unknown as { name?: string })?.name || 'Rider';
      await recordActivity({
        cityId: order.cityId,
        gridId: order.customerGridId || order.storeGridId,
        orderId: order._id,
        storeId: order.storeId,
        actorId: req.user!.id,
        actorRole: 'delivery_partner',
        actorName: riderName,
        action: 'ORDER_DELIVERED',
        message: `Rider ${riderName} delivered ${order.orderNumber} to customer`,
        location: { lat: order.deliveryAddress.lat, lng: order.deliveryAddress.lng },
      });
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().default('Cancelled by user') }).parse(req.body);
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);

    const isAdmin = ['city_manager', 'super_admin'].includes(req.user!.role);
    if (!isAdmin && String(order.customerId) !== req.user!.id) {
      throw new AppError('Unauthorized', 403);
    }
    if (!isAdmin && ['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
      throw new AppError('Cannot cancel order once out for delivery', 400);
    }

    order.status = 'CANCELLED';
    order.cancellationReason = reason;
    if (order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
    }
    order.statusHistory.push({
      status: 'CANCELLED',
      note: reason,
      actorId: req.user!.id as never,
      at: new Date(),
    });
    await order.save();

    const populated = await Order.findById(order._id)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .populate('deliveryPartnerId', 'name phone riderProfile')
      .populate('cityId', 'name slug')
      .lean();

    if (populated) {
      emitOrderEvent('order:updated', populated as never);
    }

    res.json({ order: populated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/review', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { rating, comment } = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(300).default(''),
      })
      .parse(req.body);

    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);
    if (String(order.customerId) !== req.user!.id) throw new AppError('Unauthorized', 403);
    if (order.status !== 'DELIVERED') throw new AppError('Only delivered orders can be reviewed', 400);
    if (order.review?.rating) throw new AppError('Order already reviewed', 400);

    order.review = { rating, comment, createdAt: new Date() };
    await order.save();

    const store = await Store.findById(order.storeId);
    if (store) {
      const nextCount = store.ratingCount + 1;
      const nextAvg = ((store.ratingAvg * store.ratingCount) + rating) / nextCount;
      store.ratingCount = nextCount;
      store.ratingAvg = Number(nextAvg.toFixed(2));
      await store.save();
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404);
    if (String(order.customerId) !== req.user!.id) {
      throw new AppError('Unauthorized', 403);
    }
    if (!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status)) {
      throw new AppError('Cancel the active order before deleting it', 400);
    }
    order.customerDeletedAt = new Date();
    await order.save();
    emitUserEvent(req.user!.id, 'order:deleted', { orderId: String(order._id) });
    res.json({ deleted: true, orderId: String(order._id) });
  } catch (err) {
    next(err);
  }
});

export default router;
